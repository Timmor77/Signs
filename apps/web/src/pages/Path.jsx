import { Check } from "@phosphor-icons/react";
import { Hand } from "../hand/Hand.jsx";
import { isDone } from "../progress.js";
import { href } from "../router.js";
import { useStore } from "../store.js";

const CHAPTERS = [
  { title: "Prendre ses marques", slugs: ["bienvenue-lsf", "premiers-gestes", "formes-base"], sign: "B" },
  { title: "Les 26 lettres", slugs: ["alphabet-lsf", "lettres-a-f", "lettres-g-l", "lettres-m-r", "lettres-s-z"], sign: "L" },
  { title: "S’en servir", slugs: ["nombres", "se-presenter", "vocabulaire", "revision"], sign: "Y" },
];

export function PathPage({ lessons }) {
  const { progress } = useStore();
  const next = lessons.find((lesson) => !isDone(progress, lesson.slug));
  const placed = new Set(CHAPTERS.flatMap((chapter) => chapter.slugs));
  const others = lessons.filter((lesson) => !placed.has(lesson.slug));
  const chapters = others.length ? [...CHAPTERS, { title: "Et aussi", slugs: others.map((lesson) => lesson.slug), sign: "V" }] : CHAPTERS;
  return (
    <section className="page">
      <h1>Leçons</h1>
      <p className="lead">Douze leçons courtes, dans l’ordre qui nous semble le plus simple. Rien n’est verrouillé&nbsp;: commencez où vous voulez.</p>
      {chapters.map((chapter) => (
        <section key={chapter.title} className="chapter">
          <div className="chapter-head"><Hand sign={chapter.sign} label="" /><h2>{chapter.title}</h2></div>
          <ol>
            {chapter.slugs.map((slug) => lessons.find((lesson) => lesson.slug === slug)).filter(Boolean).map((lesson) => {
              const done = isDone(progress, lesson.slug);
              const started = (progress.lessons[lesson.slug]?.step ?? 0) > 0;
              return (
                <li key={lesson.slug}>
                  <a className={`lesson-row ${done ? "is-done" : ""} ${lesson === next ? "is-next" : ""}`} href={href("lecon", lesson.slug)}>
                    <span className="lesson-number">{done ? <><Check weight="bold" aria-hidden="true" /><span className="sr-only">Terminée</span></> : lessons.indexOf(lesson) + 1}</span>
                    <span className="lesson-name"><strong>{lesson.title}</strong><span>{lesson.subtitle}</span></span>
                    <span className="lesson-time">{started && !done ? "En cours" : `${lesson.duration_minutes} min`}</span>
                  </a>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </section>
  );
}
