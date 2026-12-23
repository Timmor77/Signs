import { useRef } from "react";
import { ALPHABET, isDynamic } from "../recognition/staticAlphabet.js";
import { addDays, dayKey, dueLetters, letterLevel, practiceSeconds, streak } from "../progress.js";
import { href } from "../router.js";
import { resetProgress, updatePreferences, useStore } from "../store.js";

const minutes = (seconds) => (seconds < 60 ? "moins d’une minute" : seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${Math.floor(seconds / 3600)} h ${String(Math.round((seconds % 3600) / 60)).padStart(2, "0")}`);

// Les quatre dernieres semaines, une capsule par jour.
function Calendar({ days }) {
  const today = dayKey();
  const cells = Array.from({ length: 28 }, (_, i) => addDays(today, i - 27));
  const active = cells.filter((day) => days[day] != null).length;
  return (
    <div className="calendar" role="img" aria-label={`${active} jours de pratique sur les 28 derniers`}>
      {cells.map((day) => <i key={day} className={days[day] == null ? "" : days[day] >= 300 ? "is-long" : "is-short"} />)}
    </div>
  );
}

export function ProgressPage({ account }) {
  const { progress, preferences } = useStore();
  const confirm = useRef(null);
  const due = dueLetters(progress).filter((letter) => !isDynamic(letter));
  const known = ALPHABET.filter((letter) => letterLevel(progress, letter) === "sue").length;
  const learning = ALPHABET.filter((letter) => letterLevel(progress, letter) === "en-cours").length;
  const total = practiceSeconds(progress);
  const run = streak(progress);
  const fresh = known + learning === 0;
  return (
    <section className="page">
      <h1>Progrès</h1>
      <div className="board">
        <section className="board-main">
          <h2>{fresh ? "Aucune lettre pour l’instant" : due.length ? `${due.length} lettre${due.length > 1 ? "s" : ""} à revoir aujourd’hui` : "Rien à revoir aujourd’hui"}</h2>
          <p>{fresh ? "Signez une première lettre devant la caméra, ou commencez une leçon. Chaque lettre apprise reviendra au bon moment." : due.length ? "Une lettre revient après 1, 3, 7, 14 puis 30 jours, tant que vous la retrouvez de mémoire." : "Vos lettres reviendront dans les prochains jours. Vous pouvez aussi vous entraîner librement."}</p>
          {due.length > 0 && <p className="due" aria-label={due.join(", ")}>{due.map((letter) => <span key={letter}>{letter}</span>)}</p>}
          <a className="button is-yellow" href={due.length ? href("camera", "revision") : fresh ? href("lecon", "bienvenue-lsf") : href("camera")}>{due.length ? "Réviser de mémoire" : fresh ? "Commencer la première leçon" : "S’entraîner librement"}</a>
        </section>
        <section className="board-days">
          <h2>{run ? `${run} jour${run > 1 ? "s" : ""} de suite` : "Vos 28 derniers jours"}</h2>
          <Calendar days={progress.days} />
          <p>{total ? `${minutes(total)} de pratique en tout` : "Votre première séance s’affichera ici."}</p>
        </section>
      </div>

      <h2 className="section-title">Vos lettres</h2>
      <p>{known} sue{known > 1 ? "s" : ""}, {learning} en cours, {26 - known - learning} à découvrir.</p>
      <ul className="letter-grid">{ALPHABET.map((letter) => <li key={letter}><a className={`is-${letterLevel(progress, letter)}`} href={href("alphabet", letter)}>{letter}</a></li>)}</ul>

      <h2 className="section-title">Réglages</h2>
      <div className="settings">
        <fieldset>
          <legend>Main qui épelle</legend>
          <div className="choice">{["droite", "gauche"].map((hand) => <label key={hand}><input type="radio" name="hand" checked={preferences.hand === hand} onChange={() => updatePreferences({ hand })} /><span>{hand === "droite" ? "Main droite" : "Main gauche"}</span></label>)}</div>
          <p>Tous les modèles s’inversent pour rester dans le bon sens.</p>
        </fieldset>
        {account && (
          <div>
            <h3>{account.user ? account.user.first_name || account.user.email : "Compte"}</h3>
            <p>{account.user ? "Votre progression est enregistrée sur votre compte." : "Facultatif. Un compte garde votre progression d’un appareil à l’autre."}</p>
            {account.syncFailed && <p className="form-error" role="alert">La synchronisation a échoué. Votre progression reste sur cet appareil et repartira à la prochaine séance.</p>}
            {account.user ? <button className="button is-outline" onClick={account.close}>Se déconnecter</button> : <button className="button is-outline" onClick={account.open}>Créer un compte</button>}
          </div>
        )}
        {!account?.user && (
          <div>
            <h3>Données</h3>
            <p>Votre progression est enregistrée dans ce navigateur, et nulle part ailleurs.</p>
            <button className="button is-outline" onClick={() => confirm.current.showModal()} disabled={fresh && !Object.keys(progress.lessons).length}>Effacer ma progression</button>
          </div>
        )}
      </div>
      <dialog ref={confirm} className="dialog" aria-labelledby="reset-title">
        <div className="dialog-body">
          <h2 id="reset-title">Effacer votre progression&nbsp;?</h2>
          <p>Vos leçons, vos lettres et vos séances seront supprimées de ce navigateur. C’est définitif.</p>
          <div className="actions">
            <button className="button is-danger" onClick={() => { resetProgress(); confirm.current.close(); }}>Effacer ma progression</button>
            <button className="button is-outline" onClick={() => confirm.current.close()}>Garder</button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
