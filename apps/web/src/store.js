// Etat partage de l'application, garde dans le navigateur.
//
// Un espace par compte, plus un espace « invite » : sur un ordinateur partage,
// la progression d'une personne n'atterrit jamais dans le compte d'une autre.
import { useSyncExternalStore } from "react";
import { FALLBACK_LESSONS } from "./content/catalog.js";
import { pickLanguage, withLanguage } from "./i18n.js";
import { EMPTY_PROGRESS, completeLesson, sanitizeProgress } from "./progress.js";
import { TEXTS } from "./texts.js";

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

const preferences = { ...DEFAULTS, ...read(PREFERENCES) };
// `language` est la langue affichee, `preferences.language` le choix fait avec le
// bouton : ouvrir un lien ?lang=en n'efface pas ce choix.
const language = pickLanguage({ search: globalThis.location?.search, saved: preferences.language, browser: globalThis.navigator?.language });

let state = { owner: null, progress: readGuest(), preferences, language };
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

export function setLanguage(next) {
  updatePreferences({ language: next });
  set({ language: next });
  window.history.replaceState(window.history.state, "", withLanguage(window.location.href, next));
}

// Les textes de l'interface dans la langue affichee, hors et dans un composant.
export const texts = () => TEXTS[state.language];
export const useTexts = () => TEXTS[useStore().language];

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
