import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { FALLBACK_LESSONS } from "../src/content/catalog.js";
import { LESSON_CONTENT } from "../src/content/curriculum.js";
import { LETTERS, LOOKALIKES, NUMBERS, STATIC_ORDER, photoCaption, similarLetters } from "../src/content/letters.js";
import { LETTER_POSES, NUMBER_POSES } from "../src/hand/poses.js";
import { toLetters } from "../src/progress.js";
import { MOTION_STEPS } from "../src/recognition/motion.js";
import { STATIC_LABELS, isDynamic } from "../src/recognition/staticAlphabet.js";
import { parseHash } from "../src/router.js";

const steps = Object.entries(LESSON_CONTENT).flatMap(([slug, list]) => list.map((step, i) => ({ ...step, where: `${slug}, étape ${i + 1}` })));

test("chaque lecon du catalogue a un contenu, et inversement", () => {
  assert.deepEqual(Object.keys(LESSON_CONTENT).sort(), FALLBACK_LESSONS.map((lesson) => lesson.slug).sort());
});

test("chaque lettre a une description, une pose et une photo", () => {
  for (const letter of Object.keys(LETTERS)) {
    assert.ok(LETTERS[letter].tip && LETTERS[letter].detail && LETTER_POSES[letter], letter);
    assert.ok(existsSync(new URL(`../public/alphabet/${letter.toLowerCase()}.jpg`, import.meta.url)), letter);
    assert.equal(Boolean(LETTERS[letter].dynamic), isDynamic(letter));
    assert.ok(!similarLetters(letter).includes(letter) && similarLetters(letter).length === 3, letter);
  }
  assert.deepEqual(STATIC_ORDER, STATIC_LABELS);
  assert.deepEqual(Object.keys(NUMBERS), Object.keys(NUMBER_POSES));
});

// Ces lettres different de l'alphabet americain, longtemps decrit ici par erreur.
test("les descriptions sont celles de la LSF, pas de l'ASL", () => {
  assert.match(LETTERS.H.tip, /Index et auriculaire/);
  assert.match(LETTERS.X.tip, /Index et majeur/);
  assert.match(LETTERS.G.tip, /Index dressé/);
  assert.match(LETTERS.T.detail, /trois autres doigts restent tendus/);
  assert.match(LETTERS.M.tip, /côté/);
  assert.match(LETTERS.N.tip, /côté/);
  assert.match(NUMBERS[1].detail, /^Le pouce/);
});

test("chaque quiz a une seule bonne reponse", () => {
  for (const step of steps.filter((item) => item.type === "quiz")) {
    assert.equal(new Set(step.options).size, step.options.length, step.where);
    if (step.answer != null) assert.ok(step.options[step.answer], step.where);
    else assert.equal(step.options.filter((option) => option === (step.letter ?? step.number)).length, 1, step.where);
    if (step.kind === "mot") assert.equal(step.options[step.answer], step.word, step.where);
    assert.ok(step.explain, step.where);
  }
});

test("la camera ne demande jamais une lettre qu'elle ne sait pas lire", () => {
  for (const step of steps.filter((item) => item.type === "practice")) assert.ok(step.letters.length && step.letters.every((letter) => STATIC_LABELS.includes(letter) || MOTION_STEPS[letter]), step.where);
  for (const step of steps.filter((item) => item.type === "words")) assert.ok(step.words.every((word) => toLetters(word).join("") === word), step.where);
  for (const { letters } of LOOKALIKES) assert.ok(letters.every((letter) => LETTERS[letter]));
});

test("les adresses se decodent sans lever", () => {
  assert.equal(parseHash("").page, "accueil");
  assert.deepEqual(parseHash("#/camera/mot/LEA").params, ["mot", "LEA"]);
  assert.deepEqual(parseHash("#/alphabet/%E0%A4%A").params, ["%E0%A4%A"]);
});

test("une photo qui montre l'autre main est signalee, pour droitiers et gauchers", () => {
  const flipped = (hand) => Object.keys(LETTERS).filter((letter) => photoCaption(letter, hand).includes("autre main")).join("");
  assert.equal(flipped("droite"), "COQ");
  assert.equal(flipped("gauche"), "ABDEFGHIJKLMNPRSTUVWXYZ");
});
