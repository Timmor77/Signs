import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LETTERS } from "../src/content/letters.js";
import { EXPECTED, coachLetter, measureHand } from "../src/recognition/coach.js";

const { hands } = JSON.parse(readFileSync(new URL("./fixtures/reference-hands.json", import.meta.url)));
const points = (list) => list.map(([x, y, z]) => ({ x, y, z }));
const measure = (letter) => measureHand(points(hands[letter].world), points(hands[letter].image), hands[letter].aspect);

test("chaque lettre a un attendu pour les quatre doigts", () => {
  assert.deepEqual(Object.keys(EXPECTED).sort(), Object.keys(LETTERS).sort());
  for (const states of Object.values(EXPECTED)) assert.equal(states.length, 4);
});

// Sur la photo du Q, l'index cache le majeur : MediaPipe les confond.
test("le coach ne corrige aucun doigt sur la photo de la bonne lettre", () => {
  const complaints = {};
  for (const letter of Object.keys(hands).filter((name) => name !== "Q")) {
    const wrong = coachLetter(letter, measure(letter), letter).fingers.filter((finger) => !finger.ok);
    if (wrong.length) complaints[letter] = wrong.map((finger) => finger.name);
  }
  assert.deepEqual(complaints, {});
});

test("il nomme les doigts a changer", () => {
  assert.equal(coachLetter("V", measure("S"), "S").tip, "Tendez l’index et le majeur.");
  assert.equal(coachLetter("S", measure("L"), "L").tip, "Repliez l’index dans la paume.");
  assert.equal(coachLetter("W", measure("V"), "V").tip, "Tendez l’annulaire.");
  assert.equal(coachLetter("I", measure("Y"), "Y").tip, "Repliez le pouce sur les doigts.");
});

test("a doigts egaux, il explique la confusion", () => {
  assert.match(coachLetter("A", measure("A"), "S").tip, /pouce/);
  assert.match(coachLetter("R", measure("U"), "U").tip, /Croisez/);
  assert.match(coachLetter("M", { ...measure("B") }, "B").tip, /sur le côté/);
});

test("sans mesure, il se tait", () => {
  assert.equal(measureHand(null, null, 1), null);
  assert.equal(coachLetter("A", null, "S"), null);
});
