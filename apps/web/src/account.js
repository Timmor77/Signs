// Compte facultatif : relie la progression locale au serveur Django.
//
// Sans serveur (demo statique), l'application fonctionne a l'identique et
// n'affiche simplement aucune fonction de compte.
import { api } from "./api.js";
import { FALLBACK_LESSONS } from "./content/catalog.js";
import { EMPTY_PROGRESS, mergeProgress } from "./progress.js";
import { clearGuest, getState, guestProgress, switchOwner, updateProgress } from "./store.js";

const lessonId = (catalog, slug) => catalog.find((lesson) => lesson.slug === slug)?.id;

export async function loadCatalog() {
  try {
    const data = await api("/courses/");
    const lessons = data.courses.flatMap((course) => course.lessons);
    return lessons.length ? { lessons, online: true } : { lessons: FALLBACK_LESSONS, online: true };
  } catch {
    return { lessons: FALLBACK_LESSONS, online: false };
  }
}

export const currentUser = () => api("/auth/me/").catch(() => null);

function fromServer({ lessons, letters, days }) {
  return {
    ...EMPTY_PROGRESS,
    letters: letters ?? {},
    days: days ?? {},
    lessons: Object.fromEntries(lessons
      .filter((entry) => entry.status !== "not_started")
      .map((entry) => [entry.lesson.slug, { step: entry.current_step, done: entry.status === "completed", score: entry.score }])),
  };
}

// A la connexion, ce qui a ete fait sans compte rejoint le compte. L'espace
// invite n'est vide qu'une fois tout confirme par le serveur.
export async function connect(user, catalog) {
  const guest = guestProgress();
  switchOwner(user.id);
  const remote = fromServer(await api("/progress/"));
  updateProgress((local) => mergeProgress(mergeProgress(remote, local), guest));
  await push(getState().progress, remote, catalog);
  clearGuest();
}

// N'envoie que ce qui a change depuis la derniere synchronisation.
export async function push(progress, previous, catalog) {
  const changed = (key) => Object.fromEntries(Object.entries(progress[key]).filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(previous[key]?.[name])));
  const letters = changed("letters");
  const days = changed("days");
  const calls = [];
  if (Object.keys(letters).length || Object.keys(days).length) calls.push(api("/practice/", { method: "PUT", body: { letters, days } }));
  for (const [slug, entry] of Object.entries(changed("lessons"))) {
    const id = lessonId(catalog, slug);
    if (!id) continue;
    calls.push(api(`/progress/${id}/`, {
      method: "PATCH",
      body: entry.done ? { status: "completed", current_step: entry.step, score: Math.round(entry.score) } : { status: "in_progress", current_step: entry.step },
    }));
  }
  await Promise.all(calls);
}

export const signOut = () => api("/auth/logout/", { method: "POST" }).then(() => switchOwner(null));
