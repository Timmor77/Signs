// Etat partage de l'application, garde dans le navigateur.
//
// Un espace par compte, plus un espace « invite » : sur un ordinateur partage,
// la progression d'une personne n'atterrit jamais dans le compte d'une autre.
import { useSyncExternalStore } from "react";
import { FALLBACK_LESSONS } from "./content/catalog.js";
import { EMPTY_PROGRESS, completeLesson, sanitizeProgress } from "./progress.js";

const GUEST = "signs.v2";
const LEGACY = "signs.progress.v1";
const PREFERENCES = "signs.preferences";
const DEFAULTS = { name: "", hand: "droite", help: true };

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
};
const write = (key, value) => {
  // Navigation privee ou quota : la session continue, en memoire.
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* rien a faire */ }
};

// L'ancienne version ne retenait que des numeros de lecons terminees.
function readGuest() {
  const saved = read(GUEST);
  if (saved) return sanitizeProgress(saved);
  const old = read(LEGACY)?.completed;
  if (!Array.isArray(old)) return EMPTY_PROGRESS;
  return FALLBACK_LESSONS.filter((lesson) => old.includes(lesson.id)).reduce((progress, lesson) => completeLesson(progress, lesson.slug), EMPTY_PROGRESS);
}

const keyOf = (owner) => (owner ? `${GUEST}.${owner}` : GUEST);

let state = { owner: null, progress: readGuest(), preferences: { ...DEFAULTS, ...read(PREFERENCES) } };
const listeners = new Set();

function set(next) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export const getState = () => state;

export function useStore() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getState);
}

export function updateProgress(change) {
  const progress = change(state.progress);
  write(keyOf(state.owner), progress);
  set({ progress });
}

export function updatePreferences(change) {
  const preferences = { ...state.preferences, ...change };
  write(PREFERENCES, preferences);
  set({ preferences });
}

export const guestProgress = readGuest;

export function switchOwner(owner) {
  set({ owner, progress: owner ? sanitizeProgress(read(keyOf(owner))) : readGuest() });
}

export function clearGuest() {
  try {
    localStorage.removeItem(GUEST);
    localStorage.removeItem(LEGACY);
  } catch { /* ignore */ }
}

export function resetProgress() {
  updateProgress(() => EMPTY_PROGRESS);
}
