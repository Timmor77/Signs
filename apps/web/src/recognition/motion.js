// Les lettres en mouvement : J, P et Z.
//
// Une image ne suffit pas a les reconnaitre, et une dizaine de prises par
// lettre ne suffit pas a entrainer un reseau. Mais chacune se decrit en une
// phrase, et c'est cette phrase qu'on verifie sur les dernieres secondes :
// - J : la forme du Y, puis la main tourne ;
// - P : la forme du K, puis l'index bascule du haut vers le sol ;
// - Z : l'index dresse trace trois traits qui descendent.
//
// Seuils regles sur les prises du signataire A seulement, puis controles sur le
// signataire B et sur les lettres fixes (reports/motion_letters_v16/REPORT.md).

import { bilingual } from "../i18n.js";
import { measureHand } from "./coach.js";
import { STATIC_LABELS } from "./staticAlphabet.js";

// Duree de memoire : le Z le plus lent du signataire A prend 2,2 s.
const WINDOW_MS = 4000;
// Un geste rapide est flou : on tolere cette absence sans tout oublier.
export const GAP_MS = 600;
// Un geste atteint doit tenir un instant : une image aberrante ne valide rien.
const SETTLE_MS = 60;

// J : la main pivote. Les prises tournent de 98 a 142 degres dans l'espace, un Y
// simplement tenu bouge de 65 au plus. La photo de reference montre plutot une
// bascule dans le plan de l'image, auriculaire vers le haut : elle compte aussi.
const TURN_DEGREES = 80;
const ROLL_DEGREES = 48;
const TURN_MS = 1500;
const UP_DEGREES = 60; // P : index au-dessus de cet angle au depart
const DOWN_DEGREES = 125; // P : et pointe vers le sol a l'arrivee
const BEND_DEGREES = 70; // P : la main entiere bascule, l'index replie ne suffit pas
const TILT_MS = 1500;
const STROKE = 0.7; // Z : longueur minimale d'un trait, en paumes
const DROP = 0.5; // Z : descente minimale du debut a la fin, en paumes
const SLACK = 0.25; // Z : remontee toleree sur un trait (doigt flou), en paumes
const BALANCE = 0.4; // Z : un trait fait au moins cette part du plus long

// Ce qu'on demande a chaque etape. MOTION_STEPS.fr.J, MOTION_STEPS.en.J…
export const MOTION_STEPS = bilingual({
  J: [
    {
      title: { fr: "Formez un Y", en: "Form a Y" },
      detail: { fr: "Pouce et auriculaire écartés, les autres doigts repliés.", en: "Thumb and little finger out, the other fingers folded." },
    },
    {
      title: { fr: "Pivotez le poignet", en: "Turn your wrist" },
      detail: { fr: "Gardez la forme et tournez la main d’un seul geste.", en: "Keep the shape and turn your hand in a single movement." },
    },
  ],
  P: [
    {
      title: { fr: "Formez un K", en: "Form a K" },
      detail: { fr: "Index et majeur levés, le pouce entre les deux.", en: "Index and middle fingers up, thumb between them." },
    },
    {
      title: { fr: "Basculez vers le sol", en: "Tip your hand down" },
      detail: { fr: "Les doigts passent du haut vers le bas.", en: "The fingers go from pointing up to pointing down." },
    },
  ],
  Z: [
    {
      title: { fr: "Dressez l’index", en: "Raise your index finger" },
      detail: { fr: "Les autres doigts restent repliés.", en: "The other fingers stay folded." },
    },
    {
      title: { fr: "Trait du haut", en: "Top stroke" },
      detail: { fr: "Tracez vers la droite.", en: "Draw to the right." },
    },
    {
      title: { fr: "Diagonale", en: "Diagonal" },
      detail: { fr: "Redescendez vers la gauche.", en: "Come down to the left." },
    },
    {
      title: { fr: "Trait du bas", en: "Bottom stroke" },
      detail: { fr: "Repartez vers la droite.", en: "Go back to the right." },
    },
  ],
});
export const MOTION_TIPS = bilingual({
  reversed: { fr: "Commencez par la gauche, comme pour écrire.", en: "Start from the left, as if you were writing." },
});
// La lettre fixe dont chaque geste part : le coach y corrige les doigts.
export const MOTION_START = { J: "Y", P: "K", Z: "G" };

const minus = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const size = Math.hypot(...a) || 1; return a.map((v) => v / size); };
const degrees = (radians) => (radians * 180) / Math.PI;
const probability = (probabilities, letters) => letters.reduce((sum, letter) => sum + probabilities[STATIC_LABELS.indexOf(letter)], 0);

// Trois axes attaches a la paume : ils tournent avec elle, quel que soit le sens.
function palmAxes(world) {
  const along = unit(minus(world[9], world[0]));
  const normal = unit(cross(along, minus(world[17], world[5])));
  return [along, normal, cross(normal, along)];
}

const turned = (a, b) => degrees(Math.acos(Math.min(1, Math.max(-1, (dot(a[0], b[0]) + dot(a[1], b[1]) + dot(a[2], b[2]) - 1) / 2))));

// Ce qu'on retient d'une image. Tout est en proportions reelles.
function describe({ landmarks, world, probabilities, aspect, now }) {
  const measure = measureHand(world, landmarks, aspect);
  if (!measure) return null;
  const [index, middle, ring, little] = measure.fingers.map((finger) => finger.reach);
  const tip = { x: landmarks[8].x * aspect, y: landmarks[8].y };
  const base = { x: landmarks[5].x * aspect, y: landmarks[5].y };
  return {
    now,
    tip,
    palm: Math.hypot((landmarks[9].x - landmarks[0].x) * aspect, landmarks[9].y - landmarks[0].y),
    axes: palmAxes(world),
    tilt: measure.tilt,
    rise: landmarks[0].y - landmarks[20].y,
    // 0 : l'index pointe vers le haut de l'image ; 180 : vers le sol.
    lean: Math.abs(degrees(Math.atan2(tip.x - base.x, base.y - tip.y))),
    y: probability(probabilities, ["Y"]) >= 0.5,
    k: probability(probabilities, ["K", "U", "V"]) >= 0.5 && index > 1.4 && middle > 1.1 && ring < 1.1,
    closed: index < 1.2 && middle < 1.2 && ring < 1.2,
    pointing: index > 1.3 && index - middle > 0.3 && ring < 1.2 && little < 1.25,
  };
}

const aside = (a, b) => { const gap = Math.abs(a - b) % 360; return Math.min(gap, 360 - gap); };

// La plus grande avancee depuis une pose de depart encore en memoire.
function readTurn(frames) {
  const last = frames.at(-1);
  if (!last.closed) return 0;
  let best = 0;
  for (const start of frames) {
    if (!start.y || last.now - start.now > TURN_MS) continue;
    const roll = last.rise > start.rise ? aside(start.tilt, last.tilt) : 0;
    best = Math.max(best, turned(start.axes, last.axes) / TURN_DEGREES, roll / ROLL_DEGREES);
  }
  return best;
}

function readTilt(frames) {
  const last = frames.at(-1);
  let from = null;
  for (const start of frames) if (start.k && start.lean <= UP_DEGREES && last.now - start.now <= TILT_MS) from = Math.min(from ?? 180, start.lean);
  return from === null ? 0 : Math.max(0, Math.min((last.lean - from) / (DOWN_DEGREES - from), Math.abs(last.tilt) / BEND_DEGREES));
}

// Les points ou le bout de l'index change de sens, de gauche a droite. `top` est
// le point le plus haut du trait qui part de la : la main qui se leve avant de
// tracer ne fait pas partie de la lettre.
function corners(frames, palm) {
  const path = frames.map((frame, index) => ({ x: frame.tip.x / palm, y: frame.tip.y / palm, index }));
  const found = [path[0]];
  let extreme = path[0];
  let way = 0;
  for (const point of path) {
    if (way === 0) {
      if (Math.abs(point.x - found[0].x) >= STROKE / 2) way = Math.sign(point.x - found[0].x);
      extreme = point;
    } else if ((point.x - extreme.x) * way >= 0) extreme = point;
    else if ((extreme.x - point.x) * way >= STROKE / 2) {
      found.push(extreme);
      way = -way;
      extreme = point;
    }
  }
  const turns = [...found, extreme];
  return turns.map((point, i) => ({ ...point, top: Math.min(...path.slice(point.index, (turns[i + 1] ?? point).index + 1).map((p) => p.y)) }));
}

// Les `lengths.length` traits entre ces points forment-ils le debut d'un Z ?
function looksLikeZ(points, lengths) {
  const longest = Math.max(...lengths.map(Math.abs));
  if (lengths.some((length) => Math.abs(length) < Math.max(STROKE, longest * BALANCE))) return false;
  if (Math.abs(points[1].y - points[0].y) > Math.abs(lengths[0]) * 0.6) return false;
  if (points.slice(2).some((point, i) => point.y < points[i + 1].y - SLACK)) return false;
  return lengths.length < 3 || points[3].y - points[0].top > DROP;
}

// Rend le nombre de traits deja traces (0 a 3) et, si le Z est a l'envers, le
// dit. L'image de la camera n'est pas retournee : ecrire de gauche a droite y
// fait aller le doigt de droite a gauche.
function readStrokes(frames) {
  const drawn = frames.filter((frame) => frame.pointing);
  if (drawn.length < 3 || drawn.length < frames.length * 0.5) return { strokes: 0, reversed: false };
  const palms = drawn.map((frame) => frame.palm).sort((a, b) => a - b);
  const turns = corners(frames, palms[Math.floor(palms.length / 2)]);
  const lengths = turns.slice(1).map((point, i) => point.x - turns[i].x);
  let reversed = false;
  // Les derniers traits seulement : ce qui precede est la mise en place. Le tout
  // dernier est ignore tant qu'il est trop court pour compter.
  for (const count of [3, 2, 1]) {
    for (const end of [lengths.length, lengths.length - 1]) {
      if (end < count) continue;
      const strokes = lengths.slice(end - count, end);
      const points = turns.slice(end - count, end + 1);
      if (!looksLikeZ(points, strokes)) continue;
      // Au moins la moitie de l'avance horizontale de chaque trait doit
      // se faire index tendu. Tenir une pose immobile ne compense pas
      // un trait au poing ; une transition entre deux formes compte a moitie.
      if (points.slice(1).some((point, i) => {
        const start = points[i].index;
        const direction = Math.sign(strokes[i]);
        let total = 0;
        let pointing = 0;
        for (let j = start + 1; j <= point.index; j++) {
          const advance = Math.max(0, direction * (frames[j].tip.x - frames[j - 1].tip.x));
          total += advance;
          pointing += advance * (Number(frames[j].pointing) + Number(frames[j - 1].pointing)) / 2;
        }
        return pointing < total * 0.5;
      })) continue;
      if (strokes[0] < 0) return { strokes: count, reversed: false };
      if (count === 3) reversed = true;
    }
  }
  return { strokes: 0, reversed };
}

const IDLE = { step: 0, progress: 0, done: false, reversed: false };

// Suit une lettre en mouvement, image par image. `push` rend l'etape en cours
// (indice dans MOTION_STEPS), l'avancee du geste de 0 a 1, `done`, et `reversed`
// pour un Z trace a l'envers. Aucun texte ici : il depend de la langue affichee.
export class MotionReader {
  constructor(letter) {
    this.letter = letter;
    this.reset();
  }

  reset() {
    this.frames = [];
    this.reached = null;
  }

  push(reading) {
    const frame = describe(reading);
    if (!frame) return IDLE;
    if (this.frames.length && frame.now - this.frames.at(-1).now > GAP_MS) this.reset();
    this.frames.push(frame);
    while (frame.now - this.frames[0].now > WINDOW_MS) this.frames.shift();
    const state = this.letter === "Z" ? this.trace(frame) : this.swing(frame);
    if (state.progress < 1) this.reached = null;
    else this.reached ??= frame.now;
    if (this.reached === null || frame.now - this.reached < SETTLE_MS) return state;
    this.reset();
    return { ...state, done: true };
  }

  swing(frame) {
    const progress = Math.min(1, this.letter === "J" ? readTurn(this.frames) : readTilt(this.frames));
    const ready = this.letter === "J" ? frame.y : frame.k;
    return { ...IDLE, step: ready || progress > 0.3 ? 1 : 0, progress };
  }

  trace(frame) {
    const { strokes, reversed } = readStrokes(this.frames);
    return { step: frame.pointing || strokes ? Math.min(3, strokes + 1) : 0, progress: strokes / 3, done: false, reversed };
  }
}
