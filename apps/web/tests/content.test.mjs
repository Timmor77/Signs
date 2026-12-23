import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { ENGLISH_TITLES, FALLBACK_LESSONS } from "../src/content/catalog.js";
import { LESSON_CONTENT } from "../src/content/curriculum.js";
import { LETTERS, LOOKALIKES, NUMBERS, STATIC_ORDER, photoCaption, similarLetters } from "../src/content/letters.js";
import { LETTER_POSES, NUMBER_POSES } from "../src/hand/poses.js";
import { toLetters } from "../src/progress.js";
import { MOTION_STEPS } from "../src/recognition/motion.js";
import { STATIC_LABELS, isDynamic } from "../src/recognition/staticAlphabet.js";
import { parseHash } from "../src/router.js";

const steps = Object.entries(LESSON_CONTENT).flatMap(([language, lessons]) => Object.entries(lessons).flatMap(([slug, list]) => list.map((step, i) => ({ ...step, where: `${slug} (${language}), étape ${i + 1}` }))));
const letters = Object.keys(LETTERS.fr);

test("chaque lecon du catalogue a un contenu, et inversement", () => {
  const slugs = FALLBACK_LESSONS.map((lesson) => lesson.slug).sort();
  for (const lessons of [LESSON_CONTENT.fr, LESSON_CONTENT.en, ENGLISH_TITLES]) assert.deepEqual(Object.keys(lessons).sort(), slugs);
});

test("chaque lettre a une description, une pose et une photo", () => {
  for (const letter of letters) {
    for (const texts of [LETTERS.fr[letter], LETTERS.en[letter]]) assert.ok(texts.tip && texts.detail, letter);
    assert.ok(LETTER_POSES[letter], letter);
    assert.ok(existsSync(new URL(`../public/alphabet/${letter.toLowerCase()}.jpg`, import.meta.url)), letter);
    assert.equal(Boolean(LETTERS.fr[letter].dynamic), isDynamic(letter));
    assert.ok(!similarLetters(letter).includes(letter) && similarLetters(letter).length === 3, letter);
  }
  assert.deepEqual(STATIC_ORDER, STATIC_LABELS);
  assert.deepEqual(Object.keys(NUMBERS.fr), Object.keys(NUMBER_POSES));
});

// Ces lettres different de l'alphabet americain, longtemps decrit ici par erreur.
test("les descriptions sont celles de la LSF, pas de l'ASL", () => {
  const { fr, en } = LETTERS;
  assert.match(fr.H.tip, /Index et auriculaire/);
  assert.match(en.H.tip, /Index and little fingers/);
  assert.match(fr.X.tip, /Index et majeur/);
  assert.match(en.X.tip, /Index and middle fingers/);
  assert.match(fr.G.tip, /Index dressé/);
  assert.match(en.G.tip, /Index finger up/);
  assert.match(fr.T.detail, /trois autres doigts restent tendus/);
  assert.match(en.T.detail, /other three fingers stay straight/);
  for (const letter of ["M", "N"]) {
    assert.match(fr[letter].tip, /côté/);
    assert.match(en[letter].tip, /sideways/);
  }
  assert.match(NUMBERS.fr[1].detail, /^Le pouce/);
  assert.match(NUMBERS.en[1].detail, /^Only the thumb/);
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
  for (const step of steps.filter((item) => item.type === "practice")) assert.ok(step.letters.length && step.letters.every((letter) => STATIC_LABELS.includes(letter) || MOTION_STEPS.fr[letter]), step.where);
  for (const step of steps.filter((item) => item.type === "words")) assert.ok(step.words.every(({ word }) => toLetters(word).join("") === word), step.where);
  for (const pair of LOOKALIKES.fr) assert.ok(pair.letters.every((letter) => letters.includes(letter)));
});

test("les adresses se decodent sans lever", () => {
  assert.equal(parseHash("").page, "accueil");
  assert.deepEqual(parseHash("#/camera/mot/LEA").params, ["mot", "LEA"]);
  assert.deepEqual(parseHash("#/alphabet/%E0%A4%A").params, ["%E0%A4%A"]);
});

test("une photo qui montre l'autre main est signalee, pour droitiers et gauchers", () => {
  const flipped = (hand) => letters.filter((letter) => photoCaption(letter, hand, "fr").includes("autre main")).join("");
  assert.equal(flipped("droite"), "COQ");
  assert.equal(flipped("gauche"), "ABDEFGHIJKLMNPRSTUVWXYZ");
});
