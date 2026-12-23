// Squelette de la main 3D : des angles de doigts vers des positions.
//
// Module pur (ni DOM ni WebGL), pour pouvoir verifier les poses en test : la
// projection des 21 points est donnee au vrai modele de reconnaissance, qui
// doit y lire la bonne lettre (tests/poses.test.mjs).
//
// Repere de la main : origine au poignet, +y vers les doigts, +z sort de la
// paume, pouce du cote -x. Unite : la distance poignet -> base du majeur.
// Vue de face, c'est ce qu'un droitier voit de sa propre main dans un miroir.

export const FINGERS = ["index", "majeur", "annulaire", "auriculaire"];

const DEG = Math.PI / 180;
const KNUCKLES = [[-0.31, 0.95, 0], [-0.09, 1, 0.01], [0.13, 0.95, 0], [0.33, 0.84, -0.02]];
const PHALANGES = [[0.45, 0.28, 0.22], [0.5, 0.31, 0.23], [0.46, 0.29, 0.23], [0.36, 0.21, 0.2]];
const FINGER_RADII = [[0.113, 0.106, 0.095, 0.07], [0.116, 0.109, 0.097, 0.072], [0.11, 0.103, 0.092, 0.068], [0.097, 0.09, 0.081, 0.06]];
const THUMB_BASE = [-0.2, 0.2, 0.06];
const THUMB_LENGTHS = [0.43, 0.36, 0.31];
const THUMB_RADII = [0.155, 0.132, 0.118, 0.088];
// Ou regarde l'ongle du pouce (repere de la main), si la pose ne le dit pas.
export const THUMB_NAIL = [-0.8, -0.3, -0.5];

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => scale(a, 1 / (norm(a) || 1));
const lerp = (a, b, t) => a + (b - a) * t;
const lerpArray = (a, b, t) => a.map((value, i) => lerp(value, b[i], t));

// --- Quaternions [x, y, z, w] : l'orientation s'interpole sans blocage ---

export function quatMultiply(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function quatAxis(axis, degrees) {
  const half = (degrees * DEG) / 2;
  return [...scale(unit(axis), Math.sin(half)), Math.cos(half)];
}

export function rotate(q, v) {
  const u = [q[0], q[1], q[2]];
  const t = scale(cross(u, v), 2);
  return add(add(v, scale(t, q[3])), cross(u, t));
}

// Lacet (autour de la verticale), puis tangage, puis roulis dans le plan image.
export function euler(yaw = 0, pitch = 0, roll = 0) {
  return quatMultiply(quatAxis([0, 0, 1], roll), quatMultiply(quatAxis([1, 0, 0], pitch), quatAxis([0, 1, 0], yaw)));
}

export function slerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const target = d < 0 ? b.map((v) => -v) : b;
  d = Math.abs(d);
  if (d > 0.9995) {
    const mixed = lerpArray(a, target, t);
    const length = Math.hypot(...mixed);
    return mixed.map((v) => v / length);
  }
  const angle = Math.acos(d);
  const sine = Math.sin(angle);
  const ka = Math.sin((1 - t) * angle) / sine;
  const kb = Math.sin(t * angle) / sine;
  return a.map((v, i) => v * ka + target[i] * kb);
}

export function mixPoses(a, b, t) {
  return {
    fingers: a.fingers.map((finger, i) => lerpArray(finger, b.fingers[i], t)),
    thumb: a.thumb.map((point, i) => lerpArray(point, b.thumb[i], t)),
    nail: lerpArray(a.nail ?? THUMB_NAIL, b.nail ?? THUMB_NAIL, t),
    turn: slerp(a.turn, b.turn, t),
    wrist: lerpArray(a.wrist, b.wrist, t),
    shift: lerpArray(a.shift, b.shift, t),
  };
}

// Les 21 points, dans l'ordre exact de MediaPipe, repere de la main.
export function handJoints(pose) {
  const joints = [[0, 0, 0], THUMB_BASE];
  for (let i = 0; i < 3; i += 1) {
    const from = joints[joints.length - 1];
    joints.push(add(from, scale(unit(sub(pose.thumb[i], from)), THUMB_LENGTHS[i])));
  }
  pose.fingers.forEach(([base, middle, tip, spread], finger) => {
    joints.push(KNUCKLES[finger]);
    let bend = 0;
    [base, middle, tip].forEach((angle, phalanx) => {
      bend += angle * DEG;
      // L'ecartement tourne tout le doigt dans le plan de la paume.
      const forward = Math.cos(bend);
      const direction = [Math.sin(spread * DEG) * forward, Math.cos(spread * DEG) * forward, Math.sin(bend)];
      joints.push(add(joints[joints.length - 1], scale(direction, PHALANGES[finger][phalanx])));
    });
  });
  return joints;
}

// Volumes simplifies de la main : des segments de rayon variable. Le moteur de
// rendu en deduit l'ombre douce au creux des doigts, et les tests les contacts.
export function handVolumes(pose) {
  const joints = handJoints(pose);
  const segments = [];
  const push = (part, a, b, ra, rb) => segments.push({ part, a, b, ra, rb });
  for (let i = 0; i < 3; i += 1) push(0, joints[1 + i], joints[2 + i], THUMB_RADII[i], THUMB_RADII[i + 1]);
  for (let finger = 0; finger < 4; finger += 1) {
    const start = 5 + finger * 4;
    for (let i = 0; i < 3; i += 1) {
      push(finger + 1, joints[start + i], joints[start + i + 1], FINGER_RADII[finger][i], FINGER_RADII[finger][i + 1]);
    }
  }
  const heel = [[-0.13, 0.1, 0], [-0.04, 0.08, 0], [0.06, 0.08, 0], [0.15, 0.1, 0]];
  for (let finger = 0; finger < 4; finger += 1) push(5, heel[finger], add(KNUCKLES[finger], [0, -0.04, 0]), 0.14, 0.115);
  return { joints, segments };
}

// --- Mouvement et point de vue ---

const opposite = (q) => [-q[0], -q[1], -q[2], q[3]];

// Une lettre en mouvement a l'etape `at` (0 : depart, 1 : etape suivante...).
// La main tourne autour du poignet ; l'avant-bras ne suit que la part `arm`.
// Une etape peut partir d'une autre forme de main (`pose`) : le P nait d'un K.
export function motionPose(base, steps, arm, at) {
  const index = Math.min(steps.length - 2, Math.floor(at));
  const t = at - index;
  const from = steps[index];
  const to = steps[index + 1];
  const pose = from.pose || to.pose ? mixPoses(from.pose ?? base, to.pose ?? base, t) : base;
  const roll = lerp(from.roll ?? 0, to.roll ?? 0, t);
  const moved = { ...pose, shift: add(pose.shift, lerpArray(from.shift ?? [0, 0, 0], to.shift ?? [0, 0, 0], t)) };
  if (!roll) return moved;
  moved.turn = quatMultiply(euler(0, 0, roll), pose.turn);
  if (arm < 1) moved.wrist = rotate(opposite(moved.turn), rotate(euler(0, 0, roll * arm), rotate(pose.turn, pose.wrist)));
  return moved;
}

// Distance de l'oeil : une perspective legere, qui ne deforme pas les signes.
export const EYE = 8;

// Place un point de la main devant la camera. La vue tourne autour de `pivot`,
// le centre de la main ; `mirrored` montre l'autre main.
export function placer({ pose, view, pivot = [0, 0, 0], mirrored = false }) {
  const flip = mirrored ? -1 : 1;
  return (point) => {
    const [x, y, z] = add(rotate(view, sub(add(rotate(pose.turn, point), pose.shift), pivot)), pivot);
    return [x * flip, y, z];
  };
}

// --- Contacts et transitions ---

// Distance entre deux segments, moins leurs rayons : negatif si ca traverse.
function clearance(one, two) {
  const d1 = sub(one.b, one.a);
  const d2 = sub(two.b, two.a);
  const r = sub(one.a, two.a);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  const c = dot(d1, r);
  const b = dot(d1, d2);
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const flat = a * e - b * b;
  let s = flat > 1e-9 ? clamp((b * f - c * e) / flat) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
  const gap = norm(sub(add(one.a, scale(d1, s)), add(two.a, scale(d2, t))));
  return gap - lerp(one.ra, one.rb, s) - lerp(two.ra, two.rb, t);
}

// Profondeur de la pire traversee entre deux doigts (0 : aucune). Les bases,
// qui partagent la chair de la paume, ne comptent pas.
export function overlap(pose) {
  const { segments } = handVolumes(pose);
  let worst = 0;
  for (let i = 1; i < 15; i += 1) {
    for (let j = i + 1; j < segments.length; j += 1) {
      const one = segments[i];
      const two = segments[j];
      if (one.part === two.part) continue;
      const root = i % 3 === 0;
      if (two.part === 5 ? root : root && one.part > 0 && j % 3 === 0) continue;
      worst = Math.max(worst, -clearance(one, two));
    }
  }
  return worst;
}

const between = (t, [from, to]) => Math.min(1, Math.max(0, (t - from) / (to - from)));
const arch = (t) => (4 * t * (1 - t)) ** 0.7;
// Le pouce degage devant la main, a l'ecart des doigts.
const THUMB_CLEAR = [[-0.37, 0.41, 0.4], [-0.5, 0.56, 0.72], [-0.58, 0.7, 1]];

// Du plus direct au plus prudent : quand bougent les doigts, de combien le
// pouce s'ecarte et de combien les doigts plies se relevent en chemin.
const ROUTES = [];
for (const lift of [0, 0.5, 0.85]) {
  for (const detour of [0, 0.6, 1.2, 2, 2.6]) {
    for (const window of [[0, 1], [0, 0.62], [0.38, 1], [0.3, 0.7], [0.42, 0.68], [0.32, 0.58]]) {
      for (const spread of [[0, 1], [0, 0.5], [0.5, 1]]) ROUTES.push({ window, detour, lift, spread });
    }
  }
}

function travel(a, b, t, { window, detour, lift, spread }) {
  const pose = mixPoses(a, b, t);
  const flexed = between(t, window);
  const spreading = between(t, [lerp(window[0], window[1], spread[0]), lerp(window[0], window[1], spread[1])]);
  const flexing = spread[0] === 0 && spread[1] === 1 ? flexed : between(t, [lerp(window[0], window[1], spread[0] ? 0 : 0.5), lerp(window[0], window[1], spread[0] ? 0.5 : 1)]);
  pose.fingers = a.fingers.map((finger, i) => finger.map((angle, k) => {
    const value = lerp(angle, b.fingers[i][k], k === 3 ? spreading : flexing);
    return k < 3 && value > 20 ? lerp(value, 20, lift * arch(t)) : value;
  }));
  if (detour) pose.thumb = pose.thumb.map((point, i) => lerpArray(point, THUMB_CLEAR[i], (arch(t) * detour) / 2));
  return pose;
}

// Les instants verifies, les plus delicats d'abord pour rejeter vite.
const STOPS = [0.34, 0.66, 0.5, 0.12, 0.88, 0.42, 0.58, 0.2, 0.8, 0.04, 0.96, 0.27, 0.73, 0.46, 0.54, 0.38, 0.62, 0.08, 0.92, 0.16, 0.84, 0.23, 0.77, 0.3, 0.7];

// Choisit le trajet le plus simple ou aucun doigt n'en traverse un autre, et
// rend la pose a l'instant t (de 0 a 1).
const planned = new WeakMap();
export function planTransition(a, b) {
  if (!planned.has(a)) planned.set(a, new WeakMap());
  const routes = planned.get(a);
  if (!routes.has(b)) routes.set(b, chooseRoute(a, b));
  return (t) => (t >= 1 ? b : travel(a, b, t, routes.get(b)));
}

function chooseRoute(a, b) {
  const allowed = Math.max(0.02, overlap(a), overlap(b));
  let best = null;
  for (const route of ROUTES) {
    let worst = 0;
    for (const t of STOPS) {
      worst = Math.max(worst, overlap(travel(a, b, t, route)));
      if (best && worst >= best.worst) break;
    }
    if (!best || worst < best.worst - 0.004) best = { route, worst };
    if (worst <= allowed) break;
  }
  return best.route;
}
