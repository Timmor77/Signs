// Le coach : comparer la main de l'eleve a la pose attendue, doigt par doigt,
// et dire la seule chose a corriger maintenant.
//
// Il ne demande aucune donnee d'entrainement : l'attendu se deduit des poses 3D
// (src/hand/poses.js) et la mesure vient des points 3D de MediaPipe. Il ne
// decide jamais qu'une lettre est juste, c'est le role du modele ; il explique.
//
// Seuils cales sur les 25 photos de reference ou une main est detectee : un
// doigt tendu y atteint 1,41 a 2,20 longueurs de paume depuis le poignet, un
// doigt plie 0,38 a 1,10 (tests/coach.test.mjs).

import { LETTER_POSES } from "../hand/poses.js";

export const FINGER_NAMES = ["pouce", "index", "majeur", "annulaire", "auriculaire"];
const ARTICLES = ["le pouce", "l’index", "le majeur", "l’annulaire", "l’auriculaire"];

const minus = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const size = (a) => Math.hypot(a[0], a[1], a[2]);
const between = (a, b) => size(minus(a, b));
const angle = (a, b) => (Math.acos(Math.min(1, Math.max(-1, dot(a, b) / (size(a) * size(b) || 1)))) * 180) / Math.PI;

// Etat attendu de chaque doigt, lu dans la pose 3D de la lettre.
function wantedState([base, middle]) {
  if (middle > 60) return base > 60 ? "plie" : "courbe";
  if (middle > 35) return "courbe";
  return base > 40 ? "libre" : "tendu";
}

export const EXPECTED = Object.fromEntries(
  Object.entries(LETTER_POSES).map(([letter, pose]) => [letter, pose.fingers.map(wantedState)]),
);

// `world` : les 21 points 3D (metres) ; `image` : les 21 points de l'image.
export function measureHand(world, image, aspect) {
  if (!world || world.length !== 21) return null;
  const palm = between(world[0], world[9]);
  if (!(palm > 1e-6)) return null;
  const fingers = [5, 9, 13, 17].map((knuckle) => {
    const length = between(world[knuckle], world[knuckle + 1]) + between(world[knuckle + 1], world[knuckle + 2]) + between(world[knuckle + 2], world[knuckle + 3]);
    return {
      straightness: between(world[knuckle], world[knuckle + 3]) / (length || 1),
      reach: between(world[0], world[knuckle + 3]) / palm,
    };
  });
  const direction = (knuckle) => minus(world[knuckle + 3], world[knuckle]);
  const across = minus(world[9], world[5]);
  const normal = crossed(minus(world[9], world[0]), minus(world[17], world[5]));
  const up = image ? [(image[9].x - image[0].x) * aspect, image[0].y - image[9].y] : [0, 1];
  return {
    fingers,
    spread: angle(direction(5), direction(9)),
    // Doigts croises : les bouts sont dans l'ordre inverse des bases.
    crossed: dot(minus(world[12], world[8]), across) < 0,
    // 1 : paume (ou dos) face a la camera ; 0 : main de profil.
    facing: Math.abs(normal[2]) / (size(normal) || 1),
    tilt: (Math.atan2(up[0], up[1]) * 180) / Math.PI,
  };
}

function matches(wanted, { straightness, reach }) {
  if (wanted === "tendu") return straightness > 0.86 && reach > 1.25;
  if (wanted === "plie") return reach < 1.25;
  if (wanted === "courbe") return straightness < 0.93 && reach > 0.95;
  return reach > 0.95;
}

const ORDERS = {
  tendu: (names) => `Tendez ${names}.`,
  plie: (names) => `Repliez ${names} dans la paume.`,
  courbe: (names) => `Courbez ${names}, sans fermer le poing.`,
  libre: (names) => `Dépliez ${names}.`,
};

const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`);

// Ce que les doigts seuls ne disent pas : la confusion constatee, et quoi
// changer. Issu de l'exploration des frontieres du modele autour de chaque pose.
const CONFUSIONS = {
  "A>S": "Écartez le pouce sur le côté, au lieu de le poser sur les doigts.",
  "S>A": "Ramenez le pouce devant les doigts repliés.",
  "C>O": "Ouvrez la main : le pouce et les doigts ne se touchent pas.",
  "C>D": "Écartez le pouce des autres doigts et courbez aussi l’index.",
  "O>C": "Refermez le rond : le bout des doigts touche le pouce.",
  "O>E": "Arrondissez davantage les doigts pour former un cercle.",
  "E>O": "Repliez les doigts en griffe, au lieu d’un rond.",
  "D>H": "Tournez la main de profil : le rond doit être visible par la caméra.",
  "F>T": "Passez le pouce de l’autre côté de l’index, vers l’extérieur.",
  "T>F": "Passez le pouce de l’autre côté de l’index, vers la paume.",
  "G>L": "Rapprochez le pouce de l’index.",
  "L>G": "Écartez franchement le pouce, à angle droit de l’index.",
  "K>U": "Écartez l’index du majeur et glissez le pouce entre les deux.",
  "K>V": "Glissez le bout du pouce entre l’index et le majeur.",
  "V>K": "Posez le pouce sur les doigts repliés, pas entre l’index et le majeur.",
  "V>U": "Écartez davantage l’index et le majeur.",
  "U>V": "Rapprochez l’index et le majeur.",
  "U>R": "Desserrez très légèrement l’index et le majeur, bien parallèles.",
  "R>U": "Croisez franchement le majeur derrière l’index.",
  "M>N": "Tendez aussi l’annulaire et l’auriculaire.",
  "N>M": "Repliez l’annulaire et l’auriculaire.",
  "Q>N": "Orientez l’index et le pouce vers le sol.",
  "I>Y": "Repliez le pouce sur les doigts.",
  "Y>I": "Écartez le pouce, à l’opposé de l’auriculaire.",
  "X>V": "Pliez l’index et le majeur en crochet.",
};

const SIDEWAYS = { M: true, N: true };
const PROFILE = { C: true, D: true, O: true };

// Rend l'etat des quatre doigts et une seule consigne, ou null si la forme
// des doigts convient deja.
export function coachLetter(letter, measure, readLetter) {
  const wanted = EXPECTED[letter];
  if (!wanted || !measure) return null;
  const fingers = wanted.map((state, i) => ({ name: FINGER_NAMES[i + 1], ok: matches(state, measure.fingers[i]) }));
  const wrong = {};
  fingers.forEach((finger, i) => {
    if (!finger.ok) (wrong[wanted[i]] ??= []).push(ARTICLES[i + 1]);
  });
  let tip = null;
  const [worst] = Object.entries(wrong).sort((a, b) => b[1].length - a[1].length);
  if (worst) tip = ORDERS[worst[0]](list(worst[1]));
  else if (SIDEWAYS[letter] && Math.abs(measure.tilt) < 45) tip = "Tournez la main : les doigts pointent sur le côté, le dos de la main vers la caméra.";
  else if (PROFILE[letter] && measure.facing > 0.85) tip = "Tournez la main de profil pour montrer la courbe des doigts.";
  else if (letter === "R" && !measure.crossed) tip = CONFUSIONS["R>U"];
  else if (readLetter && readLetter !== letter) tip = CONFUSIONS[`${letter}>${readLetter}`] ?? null;
  return { fingers, tip };
}
