import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { handJoints, rotate } from "../src/hand/kinematics.js";
import { LETTER_POSES } from "../src/hand/poses.js";
import { PredictionSmoother, STATIC_LABELS, encodeHandShape, topK } from "../src/recognition/staticAlphabet.js";
import { loadClassifier } from "../scripts/node-classifier.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const { hands } = read("./fixtures/reference-hands.json");
const classify = await loadClassifier();
const best = (probabilities) => STATIC_LABELS[probabilities.indexOf(Math.max(...probabilities))];
const points = (list) => list.map(([x, y, z]) => ({ x, y, z }));

test("le modele rend les probabilites attendues", async () => {
  const fixture = read("../public/models/static-alphabet.parity.json");
  for (const sample of fixture.samples) {
    const probabilities = await classify(Float32Array.from(sample.features));
    sample.expected_probabilities.forEach((expected, i) => assert.ok(Math.abs(expected - probabilities[i]) < fixture.tolerance));
  }
});

test("une meme main donne les memes valeurs quel que soit le format de la camera", () => {
  const square = points(hands.L.image).map((p) => ({ x: p.x * hands.L.aspect, y: p.y, z: p.z * hands.L.aspect }));
  const film = (aspect) => encodeHandShape(square.map((p) => ({ x: p.x / aspect, y: p.y, z: p.z / aspect })), aspect);
  const reference = film(16 / 9);
  for (const aspect of [4 / 3, 1, 3 / 4, 9 / 16]) film(aspect).forEach((value, i) => assert.ok(Math.abs(value - reference[i]) < 1e-4, `format ${aspect}, valeur ${i}`));
});

test("une main inexploitable est refusee", () => {
  assert.equal(encodeHandShape(null, 1), null);
  assert.equal(encodeHandShape(points(hands.L.image).slice(1), 1), null);
  assert.equal(encodeHandShape(points(hands.L.image), 0), null);
  assert.equal(encodeHandShape(Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 })), 1), null);
});

// Le modele 3D montre a l'eleve doit etre celui que la camera accepte.
test("le modele lit la bonne lettre sur les 23 poses 3D", async () => {
  const wrong = [];
  for (const letter of STATIC_LABELS) {
    const pose = LETTER_POSES[letter];
    const landmarks = handJoints(pose).map((p) => rotate(pose.turn, p)).map(([x, y, z]) => ({ x, y: -y, z: -z }));
    const read = best(await classify(encodeHandShape(landmarks, 1)));
    if (read !== letter) wrong.push(`${letter} lu ${read}`);
  }
  assert.deepEqual(wrong, []);
});

test("au moins 19 des 23 photos d'une troisieme personne sont lues", async () => {
  let right = 0;
  for (const letter of STATIC_LABELS) right += best(await classify(encodeHandShape(points(hands[letter].image), hands[letter].aspect))) === letter ? 1 : 0;
  assert.ok(right >= 19, `${right}/23`);
});

const certain = (letter) => Float32Array.from(STATIC_LABELS, (label) => (label === letter ? 1 : 0));

test("le lissage compte en temps, pas en images", () => {
  for (const interval of [16, 80]) {
    const smoother = new PredictionSmoother();
    let state;
    for (let now = 0; now <= 800; now += interval) state = smoother.push(certain("A"), now);
    assert.equal(state.label, "A");
    assert.ok(Math.abs(state.heldMs - 800) <= interval);
  }
});

test("une image ratee n'interrompt pas la pose, une vraie absence si", () => {
  const smoother = new PredictionSmoother();
  smoother.push(certain("A"), 0);
  assert.equal(smoother.isGone(200), false);
  assert.equal(smoother.push(certain("A"), 200).heldMs, 200);
  assert.equal(smoother.isGone(700), true);
  assert.equal(smoother.push(certain("A"), 900).heldMs, 0);
});

test("topK trie et borne", () => {
  assert.deepEqual(topK(certain("C"), 2).map((entry) => entry.label), ["C", "A"]);
});
