// Progression de l'eleve : lecons, lettres et revisions espacees.
//
// Fonctions pures (testees dans tests/progress.test.mjs) ; la persistance est
// dans store.js. Rien ici ne quitte l'appareil sans compte.

// Boites de Leitner : une lettre reconnue de memoire monte d'une boite et
// revient plus tard ; une erreur la ramene au lendemain.
export const INTERVALS = [0, 1, 3, 7, 14, 30];
const LAST_BOX = INTERVALS.length - 1;
const KNOWN_BOX = 3;

export const EMPTY_PROGRESS = { lessons: {}, letters: {}, days: {} };

export function dayKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(key, count) {
  const [year, month, day] = key.split("-").map(Number);
  return dayKey(new Date(year, month - 1, day + count));
}

// `memory` : formee ou reconnue sans modele sous les yeux.
export function recordLetter(progress, letter, { success, memory = false, now = new Date() }) {
  const today = dayKey(now);
  const entry = progress.letters[letter] ?? { box: 0, due: today, ok: 0 };
  const due = entry.due <= today;
  let { box } = entry;
  if (!success) box = 1;
  // Repeter dix fois la meme lettre le meme jour ne la fait pas monter dix
  // fois : il faut l'avoir retrouvee apres l'intervalle prevu.
  else if (memory && (due || box < 2)) box = Math.min(LAST_BOX, box + 1);
  else box = Math.max(1, box);
  const moved = box !== entry.box || !success || due;
  return {
    ...progress,
    letters: {
      ...progress.letters,
      [letter]: {
        box,
        due: moved ? addDays(today, INTERVALS[box]) : entry.due,
        ok: entry.ok + (success ? 1 : 0),
        at: now.getTime(),
      },
    },
  };
}

export function letterLevel(progress, letter) {
  const box = progress.letters[letter]?.box ?? 0;
  if (box === 0) return "nouvelle";
  return box >= KNOWN_BOX ? "sue" : "en-cours";
}

export function dueLetters(progress, now = new Date()) {
  const today = dayKey(now);
  return Object.entries(progress.letters)
    .filter(([, entry]) => entry.box > 0 && entry.due <= today)
    .sort((a, b) => a[1].box - b[1].box || a[0].localeCompare(b[0]))
    .map(([letter]) => letter);
}

export function addPractice(progress, seconds, now = new Date()) {
  const today = dayKey(now);
  return { ...progress, days: { ...progress.days, [today]: (progress.days[today] ?? 0) + Math.max(0, Math.round(seconds)) } };
}

// Jours consecutifs avec au moins une seance, aujourd'hui ou hier compris.
export function streak(progress, now = new Date()) {
  let cursor = dayKey(now);
  if (!(cursor in progress.days)) cursor = addDays(cursor, -1);
  let count = 0;
  while (cursor in progress.days) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export const practiceSeconds = (progress) => Object.values(progress.days).reduce((sum, value) => sum + value, 0);

export function setLessonStep(progress, slug, step) {
  const entry = progress.lessons[slug] ?? { step: 0, done: false };
  return { ...progress, lessons: { ...progress.lessons, [slug]: { ...entry, step } } };
}

export function completeLesson(progress, slug, score = 100) {
  const best = Math.max(progress.lessons[slug]?.score ?? 0, score);
  return { ...progress, lessons: { ...progress.lessons, [slug]: { step: 0, done: true, score: best } } };
}

export const isDone = (progress, slug) => Boolean(progress.lessons[slug]?.done);

// Reunit deux historiques : le passage le plus recent fait foi par lettre.
export function mergeProgress(a, b) {
  const merge = (left, right, pick) => {
    const result = { ...left };
    for (const [key, value] of Object.entries(right)) result[key] = key in result ? pick(result[key], value) : value;
    return result;
  };
  return {
    letters: merge(a.letters, b.letters, (x, y) => ((y.at ?? 0) > (x.at ?? 0) ? y : x)),
    lessons: merge(a.lessons, b.lessons, (x, y) => ({
      step: Math.max(x.step ?? 0, y.step ?? 0),
      done: Boolean(x.done || y.done),
      score: Math.max(x.score ?? 0, y.score ?? 0),
    })),
    days: merge(a.days, b.days, Math.max),
  };
}

// Tolere un stockage abime ou d'une autre version, sans jamais lever.
export function sanitizeProgress(value) {
  const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!isObject(value)) return EMPTY_PROGRESS;
  const letters = {};
  for (const [letter, entry] of Object.entries(isObject(value.letters) ? value.letters : {})) {
    if (!/^[A-Z]$/.test(letter) || !isObject(entry) || !Number.isInteger(entry.box)) continue;
    letters[letter] = {
      box: Math.min(LAST_BOX, Math.max(0, entry.box)),
      due: /^\d{4}-\d{2}-\d{2}$/.test(entry.due) ? entry.due : dayKey(),
      ok: Number.isInteger(entry.ok) ? entry.ok : 0,
      at: Number.isFinite(entry.at) ? entry.at : 0,
    };
  }
  const days = {};
  for (const [day, seconds] of Object.entries(isObject(value.days) ? value.days : {})) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(seconds)) days[day] = seconds;
  }
  const lessons = {};
  for (const [slug, entry] of Object.entries(isObject(value.lessons) ? value.lessons : {})) {
    if (isObject(entry)) lessons[slug] = { step: Number.isInteger(entry.step) ? entry.step : 0, done: Boolean(entry.done), score: Number(entry.score) || 0 };
  }
  return { letters, days, lessons };
}

// « Zoé-Lou » devient ZOELOU : l'alphabet manuel n'a pas d'accents.
export function toLetters(text, max = 14) {
  return (text || "")
    .replace(/œ/gi, "oe").replace(/æ/gi, "ae")
    .normalize("NFD").replace(/[^a-zA-Z]/g, "")
    .toUpperCase().slice(0, max).split("");
}
