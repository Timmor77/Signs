import { useState } from "react";
import { Speller } from "../components/Speller.jsx";
import { ALPHABET } from "../recognition/staticAlphabet.js";
import { dueLetters, isDone, letterLevel, toLetters } from "../progress.js";
import { href } from "../router.js";
import { updatePreferences, useStore } from "../store.js";

export function Home({ lessons }) {
  const { progress, preferences } = useStore();
  const [text, setText] = useState(preferences.name);
  const typed = toLetters(text);
  const letters = typed.length ? typed : toLetters("BONJOUR");
  const due = dueLetters(progress);
  const next = lessons.find((lesson) => !isDone(progress, lesson.slug));
  const position = lessons.indexOf(next) + 1;
  const started = next && (progress.lessons[next.slug]?.step ?? 0) > 0;
  const known = ALPHABET.filter((letter) => letterLevel(progress, letter) !== "nouvelle").length;

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-text">
          <h1 id="hero-title">Épelez votre prénom du bout des doigts</h1>
          <p>Regardez la main former chaque lettre, puis signez à votre tour&nbsp;: la caméra vous dit si c’est juste.</p>
          <form onSubmit={(event) => { event.preventDefault(); window.location.hash = href("camera", "mot", letters.join("")); }}>
            <label htmlFor="hero-word">Écrivez un prénom ou un mot</label>
            <input id="hero-word" value={text} maxLength={20} autoComplete="off" autoCapitalize="words" spellCheck={false} placeholder="Bonjour" onChange={(event) => { setText(event.target.value); updatePreferences({ name: event.target.value }); }} />
            <button className="button is-yellow">Le signer à la caméra</button>
          </form>
        </div>
        <Speller letters={letters} className="hero-hand" poster />
      </section>

      <section className="resume" aria-label="Votre progression">
        <a className="resume-lesson" href={next ? href("lecon", next.slug) : href("camera", "revision")}>
          <span>{next ? `Leçon ${position} sur ${lessons.length}` : "Parcours terminé"}</span>
          <strong>{next ? next.title : "Entretenez votre alphabet"}</strong>
          <span>{next ? next.subtitle : "Une série de mémoire, à votre rythme"}</span>
          <span className="button">{next ? (started ? "Reprendre la leçon" : position === 1 ? "Commencer" : "Commencer la leçon") : "Lancer une révision"}</span>
        </a>
        <a className="resume-letters" href={href("alphabet")}>
          <strong>{known ? `${known} lettre${known > 1 ? "s" : ""} sur 26` : "L’alphabet se colore à mesure que vous apprenez"}</strong>
          <span className="mini-alphabet" aria-hidden="true">{ALPHABET.map((letter) => <i key={letter} className={`is-${letterLevel(progress, letter)}`}>{letter}</i>)}</span>
          <span>{due.length ? `${due.length} à revoir aujourd’hui` : "Voir les 26 formes de main"}</span>
        </a>
      </section>

      <section className="promise">
        <h2>Votre image reste chez vous</h2>
        <p>La reconnaissance tourne dans votre navigateur. Aucune photo ni vidéo ne part sur internet, et vous pouvez tout faire sans compte.</p>
        <a href={href("apropos")}>Comment ça marche</a>
      </section>
    </>
  );
}
