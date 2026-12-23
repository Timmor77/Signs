import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LETTERS } from "../src/content/letters.js";
import { EXPECTED, coachLetter, measureHand } from "../src/recognition/coach.js";

const { hands } = JSON.parse(readFileSync(new URL("./fixtures/reference-hands.json", import.meta.url)));
const points = (list) => list.map(([x, y, z]) => ({ x, y, z }));
const tip = (letter, hand, read, language = "fr") => coachLetter(letter, hand, read, language).tip;
const measure = (letter) => measureHand(points(hands[letter].world), points(hands[letter].image), hands[letter].aspect);

test("chaque lettre a un attendu pour les quatre doigts", () => {
  assert.deepEqual(Object.keys(EXPECTED).sort(), Object.keys(LETTERS.fr).sort());
  for (const states of Object.values(EXPECTED)) assert.equal(states.length, 4);
});

// Sur la photo du Q, l'index cache le majeur : MediaPipe les confond.
test("le coach ne corrige aucun doigt sur la photo de la bonne lettre", () => {
  const complaints = {};
  for (const letter of Object.keys(hands).filter((name) => name !== "Q")) {
    const wrong = coachLetter(letter, measure(letter), letter, "fr").fingers.filter((finger) => !finger.ok);
    if (wrong.length) complaints[letter] = wrong.map((finger) => finger.name);
  }
  assert.deepEqual(complaints, {});
});

test("il nomme les doigts a changer", () => {
  assert.equal(tip("V", measure("S"), "S"), "Tendez l’index et le majeur.");
  assert.equal(tip("S", measure("L"), "L"), "Repliez l’index dans la paume.");
  assert.equal(tip("W", measure("V"), "V"), "Tendez l’annulaire.");
  assert.equal(tip("I", measure("Y"), "Y"), "Repliez le pouce sur les doigts.");
});

test("la meme consigne existe en anglais", () => {
  assert.equal(tip("V", measure("S"), "S", "en"), "Straighten the index and middle fingers.");
  assert.equal(tip("S", measure("L"), "L", "en"), "Fold the index finger into the palm.");
  assert.equal(tip("B", measure("S"), "S", "en"), "Straighten the index, middle, ring and little fingers.");
  assert.equal(coachLetter("V", measure("S"), "S", "en").fingers[0].name, "index finger");
});

test("a doigts egaux, il explique la confusion", () => {
  assert.match(tip("A", measure("A"), "S"), /pouce/);
  assert.match(tip("R", measure("U"), "U"), /Croisez/);
  assert.match(tip("M", { ...measure("B") }, "B"), /sur le côté/);
});

test("sans mesure, il se tait", () => {
  assert.equal(measureHand(null, null, 1), null);
  assert.equal(coachLetter("A", null, "S", "fr"), null);
});
