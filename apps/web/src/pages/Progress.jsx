import { useRef } from "react";
import { ALPHABET, isDynamic } from "../recognition/staticAlphabet.js";
import { addDays, dayKey, dueLetters, letterLevel, practiceSeconds, streak } from "../progress.js";
import { href } from "../router.js";
import { resetProgress, updatePreferences, useStore, useTexts } from "../store.js";

// Les quatre dernieres semaines, une capsule par jour.
function Calendar({ days }) {
  const t = useTexts().progress;
  const today = dayKey();
  const cells = Array.from({ length: 28 }, (_, i) => addDays(today, i - 27));
  const active = cells.filter((day) => days[day] != null).length;
  return (
    <div className="calendar" role="img" aria-label={t.calendar(active)}>
      {cells.map((day) => <i key={day} className={days[day] == null ? "" : days[day] >= 300 ? "is-long" : "is-short"} />)}
    </div>
  );
}

export function ProgressPage({ account }) {
  const { progress, preferences } = useStore();
  const t = useTexts().progress;
  const confirm = useRef(null);
  const due = dueLetters(progress).filter((letter) => !isDynamic(letter));
  const known = ALPHABET.filter((letter) => letterLevel(progress, letter) === "sue").length;
  const learning = ALPHABET.filter((letter) => letterLevel(progress, letter) === "en-cours").length;
  const total = practiceSeconds(progress);
  const run = streak(progress);
  const fresh = known + learning === 0;
  return (
    <section className="page">
      <h1>{t.title}</h1>
      <div className="board">
        <section className="board-main">
          <h2>{fresh ? t.fresh : due.length ? t.due(due.length) : t.upToDate}</h2>
          <p>{fresh ? t.freshLead : due.length ? t.dueLead : t.upToDateLead}</p>
          {due.length > 0 && <p className="due" aria-label={due.join(", ")}>{due.map((letter) => <span key={letter}>{letter}</span>)}</p>}
          <a className="button is-yellow" href={due.length ? href("camera", "revision") : fresh ? href("lecon", "bienvenue-lsf") : href("camera")}>{due.length ? t.dueAction : fresh ? t.freshAction : t.upToDateAction}</a>
        </section>
        <section className="board-days">
          <h2>{run ? t.streak(run) : t.lastDays}</h2>
          <Calendar days={progress.days} />
          <p>{total ? t.total(total) : t.noTotal}</p>
        </section>
      </div>

      <h2 className="section-title">{t.letters}</h2>
      <p>{t.count(known, learning, 26 - known - learning)}</p>
      <ul className="letter-grid">{ALPHABET.map((letter) => <li key={letter}><a className={`is-${letterLevel(progress, letter)}`} href={href("alphabet", letter)}>{letter}</a></li>)}</ul>

      <h2 className="section-title">{t.settings}</h2>
      <div className="settings">
        <fieldset>
          <legend>{t.hand}</legend>
          <div className="choice">{["droite", "gauche"].map((hand) => <label key={hand}><input type="radio" name="hand" checked={preferences.hand === hand} onChange={() => updatePreferences({ hand })} /><span>{t.hands[hand]}</span></label>)}</div>
          <p>{t.handLead}</p>
        </fieldset>
        {account && (
          <div>
            <h3>{account.user ? account.user.first_name || account.user.email : t.account}</h3>
            <p>{account.user ? t.signedIn : t.signedOut}</p>
            {account.syncFailed && <p className="form-error" role="alert">{t.syncFailed}</p>}
            {account.user ? <button className="button is-outline" onClick={account.close}>{t.signOut}</button> : <button className="button is-outline" onClick={account.open}>{t.signUp}</button>}
          </div>
        )}
        {!account?.user && (
          <div>
            <h3>{t.data}</h3>
            <p>{t.dataLead}</p>
            <button className="button is-outline" onClick={() => confirm.current.showModal()} disabled={fresh && !Object.keys(progress.lessons).length}>{t.erase}</button>
          </div>
        )}
      </div>
      <dialog ref={confirm} className="dialog" aria-labelledby="reset-title">
        <div className="dialog-body">
          <h2 id="reset-title">{t.eraseTitle}</h2>
          <p>{t.eraseLead}</p>
          <div className="actions">
            <button className="button is-danger" onClick={() => { resetProgress(); confirm.current.close(); }}>{t.erase}</button>
            <button className="button is-outline" onClick={() => confirm.current.close()}>{t.keep}</button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
