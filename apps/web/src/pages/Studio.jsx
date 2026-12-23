import { useMemo, useState } from "react";
import { CameraSession } from "../components/CameraSession.jsx";
import { STATIC_ORDER } from "../content/letters.js";
import { dueLetters, letterLevel, toLetters } from "../progress.js";
import { isDynamic } from "../recognition/staticAlphabet.js";
import { href, navigate } from "../router.js";
import { getState, updatePreferences, useStore, useTexts } from "../store.js";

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
  const { studio: t, session } = useTexts();
  const [word, setWord] = useState(preferences.name);
  // Fige au montage : valider une lettre, ou changer de langue, ne doit pas
  // changer la serie en cours.
  const plan = useMemo(() => {
    const spelled = mode === "mot" ? toLetters(value) : [];
    if (spelled.length) return { kind: "mot", letters: spelled };
    if (mode === "revision") return { kind: "revision", letters: revisionLetters(getState().progress) };
    const letter = mode?.toUpperCase();
    const start = Math.max(0, STATIC_ORDER.indexOf(letter));
    return { kind: "libre", letters: [...STATIC_ORDER.slice(start), ...STATIC_ORDER.slice(0, start)] };
  }, [mode, value]);
  const spelled = plan.letters.join("");
  const headings = { mot: t.word(spelled), revision: t.review, libre: t.free };

  return (
    <section className="studio">
      <header className="studio-head">
        <h1>{headings[plan.kind]}</h1>
        <div className="studio-modes">
          <a className="chip" href={href("camera")} aria-current={plan.kind === "libre" ? "page" : undefined}>{t.freeTab}</a>
          <a className="chip" href={href("camera", "revision")} aria-current={plan.kind === "revision" ? "page" : undefined}>{t.reviewTab}</a>
          <form onSubmit={(event) => { event.preventDefault(); const letters = toLetters(word); if (letters.length) { updatePreferences({ name: word }); navigate(href("camera", "mot", letters.join(""))); } }}>
            <input value={word} onChange={(event) => setWord(event.target.value)} maxLength={20} placeholder={t.field} aria-label={t.fieldLabel} autoComplete="off" spellCheck={false} />
            <button className="chip" aria-current={plan.kind === "mot" ? "page" : undefined}>{t.spell}</button>
          </form>
        </div>
      </header>
      <CameraSession letters={plan.letters} endless={plan.kind === "libre"} memory={plan.kind === "revision"} title={plan.kind === "mot" ? session.spelled(spelled) : undefined} onDone={() => navigate(href())} doneLabel={t.home} />
    </section>
  );
}
