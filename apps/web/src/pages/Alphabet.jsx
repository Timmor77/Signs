import { useEffect } from "react";
import { ArrowLeft, ArrowRight, ArrowsClockwise } from "@phosphor-icons/react";
import { LETTERS, LOOKALIKES, letterPhoto, photoCaption } from "../content/letters.js";
import { Hand } from "../hand/Hand.jsx";
import { ALPHABET, isDynamic } from "../recognition/staticAlphabet.js";
import { letterLevel } from "../progress.js";
import { href, navigate } from "../router.js";
import { useStore, useTexts } from "../store.js";

export function Alphabet() {
  const { progress, language } = useStore();
  const t = useTexts().alphabet;
  return (
    <section className="page is-wide">
      <h1>{t.title}</h1>
      <p className="lead">{t.lead}</p>
      <ul className="legend" aria-label={t.colours}>
        {Object.keys(t.levels).map((level) => <li key={level}><i className={`is-${level}`} aria-hidden="true" />{t.legend[level]}</li>)}
        <li><ArrowsClockwise weight="bold" aria-hidden="true" />{t.legend.moving}</li>
      </ul>
      <ul className="chart">
        {ALPHABET.map((letter) => {
          const level = letterLevel(progress, letter);
          return (
            <li key={letter}>
              <a className={`tile is-${level}`} href={href("alphabet", letter)} aria-label={`${letter}, ${t.levels[level]}. ${LETTERS[language][letter].tip}`}>
                <Hand sign={letter} moving={false} label="" />
                <strong aria-hidden="true">{letter}</strong>
                {isDynamic(letter) && <span aria-hidden="true"><ArrowsClockwise weight="bold" /></span>}
              </a>
            </li>
          );
        })}
      </ul>

      <h2 className="section-title">{t.pairs}</h2>
      <div className="pairs">
        {LOOKALIKES[language].map(({ letters, text }) => (
          <article key={letters.join("")} className="pair">
            <div className="pair-hands">{letters.map((letter) => <a key={letter} href={href("alphabet", letter)} aria-label={t.letter(letter)}><Hand sign={letter} moving={false} label="" /><strong aria-hidden="true">{letter}</strong></a>)}</div>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function LetterPage({ letter }) {
  const { preferences, language } = useStore();
  const t = useTexts().alphabet;
  const known = ALPHABET.includes(letter);
  const index = ALPHABET.indexOf(letter);
  const previous = ALPHABET[(index + 25) % 26];
  const next = ALPHABET[(index + 1) % 26];
  useEffect(() => {
    if (!known) { navigate(href("alphabet"), { replace: true }); return undefined; }
    const move = (event) => {
      // La main elle-meme utilise les fleches pour tourner.
      if (event.target.tagName === "CANVAS" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "ArrowLeft") navigate(href("alphabet", previous));
      else if (event.key === "ArrowRight") navigate(href("alphabet", next));
    };
    window.addEventListener("keydown", move);
    return () => window.removeEventListener("keydown", move);
  }, [known, previous, next]);
  if (!known) return null;
  const related = LOOKALIKES[language].filter(({ letters }) => letters.includes(letter));
  return (
    <section className="letter-page">
      <div className="letter-stage">
        <Hand sign={letter} turnable lift={0.03} />
        <span className="turn-hint">{t.turn}</span>
        <a className="icon-button step-back" href={href("alphabet", previous)} aria-label={t.previous(previous)}><ArrowLeft size={22} aria-hidden="true" /></a>
        <a className="icon-button step-next" href={href("alphabet", next)} aria-label={t.next(next)}><ArrowRight size={22} aria-hidden="true" /></a>
      </div>
      <div className="letter-info">
        <a className="back-link" href={href("alphabet")}>{t.all}</a>
        <h1 aria-label={t.letter(letter)}>{letter}</h1>
        <p className="letter-tip">{LETTERS[language][letter].tip}</p>
        <p>{LETTERS[language][letter].detail}</p>
        {isDynamic(letter)
          ? <p className="note">{t.moving}</p>
          : <a className="button" href={href("camera", letter)}>{t.sign(letter)}</a>}
        <figure className="letter-photo">
          <img src={letterPhoto(letter)} alt={t.photo(letter)} loading="lazy" />
          <figcaption>{photoCaption(letter, preferences.hand, language)}</figcaption>
        </figure>
        {related.map(({ letters, text }) => (
          <div key={letters.join("")} className="related">
            <div>{letters.filter((other) => other !== letter).map((other) => <a key={other} href={href("alphabet", other)} aria-label={t.letter(other)}><Hand sign={other} moving={false} label="" /><strong aria-hidden="true">{other}</strong></a>)}</div>
            <p>{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
