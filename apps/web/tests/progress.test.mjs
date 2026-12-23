import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_PROGRESS, addDays, addPractice, completeLesson, dayKey, dueLetters, isDone, letterLevel, mergeProgress, recordLetter, sanitizeProgress, setLessonStep, streak, toLetters } from "../src/progress.js";

const on = (day, hour = 12) => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d, hour); };
const memory = (progress, letter, day) => recordLetter(progress, letter, { success: true, memory: true, now: on(day) });

test("les jours suivent le calendrier local, heure d'ete comprise", () => {
  assert.equal(dayKey(on("2026-03-29", 0)), "2026-03-29");
  assert.equal(addDays("2026-03-28", 2), "2026-03-30");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("une lettre retrouvee de memoire revient de plus en plus tard", () => {
  let progress = EMPTY_PROGRESS;
  let day = "2026-01-01";
  const gaps = [];
  for (let i = 0; i < 6; i += 1) {
    progress = memory(progress, "A", day);
    const { due } = progress.letters.A;
    gaps.push(Math.round((on(due) - on(day)) / 864e5));
    day = due;
  }
  assert.deepEqual(gaps, [1, 3, 7, 14, 30, 30]);
  assert.equal(letterLevel(progress, "A"), "sue");
});

test("s'acharner le meme jour ne fait pas monter plus vite", () => {
  let progress = EMPTY_PROGRESS;
  for (let i = 0; i < 10; i += 1) progress = memory(progress, "A", "2026-01-01");
  assert.equal(progress.letters.A.box, 2);
  assert.equal(progress.letters.A.ok, 10);
});

test("copier le modele ne compte pas comme une lettre sue", () => {
  let progress = EMPTY_PROGRESS;
  for (const day of ["2026-01-01", "2026-01-02", "2026-01-05"]) progress = recordLetter(progress, "A", { success: true, now: on(day) });
  assert.equal(progress.letters.A.box, 1);
  assert.equal(letterLevel(progress, "A"), "en-cours");
});

test("une erreur ramene la lettre au lendemain", () => {
  let progress = memory(memory(EMPTY_PROGRESS, "A", "2026-01-01"), "A", "2026-01-02");
  progress = recordLetter(progress, "A", { success: false, now: on("2026-01-10") });
  assert.deepEqual([progress.letters.A.box, progress.letters.A.due], [1, "2026-01-11"]);
  assert.deepEqual(dueLetters(progress, on("2026-01-10")), []);
  assert.deepEqual(dueLetters(progress, on("2026-01-11")), ["A"]);
});

test("la serie de jours tolere de ne pas avoir encore pratique aujourd'hui", () => {
  let progress = EMPTY_PROGRESS;
  for (const day of ["2026-01-01", "2026-01-03", "2026-01-04"]) progress = addPractice(progress, 30, on(day));
  assert.equal(streak(progress, on("2026-01-04")), 2);
  assert.equal(streak(progress, on("2026-01-05")), 2);
  assert.equal(streak(progress, on("2026-01-06")), 0);
});

test("refaire une lecon garde le meilleur score", () => {
  let progress = completeLesson(setLessonStep(EMPTY_PROGRESS, "x", 3), "x", 80);
  progress = completeLesson(progress, "x", 40);
  assert.deepEqual(progress.lessons.x, { step: 0, done: true, score: 80 });
  assert.ok(isDone(setLessonStep(progress, "x", 1), "x"));
});

test("fusionner deux appareils garde le plus recent et ne perd rien", () => {
  const a = memory(completeLesson(EMPTY_PROGRESS, "un"), "A", "2026-01-01");
  const b = addPractice(memory(memory(EMPTY_PROGRESS, "A", "2026-01-02"), "B", "2026-01-02"), 60, on("2026-01-02"));
  const merged = mergeProgress(a, b);
  assert.equal(merged.letters.A.due, "2026-01-03");
  assert.ok(merged.letters.B && merged.lessons.un.done && merged.days["2026-01-02"] === 60);
  assert.deepEqual(mergeProgress(merged, merged), merged);
});

test("un stockage abime ne casse rien", () => {
  for (const value of [null, 3, [], "x", { letters: [], days: 4 }]) assert.deepEqual(sanitizeProgress(value), EMPTY_PROGRESS);
  const cleaned = sanitizeProgress({ letters: { A: { box: 99 }, a: { box: 1 }, B: "x" }, days: { hier: 3, "2026-01-01": 5 }, lessons: { un: null, deux: { step: "2" } } });
  assert.deepEqual([Object.keys(cleaned.letters), cleaned.letters.A.box, cleaned.days], [["A"], 5, { "2026-01-01": 5 }]);
  assert.deepEqual(cleaned.lessons, { deux: { step: 0, done: false, score: 0 } });
});

test("un prenom devient une suite de lettres", () => {
  assert.equal(toLetters("Zoé-Lou").join(""), "ZOELOU");
  assert.equal(toLetters("  Cœur Çà ").join(""), "COEURCA");
  assert.equal(toLetters("123 !").length, 0);
  assert.equal(toLetters("a".repeat(50)).length, 14);
});
