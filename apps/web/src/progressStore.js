// Progression locale, pour que le parcours reste jouable sans compte.
// On n'enregistre que des identifiants de lecons terminees : aucune donnee
// personnelle, rien qui sorte de l'appareil. Le serveur reste la source de
// verite des qu'un compte existe ; ce stockage sert de relais avant.

const KEY = "signs.progress.v1";

export function readLocalProgress() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "null");
    return Array.isArray(parsed?.completed) ? parsed.completed.filter(Number.isInteger) : [];
  } catch {
    // Stockage indisponible (navigation privee, quota) : on repart a vide
    // plutot que de casser la page.
    return [];
  }
}

export function markLocalCompleted(lessonId) {
  const done = readLocalProgress();
  if (!Number.isInteger(lessonId) || done.includes(lessonId)) return done;
  const next = [...done, lessonId];
  try {
    localStorage.setItem(KEY, JSON.stringify({ completed: next }));
  } catch { /* rien a faire : la progression reste en memoire pour la session */ }
  return next;
}

export function clearLocalProgress() {
  try {
    localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}
