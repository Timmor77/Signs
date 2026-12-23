import { Check } from "@phosphor-icons/react";
import { Hand } from "../hand/Hand.jsx";
import { isDone } from "../progress.js";
import { href } from "../router.js";
import { useStore, useTexts } from "../store.js";

const CHAPTERS = [
  { name: "basics", slugs: ["bienvenue-lsf", "premiers-gestes", "formes-base"], sign: "B" },
  { name: "letters", slugs: ["alphabet-lsf", "lettres-a-f", "lettres-g-l", "lettres-m-r", "lettres-s-z"], sign: "L" },
  { name: "use", slugs: ["nombres", "se-presenter", "vocabulaire", "revision"], sign: "Y" },
];

export function PathPage({ lessons }) {
  const { progress } = useStore();
  const t = useTexts().path;
  const next = lessons.find((lesson) => !isDone(progress, lesson.slug));
  const placed = new Set(CHAPTERS.flatMap((chapter) => chapter.slugs));
  const others = lessons.filter((lesson) => !placed.has(lesson.slug));
  const chapters = others.length ? [...CHAPTERS, { name: "others", slugs: others.map((lesson) => lesson.slug), sign: "V" }] : CHAPTERS;
  return (
    <section className="page">
      <h1>{t.title}</h1>
      <p className="lead">{t.lead}</p>
      {chapters.map((chapter) => (
        <section key={chapter.name} className="chapter">
          <div className="chapter-head"><Hand sign={chapter.sign} label="" /><h2>{t.chapters[chapter.name]}</h2></div>
          <ol>
            {chapter.slugs.map((slug) => lessons.find((lesson) => lesson.slug === slug)).filter(Boolean).map((lesson) => {
              const done = isDone(progress, lesson.slug);
              const started = (progress.lessons[lesson.slug]?.step ?? 0) > 0;
              return (
                <li key={lesson.slug}>
                  <a className={`lesson-row ${done ? "is-done" : ""} ${lesson === next ? "is-next" : ""}`} href={href("lecon", lesson.slug)}>
                    <span className="lesson-number">{done ? <><Check weight="bold" aria-hidden="true" /><span className="sr-only">{t.done}</span></> : lessons.indexOf(lesson) + 1}</span>
                    <span className="lesson-name"><strong>{lesson.title}</strong><span>{lesson.subtitle}</span></span>
                    <span className="lesson-time">{started && !done ? t.started : t.minutes(lesson.duration_minutes)}</span>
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
