import { useEffect } from "react";
import { ArrowLeft, ArrowRight, ArrowsClockwise } from "@phosphor-icons/react";
import { LETTERS, LOOKALIKES, letterPhoto, photoCaption } from "../content/letters.js";
import { Hand } from "../hand/Hand.jsx";
import { ALPHABET, isDynamic } from "../recognition/staticAlphabet.js";
import { letterLevel } from "../progress.js";
import { href, navigate } from "../router.js";
import { useStore } from "../store.js";

const LEVELS = { nouvelle: "à découvrir", "en-cours": "en cours", sue: "sue" };

export function Alphabet() {
  const { progress } = useStore();
  return (
    <section className="page is-wide">
      <h1>Alphabet</h1>
      <p className="lead">Les mains sont montrées comme dans un miroir. Ouvrez une lettre pour la faire tourner.</p>
      <ul className="legend" aria-label="Couleurs">
        {Object.entries(LEVELS).map(([level, label]) => <li key={level}><i className={`is-${level}`} aria-hidden="true" />Lettre {label}</li>)}
        <li><ArrowsClockwise weight="bold" aria-hidden="true" />Lettre en mouvement</li>
      </ul>
      <ul className="chart">
        {ALPHABET.map((letter) => {
          const level = letterLevel(progress, letter);
          return (
            <li key={letter}>
              <a className={`tile is-${level}`} href={href("alphabet", letter)} aria-label={`${letter}, ${LEVELS[level]}. ${LETTERS[letter].tip}`}>
                <Hand sign={letter} moving={false} label="" />
                <strong aria-hidden="true">{letter}</strong>
                {isDynamic(letter) && <span aria-hidden="true"><ArrowsClockwise weight="bold" /></span>}
              </a>
            </li>
          );
        })}
      </ul>

      <h2 className="section-title">À ne pas confondre</h2>
      <div className="pairs">
        {LOOKALIKES.map(({ letters, text }) => (
          <article key={letters.join("")} className="pair">
            <div className="pair-hands">{letters.map((letter) => <a key={letter} href={href("alphabet", letter)} aria-label={`Lettre ${letter}`}><Hand sign={letter} moving={false} label="" /><strong aria-hidden="true">{letter}</strong></a>)}</div>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function LetterPage({ letter }) {
  const { preferences } = useStore();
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
  const related = LOOKALIKES.filter(({ letters }) => letters.includes(letter));
  return (
    <section className="letter-page">
      <div className="letter-stage">
        <Hand sign={letter} turnable lift={0.03} />
        <span className="turn-hint">Faites glisser pour tourner la main</span>
        <a className="icon-button step-back" href={href("alphabet", previous)} aria-label={`Lettre précédente, ${previous}`}><ArrowLeft size={22} aria-hidden="true" /></a>
        <a className="icon-button step-next" href={href("alphabet", next)} aria-label={`Lettre suivante, ${next}`}><ArrowRight size={22} aria-hidden="true" /></a>
      </div>
      <div className="letter-info">
        <a className="back-link" href={href("alphabet")}>Tout l’alphabet</a>
        <h1 aria-label={`Lettre ${letter}`}>{letter}</h1>
        <p className="letter-tip">{LETTERS[letter].tip}</p>
        <p>{LETTERS[letter].detail}</p>
        {isDynamic(letter)
          ? <p className="note">C’est une lettre en mouvement. La caméra ne sait pas encore la vérifier.</p>
          : <a className="button" href={href("camera", letter)}>Signer le {letter} à la caméra</a>}
        <figure className="letter-photo">
          <img src={letterPhoto(letter)} alt={`Photo de la lettre ${letter} en LSF`} loading="lazy" />
          <figcaption>{photoCaption(letter, preferences.hand)}</figcaption>
        </figure>
        {related.map(({ letters, text }) => (
          <div key={letters.join("")} className="related">
            <div>{letters.filter((other) => other !== letter).map((other) => <a key={other} href={href("alphabet", other)} aria-label={`Lettre ${other}`}><Hand sign={other} moving={false} label="" /><strong aria-hidden="true">{other}</strong></a>)}</div>
            <p>{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
