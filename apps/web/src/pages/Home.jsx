import { useState } from "react";
import { Speller } from "../components/Speller.jsx";
import { ALPHABET } from "../recognition/staticAlphabet.js";
import { dueLetters, isDone, letterLevel, toLetters } from "../progress.js";
import { href } from "../router.js";
import { updatePreferences, useStore, useTexts } from "../store.js";

export function Home({ lessons }) {
  const { progress, preferences } = useStore();
  const t = useTexts().home;
  const [text, setText] = useState(preferences.name);
  const typed = toLetters(text);
  const letters = typed.length ? typed : toLetters(t.example);
  const due = dueLetters(progress);
  const next = lessons.find((lesson) => !isDone(progress, lesson.slug));
  const position = lessons.indexOf(next) + 1;
  const started = next && (progress.lessons[next.slug]?.step ?? 0) > 0;
  const known = ALPHABET.filter((letter) => letterLevel(progress, letter) !== "nouvelle").length;

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-text">
          <h1 id="hero-title">{t.title}</h1>
          <p>{t.lead}</p>
          <form onSubmit={(event) => { event.preventDefault(); window.location.hash = href("camera", "mot", letters.join("")); }}>
            <label htmlFor="hero-word">{t.field}</label>
            <input id="hero-word" value={text} maxLength={20} autoComplete="off" autoCapitalize="words" spellCheck={false} placeholder={t.example} onChange={(event) => { setText(event.target.value); updatePreferences({ name: event.target.value }); }} />
            <button className="button is-yellow">{t.sign}</button>
          </form>
        </div>
        <Speller letters={letters} className="hero-hand" poster />
      </section>

      <section className="resume" aria-label={t.progress}>
        <a className="resume-lesson" href={next ? href("lecon", next.slug) : href("camera", "revision")}>
          <span>{next ? t.position(position, lessons.length) : t.done}</span>
          <strong>{next ? next.title : t.doneTitle}</strong>
          <span>{next ? next.subtitle : t.doneLead}</span>
          <span className="button">{next ? (started ? t.resume : position === 1 ? t.begin : t.beginLesson) : t.review}</span>
        </a>
        <a className="resume-letters" href={href("alphabet")}>
          <strong>{known ? t.known(known) : t.unknown}</strong>
          <span className="mini-alphabet" aria-hidden="true">{ALPHABET.map((letter) => <i key={letter} className={`is-${letterLevel(progress, letter)}`}>{letter}</i>)}</span>
          <span>{due.length ? t.due(due.length) : t.shapes}</span>
        </a>
      </section>

      <section className="promise">
        <h2>{t.privacyTitle}</h2>
        <p>{t.privacy}</p>
        <a href={href("apropos")}>{t.how}</a>
      </section>
    </>
  );
}
