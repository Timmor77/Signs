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
import { bilingual } from "../i18n.js";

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

const enumerate = (names, and) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}`);

// « Extend the index and middle fingers » : le mot « finger » vient une fois, a la fin.
const englishFingers = (names) => `the ${enumerate(names, "and")} finger${names.length > 1 ? "s" : ""}`;

export const COACH = bilingual({
  // De l'index a l'auriculaire : seuls, puis dans une consigne.
  names: [
    { fr: "index", en: "index finger" },
    { fr: "majeur", en: "middle finger" },
    { fr: "annulaire", en: "ring finger" },
    { fr: "auriculaire", en: "little finger" },
  ],
  inOrder: [
    { fr: "l’index", en: "index" },
    { fr: "le majeur", en: "middle" },
    { fr: "l’annulaire", en: "ring" },
    { fr: "l’auriculaire", en: "little" },
  ],
  orders: {
    tendu: { fr: (names) => `Tendez ${enumerate(names, "et")}.`, en: (names) => `Straighten ${englishFingers(names)}.` },
    plie: { fr: (names) => `Repliez ${enumerate(names, "et")} dans la paume.`, en: (names) => `Fold ${englishFingers(names)} into the palm.` },
    courbe: { fr: (names) => `Courbez ${enumerate(names, "et")}, sans fermer le poing.`, en: (names) => `Curve ${englishFingers(names)} without making a fist.` },
    libre: { fr: (names) => `Dépliez ${enumerate(names, "et")}.`, en: (names) => `Unfold ${englishFingers(names)}.` },
  },
  sideways: { fr: "Tournez la main : les doigts pointent sur le côté, le dos de la main vers la caméra.", en: "Turn your hand: fingers pointing sideways, back of the hand facing the camera." },
  profile: { fr: "Tournez la main de profil pour montrer la courbe des doigts.", en: "Turn your hand to the side to show the curve of the fingers." },
  // Ce que les doigts seuls ne disent pas : la confusion constatee, et quoi
  // changer. Issu de l'exploration des frontieres du modele autour de chaque pose.
  confusions: {
    "A>S": { fr: "Écartez le pouce sur le côté, au lieu de le poser sur les doigts.", en: "Move your thumb out to the side instead of resting it on the fingers." },
    "S>A": { fr: "Ramenez le pouce devant les doigts repliés.", en: "Bring your thumb in front of the folded fingers." },
    "C>O": { fr: "Ouvrez la main : le pouce et les doigts ne se touchent pas.", en: "Open your hand: the thumb and fingers do not touch." },
    "C>D": { fr: "Écartez le pouce des autres doigts et courbez aussi l’index.", en: "Move your thumb away from the other fingers and curve the index finger too." },
    "O>C": { fr: "Refermez le rond : le bout des doigts touche le pouce.", en: "Close the ring: the fingertips touch the thumb." },
    "O>E": { fr: "Arrondissez davantage les doigts pour former un cercle.", en: "Round your fingers more to make a circle." },
    "E>O": { fr: "Repliez les doigts en griffe, au lieu d’un rond.", en: "Bend your fingers like claws instead of a ring." },
    "D>H": { fr: "Tournez la main de profil : le rond doit être visible par la caméra.", en: "Turn your hand to the side: the camera must be able to see the ring." },
    "F>T": { fr: "Passez le pouce de l’autre côté de l’index, vers l’extérieur.", en: "Move your thumb to the other side of the index finger, the outer side." },
    "T>F": { fr: "Passez le pouce de l’autre côté de l’index, vers la paume.", en: "Move your thumb to the other side of the index finger, the palm side." },
    "G>L": { fr: "Rapprochez le pouce de l’index.", en: "Bring your thumb closer to the index finger." },
    "L>G": { fr: "Écartez franchement le pouce, à angle droit de l’index.", en: "Move your thumb well out, at a right angle to the index finger." },
    "K>U": { fr: "Écartez l’index du majeur et glissez le pouce entre les deux.", en: "Spread the index and middle fingers and slip your thumb between them." },
    "K>V": { fr: "Glissez le bout du pouce entre l’index et le majeur.", en: "Slip the tip of your thumb between the index and middle fingers." },
    "V>K": { fr: "Posez le pouce sur les doigts repliés, pas entre l’index et le majeur.", en: "Rest your thumb on the folded fingers, not between the index and middle fingers." },
    "V>U": { fr: "Écartez davantage l’index et le majeur.", en: "Spread the index and middle fingers further apart." },
    "U>V": { fr: "Rapprochez l’index et le majeur.", en: "Bring the index and middle fingers closer together." },
    "U>R": { fr: "Desserrez très légèrement l’index et le majeur, bien parallèles.", en: "Loosen the index and middle fingers very slightly, keeping them parallel." },
    "R>U": { fr: "Croisez franchement le majeur derrière l’index.", en: "Cross the middle finger fully behind the index finger." },
    "M>N": { fr: "Tendez aussi l’annulaire et l’auriculaire.", en: "Straighten the ring and little fingers too." },
    "N>M": { fr: "Repliez l’annulaire et l’auriculaire.", en: "Fold the ring and little fingers." },
    "Q>N": { fr: "Orientez l’index et le pouce vers le sol.", en: "Point the index finger and thumb at the floor." },
    "I>Y": { fr: "Repliez le pouce sur les doigts.", en: "Fold your thumb over the fingers." },
    "Y>I": { fr: "Écartez le pouce, à l’opposé de l’auriculaire.", en: "Move your thumb out, away from the little finger." },
    "X>V": { fr: "Pliez l’index et le majeur en crochet.", en: "Bend the index and middle fingers into hooks." },
  },
});

const SIDEWAYS = { M: true, N: true };
const PROFILE = { C: true, D: true, O: true };

// Rend l'etat des quatre doigts et une seule consigne, ou null si la forme
// des doigts convient deja.
export function coachLetter(letter, measure, readLetter, language) {
  const wanted = EXPECTED[letter];
  if (!wanted || !measure) return null;
  const { names, inOrder, orders, sideways, profile, confusions } = COACH[language];
  const fingers = wanted.map((state, i) => ({ name: names[i], ok: matches(state, measure.fingers[i]) }));
  const wrong = {};
  fingers.forEach((finger, i) => {
    if (!finger.ok) (wrong[wanted[i]] ??= []).push(inOrder[i]);
  });
  let tip = null;
  const [worst] = Object.entries(wrong).sort((a, b) => b[1].length - a[1].length);
  if (worst) tip = orders[worst[0]](worst[1]);
  else if (SIDEWAYS[letter] && Math.abs(measure.tilt) < 45) tip = sideways;
  else if (PROFILE[letter] && measure.facing > 0.85) tip = profile;
  else if (letter === "R" && !measure.crossed) tip = confusions["R>U"];
  else if (readLetter && readLetter !== letter) tip = confusions[`${letter}>${readLetter}`] ?? null;
  return { fingers, tip };
}
