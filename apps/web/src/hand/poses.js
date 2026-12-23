// Les configurations de main de l'alphabet manuel de la LSF.
//
// Chaque pose est decrite par :
// - fingers : index, majeur, annulaire, auriculaire, chacun en
//   [flexion base, flexion milieu, flexion bout, ecartement] (degres ;
//   ecartement positif vers l'auriculaire) ;
// - thumb   : trois points vises par le pouce (articulation, phalange, bout) ;
// - nail    : vers ou regarde l'ongle du pouce (facultatif) ;
// - turn    : orientation de la main dans l'image ;
// - wrist   : direction de l'avant-bras dans le repere de la main.
//
// Point de depart : les angles mesures par MediaPipe sur les photos de
// Clairette (voir ATTRIBUTIONS.md), corriges a l'oeil la ou une phalange
// cachee trompait le detecteur. Les pouces sont ajustes pour toucher vraiment
// les doigts, sans les traverser. tests/recognition.test.mjs verifie que le
// modele lit chaque lettre, tests/hand.test.mjs verifie les contacts.
//
// Attention aux photos : C, O et Q montrent l'autre main que les 23 autres
// (l'horodatage le trahit : les photos retournees l'ont a l'envers). Ici, une
// seule main, celle d'un droitier dans un miroir : ces trois lettres sont donc
// l'image inversee de leur photo. Vu de la camera, le C s'ouvre a gauche et
// c'est le cote de l'auriculaire qui est devant, comme quand on signe vraiment.

import { euler } from "./kinematics.js";

const STRAIGHT = (spread = 0, bend = 3) => [bend, 4, 3, spread];
const FOLDED = (spread = 0) => [80, 99, 50, spread];
const HOOKED = (spread = 0) => [18, 72, 24, spread];

const FIST = [FOLDED(4), FOLDED(1), FOLDED(-2), FOLDED(-5)];
// Le pouce verrouille le poing (S, I, H), retient les doigts replies (U, V, R,
// X), s'ouvre sur le cote (A, Y, J) ou se couche dans la paume (B, 4).
const NAIL_FRONT = [-0.45, 0.35, 0.82];
const THUMB_LOCK = [[-0.232, 0.471, 0.392], [-0.102, 0.641, 0.682], [0.122, 0.855, 0.658]];
const THUMB_HOLD = [[-0.288, 0.507, 0.347], [-0.093, 0.731, 0.552], [0.155, 0.878, 0.665]];
const THUMB_OUT = [[-0.483, 0.513, 0.143], [-0.704, 0.797, 0.14], [-0.993, 0.891, 0.079]];
const THUMB_IN = [[-0.242, 0.549, 0.307], [0.05, 0.76, 0.3], [0.311, 0.92, 0.25]];
const THUMB_ALONG = [[-0.39, 0.555, 0.212], [-0.479, 0.902, 0.25], [-0.388, 1.191, 0.185]];
const THUMB_BETWEEN = [[-0.309, 0.506, 0.341], [-0.259, 0.862, 0.363], [-0.191, 1.16, 0.309]];

function pose({ fingers, thumb, nail, turn = [0, 0, 0], wrist = [0, -1, 0], shift = [0, 0, 0] }) {
  return { fingers, thumb, nail, turn: euler(...turn), wrist, shift };
}

export const REST = pose({
  fingers: [STRAIGHT(-9, 6), STRAIGHT(-1, 4), STRAIGHT(7, 5), STRAIGHT(17, 8)],
  thumb: [[-0.48, 0.44, 0.14], [-0.78, 0.66, 0.18], [-1, 0.86, 0.2]],
});

export const LETTER_POSES = {
  A: pose({ fingers: FIST, thumb: THUMB_OUT }),
  B: pose({ fingers: [STRAIGHT(3), STRAIGHT(1), STRAIGHT(-1), STRAIGHT(-3)], thumb: THUMB_IN, nail: [-0.5, 0.65, 0.55] }),
  C: pose({
    fingers: [[16, 44, 32, 3], [18, 46, 32, 1], [17, 43, 30, -1], [8, 36, 24, -4]],
    thumb: [[-0.329, 0.37, 0.434], [-0.267, 0.495, 0.765], [-0.215, 0.722, 0.97]],
    nail: [-0.5, -0.75, 0.3],
    turn: [-60, 6, 12],
  }),
  D: pose({
    fingers: [STRAIGHT(-2, 5), [49, 95, 40, 1], [50, 84, 39, 0], [45, 70, 29, -4.5]],
    thumb: [[-0.223, 0.417, 0.43], [-0.087, 0.655, 0.664], [-0.038, 0.95, 0.746]],
    nail: [-0.4, -0.2, 0.9],
    turn: [-72, 2, -14],
  }),
  E: pose({
    fingers: [[-2, 98, 70, 3], [-2, 98, 72, 1], [-2, 98, 70, -1], [0, 98, 68, -3]],
    thumb: [[-0.44, 0.5, 0.24], [-0.57, 0.79, 0.38], [-0.38, 1, 0.42]],
    nail: [-0.85, 0.35, 0.1],
    turn: [0, 4, 0],
  }),
  F: pose({
    fingers: [[70.6, 14, 6, -7], STRAIGHT(-10.6, 4), STRAIGHT(7, 6), STRAIGHT(23, 0)],
    thumb: [[-0.413, 0.532, 0.232], [-0.546, 0.847, 0.343], [-0.506, 1.153, 0.368]],
    turn: [-26.5, -6, 0],
  }),
  G: pose({ fingers: [STRAIGHT(-2), ...FIST.slice(1)], thumb: [[-0.429, 0.523, 0.228], [-0.515, 0.871, 0.263], [-0.434, 1.153, 0.163]] }),
  H: pose({ fingers: [STRAIGHT(-3), FOLDED(1), FOLDED(-2), STRAIGHT(9)], thumb: THUMB_LOCK, nail: NAIL_FRONT }),
  I: pose({ fingers: [...FIST.slice(0, 3), STRAIGHT(14)], thumb: THUMB_LOCK, nail: NAIL_FRONT, turn: [0, 0, -32] }),
  J: pose({ fingers: [...FIST.slice(0, 3), STRAIGHT(22)], thumb: THUMB_OUT, turn: [0, 0, -46] }),
  K: pose({
    fingers: [STRAIGHT(-5, 2), [38, 8, 4, 10], FOLDED(-2), FOLDED(-5)],
    thumb: THUMB_BETWEEN,
    nail: [-0.8, -0.1, 0.4],
    turn: [0, 0, -14],
  }),
  L: pose({ fingers: [STRAIGHT(-2), ...FIST.slice(1)], thumb: [[-0.531, 0.464, 0.133], [-0.863, 0.605, 0.121], [-1.166, 0.569, 0.069]] }),
  M: pose({ fingers: [STRAIGHT(3), STRAIGHT(1), STRAIGHT(-1), STRAIGHT(-3)], thumb: THUMB_ALONG, turn: [172, 0, 88] }),
  N: pose({ fingers: [STRAIGHT(2), STRAIGHT(-1), FOLDED(-2), FOLDED(-5)], thumb: THUMB_ALONG, turn: [172, 0, 88] }),
  O: pose({
    fingers: [[50, 83.5, 37.4, 0], [49.5, 94, 37, 1], [43.6, 89, 37.3, -2.6], [46.6, 66.7, 26.8, -10.4]],
    thumb: [[-0.259, 0.4, 0.436], [-0.222, 0.664, 0.678], [-0.158, 0.959, 0.747]],
    nail: [-0.4, -0.2, 0.9],
    turn: [-60, 2, 4],
  }),
  P: pose({
    fingers: [STRAIGHT(-3, 40), [40, 8, 4, 8], FOLDED(-2), FOLDED(-5)],
    thumb: [[-0.243, 0.499, 0.366], [-0.173, 0.845, 0.438], [-0.082, 1.136, 0.384]],
    turn: [138, 0, -104],
  }),
  Q: pose({
    fingers: [[36, 8, 4, -2], ...FIST.slice(1)],
    thumb: [[-0.349, 0.55, 0.261], [-0.374, 0.907, 0.3], [-0.375, 1.176, 0.454]],
    nail: [-0.95, 0, -0.1],
    turn: [125, 0, -104],
  }),
  R: pose({ fingers: [[18, 6, 4, 8.6], [-8, 8, 8, -9.6], FOLDED(-2), FOLDED(-5)], thumb: THUMB_HOLD, nail: NAIL_FRONT }),
  S: pose({ fingers: FIST, thumb: THUMB_LOCK, nail: NAIL_FRONT }),
  T: pose({
    fingers: [[77.8, 25, 5, -17], STRAIGHT(-6, 7), STRAIGHT(5, 4), STRAIGHT(24, 4)],
    thumb: [[-0.16, 0.541, 0.318], [-0.121, 0.835, 0.523], [-0.156, 1.109, 0.664]],
    turn: [-43, -3, 0],
  }),
  U: pose({ fingers: [STRAIGHT(-3), STRAIGHT(1), FOLDED(-2), FOLDED(-5)], thumb: THUMB_HOLD, nail: NAIL_FRONT }),
  V: pose({ fingers: [STRAIGHT(-11), STRAIGHT(13), FOLDED(-1), FOLDED(-5)], thumb: THUMB_HOLD, nail: NAIL_FRONT }),
  W: pose({
    fingers: [STRAIGHT(-13), STRAIGHT(0), STRAIGHT(13), FOLDED(-7)],
    thumb: [[-0.245, 0.487, 0.377], [0.024, 0.673, 0.526], [0.308, 0.798, 0.516]],
    nail: NAIL_FRONT,
  }),
  X: pose({ fingers: [HOOKED(-9), HOOKED(9), FOLDED(-1), FOLDED(-5)], thumb: THUMB_HOLD, nail: NAIL_FRONT }),
  Y: pose({ fingers: [...FIST.slice(0, 3), STRAIGHT(22)], thumb: THUMB_OUT, turn: [0, 0, -8] }),
  Z: pose({
    fingers: [STRAIGHT(-2), ...FIST.slice(1)],
    thumb: [[-0.278, 0.524, 0.332], [-0.307, 0.793, 0.57], [-0.167, 1.044, 0.685]],
    nail: NAIL_FRONT,
    turn: [12, 0, -20],
  }),
};

// Les nombres de 1 a 5 : en LSF on compte a partir du pouce.
export const NUMBER_POSES = {
  1: pose({ fingers: FIST, thumb: THUMB_OUT, turn: [0, 0, -52] }),
  2: pose({ fingers: [STRAIGHT(-2), ...FIST.slice(1)], thumb: THUMB_OUT }),
  3: pose({ fingers: [STRAIGHT(-9), STRAIGHT(8), FOLDED(-2), FOLDED(-5)], thumb: THUMB_OUT }),
  4: pose({ fingers: [STRAIGHT(-9), STRAIGHT(-1), STRAIGHT(7), STRAIGHT(16)], thumb: THUMB_IN, nail: [-0.5, 0.65, 0.55] }),
  5: REST,
};

// J, P et Z sont des lettres en mouvement. Chaque etape modifie la pose de
// base : rotation supplementaire dans l'image (degres), decalage, ou autre forme
// de depart. Sens des fleches des photos : le J releve l'auriculaire, le P est un
// K dresse qui bascule vers le sol, comme sur toutes les prises filmees.
export const MOTIONS = {
  J: [{ roll: 0 }, { roll: 62 }],
  P: [{ pose: LETTER_POSES.K }, {}],
  Z: [{ shift: [-0.42, 0.34, 0] }, { shift: [0.42, 0.34, 0] }, { shift: [-0.42, -0.34, 0] }, { shift: [0.42, -0.34, 0] }],
};
// - arm : la part de la rotation que suit l'avant-bras, le reste vient du poignet ;
// - tip : le bout de doigt dont on montre la trace (numero MediaPipe) ;
// - stroke : duree d'un trait, en millisecondes.
export const MOTION_DETAILS = {
  J: { arm: 0.5, tip: 20, stroke: 820 },
  P: { arm: 0, tip: 8, stroke: 760 },
  Z: { arm: 1, tip: 8, stroke: 430 },
};
