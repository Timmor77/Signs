// Mesure la lecture de J, P et Z sur de vraies sequences de points.
//
// Les sequences sont privees : ml/export_motion_sequences.py les prepare.
//   node scripts/evaluate-motion.mjs <sequences.json> [--verbose] [--write]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MotionReader } from "../src/recognition/motion.js";
import { DYNAMIC_LETTERS, encodeHandShape } from "../src/recognition/staticAlphabet.js";
import { loadClassifier } from "./node-classifier.mjs";

const sequences = JSON.parse(readFileSync(process.argv[2]));
const verbose = process.argv.includes("--verbose");
const only = process.argv.find((option) => option.startsWith("--session="))?.slice(10);
const classify = loadClassifier();
const points = (list) => list.map(([x, y, z]) => ({ x, y, z }));

const prepared = sequences.filter((sequence) => !only || sequence.session === only).map((sequence) => ({
  ...sequence,
  readings: sequence.image.map((image, i) => {
    if (!image) return null;
    const landmarks = points(image);
    const features = encodeHandShape(landmarks, sequence.aspect);
    return features && { landmarks, world: points(sequence.world[i]), probabilities: classify(features), aspect: sequence.aspect, now: (i * 1000) / sequence.fps };
  }),
}));

// La meme main vue dans un miroir : une main gauche.
function mirror(reading) {
  const landmarks = reading.landmarks.map((p) => ({ ...p, x: 1 - p.x }));
  return { ...reading, landmarks, world: reading.world.map((p) => ({ ...p, x: -p.x })), probabilities: classify(encodeHandShape(landmarks, reading.aspect)) };
}

// Les instants (en images) ou la lettre demandee est validee. `every` : 1 garde
// 30 images par seconde, 2 en garde 15, comme sur un telephone lent. `speed` :
// 2 rejoue le geste deux fois plus vite.
function detections(sequence, letter, { every = 1, speed = 1, left = false } = {}) {
  const reader = new MotionReader(letter);
  const found = [];
  sequence.readings.forEach((reading, i) => {
    if (i % every || !reading) return;
    if (reader.push({ ...(left ? mirror(reading) : reading), now: reading.now / speed }).done) found.push(i);
  });
  return found;
}

// Le Z a l'envers n'est pas un Z : la main gauche ne se mesure que sur J et P.
const CONDITIONS = {
  "30 images/s": {}, "15 images/s": { every: 2 }, "10 images/s": { every: 3 },
  "geste 2x plus lent": { speed: 0.5 }, "geste 1,5x plus rapide": { speed: 1.5 }, "main gauche (J, P)": { left: true },
};

const metrics = {};
for (const session of new Set(prepared.map((sequence) => sequence.session))) {
  const group = prepared.filter((sequence) => sequence.session === session);
  const result = { takes: 0, found: Object.fromEntries(Object.keys(CONDITIONS).map((name) => [name, 0])), checks: 0, false_alarms: 0, details: {} };
  for (const letter of DYNAMIC_LETTERS) {
    const video = group.find((sequence) => sequence.letter === letter);
    if (video) {
      result.takes += video.bounds.length;
      result.details[letter] = { takes: video.bounds.length };
      for (const [name, options] of Object.entries(CONDITIONS)) {
        if (options.left && letter === "Z") continue;
        // Une prise compte si le geste est valide avant la prise suivante.
        const found = detections(video, letter, options);
        const hits = video.bounds.filter(([start], i) => found.some((frame) => frame >= start && frame < (video.bounds[i + 1]?.[0] ?? Infinity))).length;
        result.found[name] += hits;
        result.details[letter][name] = hits;
      }
      if (verbose) console.log(session, letter, "prises", JSON.stringify(video.bounds), "validées à", detections(video, letter).join(", "));
    }
    for (const other of group) {
      if (other.letter === letter) continue;
      const wrong = detections(other, letter);
      result.checks += 1;
      result.false_alarms += wrong.length ? 1 : 0;
      if (wrong.length) console.log("  FAUX", session, `${letter} validé pendant ${other.letter}`, wrong.join(", "));
    }
  }
  result.minutes = Number((group.reduce((sum, sequence) => sum + sequence.image.length / sequence.fps, 0) / 60).toFixed(1));
  metrics[session] = result;
  console.log(`${session} : ${result.false_alarms} fausse(s) alerte(s) sur ${result.checks} essais`);
  for (const [name, count] of Object.entries(result.found)) console.log(`  ${name.padEnd(24)} ${count}/${name.includes("gauche") ? result.takes - (result.details.Z?.takes ?? 0) : result.takes}`);
}
if (process.argv.includes("--write")) {
  const folder = new URL("../../../reports/motion_letters_v16/", import.meta.url);
  mkdirSync(folder, { recursive: true });
  writeFileSync(new URL("metrics.json", folder), `${JSON.stringify(metrics, null, 2)}\n`);
}
