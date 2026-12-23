import { useEffect, useRef, useState } from "react";
import { Hand } from "../hand/Hand.jsx";
import { isDynamic } from "../recognition/staticAlphabet.js";
import { useTexts } from "../store.js";

// La main epelle un mot. Avec `prefers-reduced-motion`, elle attend qu'on
// choisisse une lettre au lieu de defiler seule.
export function useSpelling(letters, { pace = 1050, playing = true } = {}) {
  const word = letters.join("");
  const [index, setIndex] = useState(0);
  useEffect(() => { setIndex(0); }, [word]);
  const current = Math.min(index, Math.max(0, letters.length - 1));
  useEffect(() => {
    if (!playing || letters.length < 2) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const last = current === letters.length - 1;
    const wait = (isDynamic(letters[current]) ? 1900 : pace) + (last ? 900 : 0);
    const timer = window.setTimeout(() => setIndex(last ? 0 : current + 1), wait);
    return () => window.clearTimeout(timer);
  }, [current, word, playing, pace]); // eslint-disable-line react-hooks/exhaustive-deps
  return [current, setIndex];
}

// `poster` : la lettre signee s'affiche en geant derriere la main.
export function Speller({ letters, className = "", secret = false, poster = false }) {
  const t = useTexts().speller;
  const [playing, setPlaying] = useState(true);
  const [index, setIndex] = useSpelling(letters, { playing });
  const resume = useRef(0);
  useEffect(() => () => window.clearTimeout(resume.current), []);
  const choose = (position) => {
    setIndex(position);
    setPlaying(false);
    window.clearTimeout(resume.current);
    resume.current = window.setTimeout(() => setPlaying(true), 3500);
  };
  return (
    <div className={`speller ${poster ? "is-poster" : ""} ${className}`}>
      {poster && <span key={`${index}${letters[index]}`} className={`speller-letter ${letters[index] === "Q" ? "is-q" : ""}`} aria-hidden="true">{letters[index]}</span>}
      <Hand sign={letters[index]} lift={poster ? 0.07 : 0.05} aside={poster ? 0.15 : 0} label={secret ? t.hidden(index + 1) : undefined} />
      <div className="speller-word">
        {letters.map((letter, i) => (
          <button key={i} className={i === index ? "is-now" : ""} onClick={() => choose(i)} aria-label={secret ? t.replay(i + 1) : t.show(letter)} aria-pressed={i === index}>
            {secret ? <span className="dot" /> : letter}
          </button>
        ))}
      </div>
    </div>
  );
}
