import { useMemo, useState } from "react";
import { CameraSession } from "../components/CameraSession.jsx";
import { STATIC_ORDER } from "../content/letters.js";
import { dueLetters, letterLevel, toLetters } from "../progress.js";
import { isDynamic } from "../recognition/staticAlphabet.js";
import { href, navigate } from "../router.js";
import { getState, updatePreferences, useStore } from "../store.js";

// Serie de revision : d'abord ce qui est du, puis les lettres les moins sures.
function revisionLetters(progress) {
  const due = dueLetters(progress).filter((letter) => !isDynamic(letter));
  const seen = STATIC_ORDER.filter((letter) => letterLevel(progress, letter) === "en-cours" && !due.includes(letter));
  const picked = [...due, ...seen].slice(0, 10);
  return picked.length ? picked : ["L", "V", "Y", "B", "I"];
}

// #/camera, #/camera/F, #/camera/mot/LEA, #/camera/revision
export function Studio({ mode, value }) {
  const { preferences } = useStore();
  const [word, setWord] = useState(preferences.name);
  // Fige au montage : valider une lettre ne doit pas changer la serie en cours.
  const plan = useMemo(() => {
    const spelled = mode === "mot" ? toLetters(value) : [];
    if (spelled.length) return { kind: "mot", letters: spelled, heading: `Signez ${spelled.join("")}` };
    if (mode === "revision") return { kind: "revision", letters: revisionLetters(getState().progress), heading: "Révision de mémoire" };
    const letter = mode?.toUpperCase();
    const start = Math.max(0, STATIC_ORDER.indexOf(letter));
    return { kind: "libre", letters: [...STATIC_ORDER.slice(start), ...STATIC_ORDER.slice(0, start)], heading: "Entraînement libre" };
  }, [mode, value]);

  return (
    <section className="studio">
      <header className="studio-head">
        <h1>{plan.heading}</h1>
        <div className="studio-modes">
          <a className="chip" href={href("camera")} aria-current={plan.kind === "libre" ? "page" : undefined}>Libre</a>
          <a className="chip" href={href("camera", "revision")} aria-current={plan.kind === "revision" ? "page" : undefined}>Révision</a>
          <form onSubmit={(event) => { event.preventDefault(); const letters = toLetters(word); if (letters.length) { updatePreferences({ name: word }); navigate(href("camera", "mot", letters.join(""))); } }}>
            <input value={word} onChange={(event) => setWord(event.target.value)} maxLength={20} placeholder="Un mot à épeler" aria-label="Mot à épeler" autoComplete="off" spellCheck={false} />
            <button className="chip" aria-current={plan.kind === "mot" ? "page" : undefined}>Épeler</button>
          </form>
        </div>
      </header>
      <CameraSession letters={plan.letters} endless={plan.kind === "libre"} memory={plan.kind === "revision"} title={plan.kind === "mot" ? `${plan.letters.join("")}, épelé en entier` : undefined} onDone={() => navigate(href())} doneLabel="Retour à l’accueil" />
    </section>
  );
}
