// Mesure le code de reconnaissance livre, sans nouvelle donnee.
//
// Trois sources que l'entrainement n'a jamais vues : les photos de reference
// (une troisieme personne), les captures externes du fichier de parite, et les
// poses 3D de l'application. Pour chacune, on compare l'encodage d'origine, qui
// dependait du format de la camera, a `encodeHandShape`.
//
//   node scripts/evaluate-inference.mjs [--write]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { LETTER_POSES } from "../src/hand/poses.js";
import { handJoints, rotate } from "../src/hand/kinematics.js";
import { INPUT_STRETCH, STATIC_LABELS, encodeHandShape } from "../src/recognition/staticAlphabet.js";
import { loadClassifier } from "./node-classifier.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const { hands } = read("../tests/fixtures/reference-hands.json");
const parity = read("../public/models/static-alphabet.parity.json");
const classify = await loadClassifier();

// Tout est ramene en unites carrees (x et y a la meme echelle).
const SOURCES = {
  photos: STATIC_LABELS.map((letter) => [letter, hands[letter].image.map(([x, y, z]) => [x * hands[letter].aspect, y, z * hands[letter].aspect])]),
  // Captures externes : images carrees de 768 px.
  captures: parity.samples.map((sample) => [sample.true_label, Array.from({ length: 21 }, (_, i) => sample.features.slice(i * 3, i * 3 + 3))]),
  poses: STATIC_LABELS.map((letter) => [letter, handJoints(LETTER_POSES[letter]).map((p) => rotate(LETTER_POSES[letter].turn, p)).map(([x, y, z]) => [x, -y, -z])]),
};
const CAMERAS = { "webcam 16:9": 16 / 9, "webcam 4:3": 4 / 3, "téléphone 3:4": 3 / 4, "téléphone 9:16": 9 / 16 };
const ANGLES = [-12, -6, 0, 6, 12];

// Ce que MediaPipe renverrait si cette main etait filmee dans ce format.
function film(points, aspect, mirror, degrees) {
  const angle = (degrees * Math.PI) / 180;
  const [ox, oy, oz] = points[0];
  return points.map(([x, y, z]) => {
    const dx = (x - ox) * mirror;
    const dy = y - oy;
    return { x: (dx * Math.cos(angle) - dy * Math.sin(angle)) / aspect, y: dx * Math.sin(angle) + dy * Math.cos(angle), z: (z - oz) / aspect };
  });
}

// L'encodage d'avant : les coordonnees normalisees, telles quelles.
const legacy = (landmarks) => encodeHandShape(landmarks, 1 / INPUT_STRETCH);

async function accuracy(source, encode) {
  let right = 0;
  let count = 0;
  for (const [letter, points] of source) {
    for (const mirror of [1, -1]) {
      for (const degrees of ANGLES) {
        const probabilities = await classify(encode(points, mirror, degrees));
        const best = probabilities.indexOf(Math.max(...probabilities));
        right += STATIC_LABELS[best] === letter ? 1 : 0;
        count += 1;
      }
    }
  }
  return right / count;
}

const metrics = { protocol: { rotations_degrees: ANGLES, both_hands: true }, sources: {} };
for (const [name, source] of Object.entries(SOURCES)) {
  const before = {};
  for (const [camera, aspect] of Object.entries(CAMERAS)) before[camera] = await accuracy(source, (points, mirror, degrees) => legacy(film(points, aspect, mirror, degrees)));
  const after = await accuracy(source, (points, mirror, degrees) => encodeHandShape(film(points, 16 / 9, mirror, degrees), 16 / 9));
  metrics.sources[name] = { hands: source.length, before, after };
}
const sweep = {};
for (const stretch of [0.5625, 0.75, 1, 1.2, 4 / 3, 1.5, 16 / 9, 2]) {
  const row = {};
  for (const [name, source] of Object.entries(SOURCES)) row[name] = await accuracy(source, (points, mirror, degrees) => encodeHandShape(film(points, 1, mirror, degrees), stretch / INPUT_STRETCH));
  sweep[stretch.toFixed(3)] = row;
}
metrics.stretch_sweep = sweep;

const percent = (value) => `${(value * 100).toFixed(1).replace(".", ",")} %`;
for (const [name, { hands: count, before, after }] of Object.entries(metrics.sources)) {
  console.log(`${name} (${count} mains)`);
  for (const [camera, value] of Object.entries(before)) console.log(`  avant, ${camera.padEnd(15)} ${percent(value)}`);
  console.log(`  après, tout format     ${percent(after)}`);
}
console.log("étirement", Object.entries(sweep).map(([k, v]) => `${k}: ${Object.values(v).map(percent).join(" / ")}`).join("\n          "));
if (process.argv.includes("--write")) {
  const folder = new URL("../../../reports/web_inference_v15/", import.meta.url);
  mkdirSync(folder, { recursive: true });
  writeFileSync(new URL("metrics.json", folder), `${JSON.stringify(metrics, (_, v) => (typeof v === "number" ? Number(v.toFixed(4)) : v), 2)}\n`);
}
