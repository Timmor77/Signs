import { useEffect, useRef } from "react";
import { letterPhoto } from "../content/letters.js";
import { useStore } from "../store.js";
import { EYE, euler, handJoints, motionPose, placer, planTransition, rotate } from "./kinematics.js";
import { LETTER_POSES, MOTIONS, MOTION_DETAILS, NUMBER_POSES, REST } from "./poses.js";
import { getRenderer } from "./renderer.js";

const MORPH_MS = 480;
// Au-dela, un ecran tres dense couterait cher sans rien montrer de plus.
const MAX_PIXELS = 1100;
// Temps de calcul accorde a toutes les mains de la page, par image affichee.
const FRAME_BUDGET_MS = 9;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lerp = (a, b, t) => a + (b - a) * t;

const poseOf = (sign) => LETTER_POSES[sign] ?? NUMBER_POSES[sign] ?? REST;

// --- Cadrage ---

// Main flottante, manche courte comprise : rien n'est coupe par le cadre.
const FLOATING = { center: [-0.2, 0.63], pivot: [0, 0.9, 0.05], span: 3.14, reach: 1.2 };

// Longueur de bras qui reste dans le cadre.
const CUFF = 0.55;

const framings = new Map();
// Cadre la main (et tout son trajet si elle bouge) ; l'avant-bras sort du champ.
function framingOf(sign, moving) {
  const key = `${sign}${moving && MOTIONS[sign] ? "~" : ""}`;
  if (!framings.has(key)) {
    const pose = poseOf(sign);
    const steps = MOTIONS[sign];
    const stages = key.endsWith("~") ? steps.flatMap((_, i) => (i ? [i - 0.5, i] : [0])).map((at) => motionPose(pose, steps, MOTION_DETAILS[sign].arm, at)) : [pose];
    const points = stages.flatMap((stage) => {
      const placed = handJoints(stage).map((point) => rotate(stage.turn, point));
      // Le debut de la manche compte, avec sa largeur : on voit d'ou vient la
      // main, et une manche venue d'en haut laisse la place de la lettre.
      const [ax, ay, az] = rotate(stage.turn, stage.wrist);
      for (const side of [0.36, -0.36]) placed.push([ax * CUFF - ay * side, ay * CUFF + ax * side, az * CUFF]);
      return placed.map((point) => point.map((v, i) => v + stage.shift[i]));
    });
    const range = (axis) => [Math.min(...points.map((p) => p[axis])), Math.max(...points.map((p) => p[axis]))];
    const [x, y, z] = [range(0), range(1), range(2)];
    const middle = ([low, high]) => (low + high) / 2;
    // Main dressee : un peu d'air au-dessus des doigts, ou vient souvent du texte.
    const [, rise] = rotate(pose.turn, pose.wrist);
    const center = [middle(x), middle(y) + 0.05 + 0.14 * Math.max(0, -rise)];
    const span = Math.min(3.6, Math.max(2.62, y[1] - y[0] + 0.46, x[1] - x[0] + 0.34));
    // `reach` : place que prend la main de part et d'autre du centre.
    framings.set(key, { center, pivot: [center[0], center[1], middle(z)], span, reach: (x[1] - x[0]) / 2 + 0.17 });
  }
  return framings.get(key);
}

const mixFraming = (a, b, t) => ({
  center: a.center.map((v, i) => lerp(v, b.center[i], t)),
  pivot: a.pivot.map((v, i) => lerp(v, b.pivot[i], t)),
  span: lerp(a.span, b.span, t),
  reach: lerp(a.reach, b.reach, t),
});

// --- Lettres en mouvement ---

const LEAD_MS = 320;
const HOLD_MS = 900;
const BACK_MS = 520;

// Un aller, une pause, puis un retour en douceur : J, P et Z se lisent en
// boucle. Rend l'etape atteinte, et la force de la trace laissee par le doigt.
function motionAt(sign, elapsed) {
  const strokes = MOTIONS[sign].length - 1;
  const travel = strokes * MOTION_DETAILS[sign].stroke;
  let time = elapsed % (LEAD_MS + travel + HOLD_MS + BACK_MS);
  if (time < LEAD_MS) return { at: 0, ink: 0 };
  time -= LEAD_MS;
  if (time < travel) {
    const stroke = Math.floor(time / MOTION_DETAILS[sign].stroke);
    return { at: stroke + ease(time / MOTION_DETAILS[sign].stroke - stroke), ink: 1 };
  }
  time -= travel;
  if (time < HOLD_MS) return { at: strokes, ink: 1 };
  return { at: strokes, back: ease((time - HOLD_MS) / BACK_MS), ink: 1 - (time - HOLD_MS) / BACK_MS };
}

// La gauche et la droite d'un trace ne changent pas avec la main qui signe : un
// gaucher ecrit aussi son Z de gauche a droite.
const unmirror = (pose, mirrored) => (mirrored ? { ...pose, shift: [-pose.shift[0], pose.shift[1], pose.shift[2]] } : pose);

function movingPose(pose, sign, { at, back = 0 }, mirrored) {
  const steps = MOTIONS[sign];
  const { arm } = MOTION_DETAILS[sign];
  // Le retour va tout droit de la fin au debut.
  if (back) return unmirror(motionPose(pose, [steps.at(-1), steps[0]], arm, back), mirrored);
  return unmirror(motionPose(pose, steps, arm, at), mirrored);
}

// La trace du doigt, dessinee derriere la main, avec une pointe de fleche a la fin.
function drawTrace(context, { pose, sign, at, ink, mirrored, view, pivot, toPixel, thickness }) {
  if (at <= 0.02 || ink <= 0) return;
  const { tip } = MOTION_DETAILS[sign];
  const count = Math.max(2, Math.ceil(at * 16));
  const path = Array.from({ length: count + 1 }, (_, i) => {
    const stage = movingPose(pose, sign, { at: (at * i) / count }, mirrored);
    return toPixel(placer({ pose: stage, view, pivot, mirrored })(handJoints(stage)[tip]));
  });
  context.save();
  context.globalAlpha = 0.42 * ink;
  context.strokeStyle = "#fff";
  context.lineWidth = thickness;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  path.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
  if (at >= MOTIONS[sign].length - 1) {
    const [x, y] = path.at(-1);
    const [px, py] = path.at(-3);
    const angle = Math.atan2(y - py, x - px);
    for (const side of [2.5, -2.5]) {
      context.moveTo(x, y);
      context.lineTo(x + Math.cos(angle + side) * thickness * 3.2, y + Math.sin(angle + side) * thickness * 3.2);
    }
  }
  context.stroke();
  context.restore();
}

// --- Partage du temps entre les mains de la page ---

let frame = 0;
let spent = 0;
// Les vues dessinees dans une meme image recoivent le meme instant.
function outOfTime(now) {
  if (now !== frame) { frame = now; spent = 0; }
  return spent > FRAME_BUDGET_MS;
}

// Une main en 3D.
// - `sign` : une lettre, un chiffre de 1 a 5, ou rien (main ouverte) ;
// - `label` : ce que lit un lecteur d'ecran ; vide, la main est decorative ;
// - `turnable` : on peut la faire tourner a la souris, au doigt ou au clavier ;
// - `lift` : remonte la main (part de la hauteur), pour poser du texte dessous ;
// - `aside` : la decale vers la droite (part de la hauteur), sans la faire sortir
//   du cadre ;
// - `moving` : anime les lettres en mouvement ;
// - `floating` : manche courte et finie, pour une main loin du bord d'un panneau ;
// - `applause` : la main ouverte pivote, comme on applaudit en LSF.
export function Hand({ sign, label, turnable = false, lift = 0, aside = 0, moving = true, applause = false, floating = applause, flip = false, className = "" }) {
  const canvasRef = useRef(null);
  const { preferences } = useStore();
  const mirrored = (preferences.hand === "gauche") !== flip;
  const scene = useRef(null);
  scene.current ??= { pose: poseOf(sign), sign, since: 0, yaw: 0, pitch: 0, framing: null, change: null, visible: false, frame: 0 };
  const redraw = useRef(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !getRenderer()) return undefined;
    const context = canvas.getContext("2d");
    const s = scene.current;

    const paint = (now) => {
      s.frame = 0;
      if (outOfTime(now)) { request(); return; }
      const renderer = getRenderer();
      const size = canvas.getBoundingClientRect();
      if (!renderer || !size.width || !size.height) return;
      const begun = performance.now();
      const density = Math.min(Math.max(window.devicePixelRatio || 1, 1.75), 2, MAX_PIXELS / Math.max(size.width, size.height));
      const width = Math.round(size.width * density);
      const height = Math.round(size.height * density);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const still = reducedMotion();
      let busy = false;
      let keep = true;
      let pose = poseOf(s.sign);
      const goal = pose;
      let framing = floating ? FLOATING : framingOf(s.sign, moving);
      let { yaw, pitch } = s;
      if (s.change && !still) {
        const t = Math.min(1, Math.max(0, now - s.since) / MORPH_MS);
        const eased = ease(t);
        pose = s.change.route(eased);
        framing = mixFraming(s.change.framing, framing, eased);
        // L'orientation fait partie du signe : une nouvelle lettre se remet de face.
        yaw = lerp(s.change.yaw, 0, eased);
        pitch = lerp(s.change.pitch, 0, eased);
        keep = t >= 1;
        if (t < 1) busy = true;
        else { s.change = null; s.since = now; }
      } else if (s.change) {
        s.change = null;
        yaw = 0;
        pitch = 0;
      }
      s.yaw = yaw;
      s.pitch = pitch;
      s.pose = pose;
      s.framing = framing;

      let motion = null;
      if (moving && !s.change && MOTIONS[s.sign]) {
        // Sans animation, le geste se lit d'un coup d'oeil : pose finale et trace.
        motion = still ? { at: MOTIONS[s.sign].length - 1, ink: 1 } : motionAt(s.sign, now - s.since);
        pose = movingPose(goal, s.sign, motion, mirrored);
        busy = !still;
        keep = MOTION_DETAILS[s.sign].arm === 1;
      }
      if (applause && !still) {
        yaw += Math.sin(now / 95) * 38;
        busy = true;
      }

      const view = euler(yaw, pitch);
      const { pivot, span, reach } = framing;
      const room = Math.max(0, (span * width) / Math.min(width, height) / 2 - reach);
      const slide = Math.min(aside * span, room) * (mirrored ? -1 : 1);
      const center = [framing.center[0] - slide, framing.center[1] - lift * span];
      context.clearRect(0, 0, width, height);
      if (motion) {
        const scale = Math.min(width, height) / span;
        const toPixel = ([x, y, z]) => {
          const near = EYE / (EYE - z);
          return [width / 2 + (x * near - center[0] * (mirrored ? -1 : 1)) * scale, height / 2 - (y * near - center[1]) * scale];
        };
        drawTrace(context, { pose: goal, sign: s.sign, ...motion, mirrored, view, pivot, toPixel, thickness: 0.052 * scale });
      }
      const source = renderer.draw({ pose, view, pivot, width, height, span, center, mirrored, short: floating, keep });
      context.drawImage(source, 0, 0);
      spent += performance.now() - begun;
      if (busy && s.visible) request();
    };
    const request = () => { if (!s.frame) s.frame = requestAnimationFrame(paint); };
    redraw.current = request;

    // Hors de l'ecran, la main ne se dessine pas.
    const seen = new IntersectionObserver(([entry]) => {
      s.visible = entry.isIntersecting;
      if (s.visible) request();
    }, { rootMargin: "120px" });
    seen.observe(canvas);
    const resized = new ResizeObserver(() => { if (s.visible) request(); });
    resized.observe(canvas);
    return () => {
      seen.disconnect();
      resized.disconnect();
      cancelAnimationFrame(s.frame);
      s.frame = 0;
    };
  }, [mirrored, moving, applause, floating, lift, aside]);

  useEffect(() => {
    const s = scene.current;
    if (s.sign === sign) return;
    if (s.framing && !reducedMotion()) s.change = { route: planTransition(s.pose, poseOf(sign)), framing: s.framing, yaw: s.yaw, pitch: s.pitch };
    else { s.yaw = 0; s.pitch = 0; }
    s.sign = sign;
    s.since = performance.now();
    redraw.current();
  }, [sign]);

  const turnBy = (dx, dy) => {
    const s = scene.current;
    // Tour complet a l'horizontale, bascule limitee : on ne perd jamais le haut.
    s.yaw = ((((s.yaw + dx + 180) % 360) + 360) % 360) - 180;
    s.pitch = Math.max(-60, Math.min(60, s.pitch + dy));
    redraw.current();
  };
  const reset = () => { scene.current.yaw = 0; scene.current.pitch = 0; redraw.current(); };
  const grab = (event) => {
    if (!turnable) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    scene.current.grabbed = [event.clientX, event.clientY];
  };
  const drag = (event) => {
    const last = scene.current.grabbed;
    if (!last) return;
    turnBy((event.clientX - last[0]) * 0.5, (event.clientY - last[1]) * 0.3);
    scene.current.grabbed = [event.clientX, event.clientY];
  };
  const drop = () => { scene.current.grabbed = null; };
  const steer = (event) => {
    const moves = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
    if (moves[event.key]) { event.preventDefault(); turnBy(...moves[event.key]); }
    if (event.key === "Home") { event.preventDefault(); reset(); }
  };

  // Un `label` vide : la main decore un lien ou un bouton deja nomme, les
  // lecteurs d'ecran l'ignorent.
  const decorative = label === "";
  const steerable = turnable && !decorative;
  const description = label ?? (sign ? `Main formant ${/\d/.test(sign) ? "le chiffre" : "la lettre"} ${sign}` : "Main ouverte");
  const spoken = decorative
    ? { "aria-hidden": true }
    : { role: "img", "aria-label": steerable ? `${description}. Flèches du clavier pour la faire tourner.` : description };
  if (!getRenderer()) {
    return LETTER_POSES[sign]
      ? <img className={`hand hand-photo ${className}`} src={letterPhoto(sign)} alt={description} aria-hidden={decorative || undefined} />
      : <span className={`hand ${className}`} {...(decorative ? spoken : { role: "img", "aria-label": description })} />;
  }
  return (
    <canvas
      ref={canvasRef}
      className={`hand ${turnable ? "is-turnable" : ""} ${className}`}
      {...spoken}
      tabIndex={steerable ? 0 : undefined}
      onPointerDown={grab} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}
      onDoubleClick={reset}
      onKeyDown={steerable ? steer : undefined}
    />
  );
}

// Paumes de face, les pouces se regardent, qu'on soit droitier ou gaucher.
export function Applause() {
  const rightHanded = useStore().preferences.hand !== "gauche";
  return (
    <div className="applause" role="img" aria-label="Applaudissements en langue des signes : deux mains ouvertes qui pivotent">
      <Hand applause flip={rightHanded} label="" /><Hand applause flip={!rightHanded} label="" />
    </div>
  );
}
