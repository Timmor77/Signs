import { useCallback, useEffect, useRef, useState } from "react";
import { CameraSlash, Check, Eye, EyeSlash, SkipForward, VideoCamera } from "@phosphor-icons/react";
import { LETTERS } from "../content/letters.js";
import { Applause, Hand } from "../hand/Hand.jsx";
import { addPractice, recordLetter } from "../progress.js";
import { MOTION_STEPS } from "../recognition/motion.js";
import { isDynamic } from "../recognition/staticAlphabet.js";
import { useRecognition } from "../recognition/useRecognition.js";
import { updatePreferences, updateProgress, useStore } from "../store.js";

// Le temps de voir que c'est gagne avant de passer a la lettre suivante.
const CELEBRATION_MS = 1000;

const CAMERA_ERRORS = {
  NotAllowedError: ["La caméra est bloquée", "Autorisez-la dans la barre d’adresse du navigateur, puis réessayez."],
  NotFoundError: ["Aucune caméra trouvée", "Branchez une webcam, ou ouvrez cette page sur un téléphone."],
  NotReadableError: ["La caméra est déjà utilisée", "Fermez l’application qui s’en sert (visio, autre onglet), puis réessayez."],
  insecure: ["Connexion non sécurisée", "Le navigateur n’ouvre la caméra qu’en HTTPS ou sur localhost."],
};

function useCamera(videoRef) {
  const [status, setStatus] = useState("idle");
  const stream = useRef(null);
  const alive = useRef(true);

  const close = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }, []);

  const open = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus("insecure"); return false; }
    setStatus("loading");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      });
      if (!alive.current) { media.getTracks().forEach((track) => track.stop()); return false; }
      stream.current = media;
      // Camera debranchee ou reprise par une autre application.
      media.getVideoTracks()[0]?.addEventListener("ended", () => { if (alive.current) setStatus("NotReadableError"); });
      videoRef.current.srcObject = media;
      await videoRef.current.play();
      setStatus("live");
      return true;
    } catch (error) {
      close();
      if (alive.current) setStatus(CAMERA_ERRORS[error.name] ? error.name : "NotReadableError");
      return false;
    }
  }, [close, videoRef]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; close(); };
  }, [close]);

  return { status, open, close };
}

// Les quatre doigts longs, a hauteur reelle : plein quand la position convient.
function FingerCheck({ fingers }) {
  const missing = fingers.filter((finger) => !finger.ok).map((finger) => finger.name);
  return (
    <div className="finger-check" role="img" aria-label={missing.length ? `À corriger : ${missing.join(", ")}` : "Les quatre doigts sont bien placés"}>
      {fingers.map((finger) => <span key={finger.name} className={finger.ok ? "is-ok" : ""} title={finger.name} />)}
    </div>
  );
}

// Les etapes d'une lettre en mouvement : faites, en cours, a venir.
function StepCheck({ letter, step, done }) {
  const steps = MOTION_STEPS[letter];
  return (
    <div className="step-check" role="img" aria-label={done ? "Geste terminé" : `Étape ${step + 1} sur ${steps.length}`}>
      {steps.map(([title], i) => <span key={title} className={done || i < step ? "is-ok" : i === step ? "is-now" : ""} />)}
    </div>
  );
}

// Pendant que les doigts bougent, la lettre lue change sans cesse. Une consigne
// n'apparait que si elle tient un instant ; une reussite s'affiche aussitot.
function useSteady(value, delay = 350) {
  const [steady, setSteady] = useState(value);
  const key = `${value.title}|${value.detail}`;
  useEffect(() => {
    if (value.tone === "ok") { setSteady(value); return undefined; }
    const timer = window.setTimeout(() => setSteady(value), delay);
    return () => window.clearTimeout(timer);
  }, [key, value.tone, delay]); // eslint-disable-line react-hooks/exhaustive-deps
  return value.tone === "ok" ? value : steady.tone === "ok" ? value : steady;
}

function message({ result, target, motion, celebrating, hidden }) {
  if (celebrating) return { tone: "ok", title: `${target}, c’est validé`, detail: "" };
  if (!result.hand) {
    return result.lost
      ? { tone: "warn", title: "Main perdue de vue", detail: "Ouvrez la main à plat une seconde, elle sera reprise." }
      : { tone: "", title: "Montrez votre main", detail: "Entière dans l’image, poignet compris." };
  }
  if (motion) {
    const [title, detail] = MOTION_STEPS[target][motion.step];
    return { tone: "", title, detail: motion.tip ?? detail };
  }
  if (result.matching) return { tone: "ok", title: "C’est la bonne lettre", detail: "Tenez la pose." };
  if (result.letter === target) return { tone: "", title: "Presque", detail: result.coach?.tip ?? "Marquez davantage la forme." };
  const detail = result.coach?.tip ?? (hidden ? "Affichez le modèle si vous bloquez." : "Comparez avec le modèle, doigt par doigt.");
  return { tone: "", title: `Je lis un ${result.letter}`, detail };
}

function Summary({ results, title, onRestart, onDone, doneLabel }) {
  const learned = results.filter((entry) => !entry.skipped);
  return (
    <section className="session-summary" aria-labelledby="summary-title">
      <Applause />
      <h2 id="summary-title" tabIndex={-1} ref={(node) => node?.focus({ preventScroll: true })}>{title ?? (learned.length > 1 ? `${learned.length} lettres validées` : learned.length ? "Lettre validée" : "Série terminée")}</h2>
      <ul className="summary-letters">
        {results.map((entry, i) => (
          <li key={i} className={entry.skipped ? "is-skipped" : ""}>
            <strong>{entry.letter}</strong>
            <span>{entry.skipped ? "passée" : `${entry.seconds.toFixed(1).replace(".", ",")} s`}</span>
          </li>
        ))}
      </ul>
      {learned.length < results.length && <p>Les lettres passées reviendront dans vos révisions.</p>}
      <div className="actions">
        <button className="button is-yellow" onClick={onRestart}>Recommencer</button>
        {onDone && <button className="button is-ghost-light" onClick={onDone}>{doneLabel ?? "Terminer"}</button>}
      </div>
    </section>
  );
}

// Une serie de lettres a signer.
// - `letters` : la serie ; `memory` : modele cache au depart ;
// - `endless` : pas de fin, on choisit la lettre qu'on veut ;
// - `onDone`  : bouton de sortie du bilan.
export function CameraSession({ letters, memory = false, endless = false, title, onDone, doneLabel }) {
  const { preferences } = useStore();
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState([]);
  const [celebrating, setCelebrating] = useState(false);
  const [peek, setPeek] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const trackRef = useRef(null);
  const since = useRef(performance.now());
  const busy = useRef(false);

  const finished = !endless && index >= letters.length;
  const target = finished ? null : letters[index % letters.length];
  const dynamic = target ? isDynamic(target) : false;
  const hideModel = memory || !preferences.help;
  const showModel = !hideModel || peek;

  const camera = useCamera(videoRef);

  const advance = useCallback((entry) => {
    setResults((list) => [...list, entry]);
    setCelebrating(false);
    setPeek(false);
    busy.current = false;
    since.current = performance.now();
    setIndex((value) => value + 1);
  }, []);

  const held = useCallback((letter) => {
    if (busy.current) return;
    busy.current = true;
    const seconds = Math.min(120, (performance.now() - since.current) / 1000);
    updateProgress((progress) => addPractice(recordLetter(progress, letter, { success: true, memory: hideModel && !peek }), seconds));
    setCelebrating(true);
    window.setTimeout(() => advance({ letter, seconds }), CELEBRATION_MS);
  }, [advance, hideModel, peek]);

  const recognition = useRecognition(target, { onHeld: held, turn: index });
  const { result, modelStatus } = recognition;

  // Sur telephone la serie defile : la lettre en cours reste visible.
  useEffect(() => {
    const track = trackRef.current;
    const now = track?.querySelector(".is-now");
    if (now) track.scrollTo({ left: now.offsetLeft - track.offsetLeft - (track.clientWidth - now.clientWidth) / 2, behavior: "smooth" });
  }, [index]);

  const begin = async () => {
    if (await camera.open()) {
      since.current = performance.now();
      recognition.start(videoRef.current, canvasRef.current);
    }
  };
  // La serie finie, la camera s'eteint : le voyant doit s'eteindre aussi.
  useEffect(() => {
    if (!finished) return;
    recognition.stop();
    camera.close();
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = () => {
    if (busy.current) return;
    updateProgress((progress) => recordLetter(progress, target, { success: false }));
    advance({ letter: target, seconds: 0, skipped: true });
  };

  const jump = (position) => {
    if (busy.current) return;
    setIndex(position);
    setPeek(false);
    since.current = performance.now();
  };

  const syncRatio = () => {
    const video = videoRef.current;
    if (video?.videoWidth) stageRef.current?.style.setProperty("--ratio", `${video.videoWidth} / ${video.videoHeight}`);
  };

  const restart = () => {
    setIndex(0);
    setResults([]);
    window.setTimeout(begin, 0);
  };

  // Au changement de lettre, le dernier resultat parle encore de la precedente.
  const motion = !dynamic ? null : result.motion?.letter === target ? { ...result.motion, tip: result.motion.tip ?? result.coach?.tip } : { step: 0 };
  // Un geste va vite : ses etapes s'affichent presque aussitot.
  const coach = useSteady(message({ result, target, motion, celebrating, hidden: !showModel }), dynamic ? 90 : 350);

  if (finished) return <Summary results={results} title={title} onRestart={restart} onDone={onDone} doneLabel={doneLabel} />;

  const live = camera.status === "live";
  const problem = CAMERA_ERRORS[camera.status];
  const position = index % letters.length;

  return (
    <div className="session">
      <ol ref={trackRef} className="session-track" aria-label="Lettres de la série">
        {letters.map((letter, i) => {
          const state = i === position ? "is-now" : !endless && i < position ? (results[i]?.skipped ? "is-skipped" : "is-done") : "";
          return (
            <li key={i}>
              <button className={state} aria-current={i === position ? "step" : undefined} disabled={!endless && i !== position} onClick={() => jump(i)}>
                {state === "is-done" ? <><Check weight="bold" aria-hidden="true" /><span className="sr-only">{letter} validée</span></> : letter}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="session-grid">
        <div className="stage-frame">
          <div ref={stageRef} className={`stage ${live ? "is-live" : ""} ${celebrating ? "is-won" : ""}`}>
            <video ref={videoRef} playsInline muted onLoadedMetadata={syncRatio} onResize={syncRatio} aria-label="Image de votre caméra, en miroir" />
            <canvas ref={canvasRef} aria-hidden="true" />
            {live ? result.fps > 0 && <span className="stage-rate">{result.fps} images/s</span> : (
              <div className="stage-door">
                {problem ? <CameraSlash size={40} aria-hidden="true" /> : <VideoCamera size={40} aria-hidden="true" />}
                <strong>{problem?.[0] ?? "Prêt à signer ?"}</strong>
                <p>{problem?.[1] ?? "L’image est analysée sur votre appareil. Elle n’est ni envoyée, ni enregistrée."}</p>
                <button className="button is-yellow" onClick={begin} disabled={camera.status === "loading"}>
                  {camera.status === "loading" ? "Ouverture…" : problem ? "Réessayer" : "Activer la caméra"}
                </button>
              </div>
            )}
            {modelStatus === "error" && (
              <div className="stage-error" role="alert">
                <p>La reconnaissance n’a pas pu se charger. Vérifiez votre connexion.</p>
                <button className="button is-small is-yellow" onClick={() => recognition.retry().then(() => live && recognition.start(videoRef.current, canvasRef.current))}>Recharger</button>
              </div>
            )}
          </div>
          {live && (
            <div className={`stage-coach ${coach.tone ? `is-${coach.tone}` : ""}`}>
              <div className={`hold ${dynamic && result.hold > 0 ? "is-moving" : ""}`} style={{ "--hold": celebrating ? 1 : result.hold }}>
                <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" /><circle cx="32" cy="32" r="28" pathLength="1" /></svg>
                {celebrating ? <Check weight="bold" aria-hidden="true" /> : <span aria-hidden="true">{target}</span>}
              </div>
              <p aria-live="polite"><strong>{modelStatus === "loading" ? "Préparation de la reconnaissance" : coach.title}</strong>
                <span>{modelStatus === "loading" ? "Quelques secondes la première fois." : coach.detail}</span></p>
              {result.hand && result.coach && !dynamic && <FingerCheck fingers={result.coach.fingers} />}
              {dynamic && modelStatus === "ready" && <StepCheck letter={target} step={motion.step} done={celebrating} />}
            </div>
          )}
        </div>

        <aside className="model" aria-label="Lettre à signer">
          <div className="model-view">
            {showModel ? <Hand sign={target} turnable /> : <span className="model-letter" aria-hidden="true">{target}</span>}
            {showModel && <span className="model-tag" aria-hidden="true">{target}</span>}
          </div>
          <div className="model-text">
            <h2>{LETTERS[target].tip}</h2>
            <p>{LETTERS[target].detail}</p>
          </div>
          <div className="model-actions">
            {hideModel && <button className="button is-small is-ghost-light" onClick={() => setPeek(!peek)}>{peek ? <EyeSlash aria-hidden="true" /> : <Eye aria-hidden="true" />}{peek ? "Cacher le modèle" : "Voir le modèle"}</button>}
            <button className="button is-small is-ghost-light" onClick={endless ? () => jump(index + 1) : skip}><SkipForward aria-hidden="true" />Passer</button>
          </div>
          {result.signing && result.signing !== preferences.hand && (
            <p className="hand-hint">Vous signez de la main {result.signing}&nbsp;?
              <button onClick={() => updatePreferences({ hand: result.signing })}>Inverser le modèle</button></p>
          )}
          {!memory && (
            <label className="switch">
              <input type="checkbox" checked={preferences.help} onChange={(event) => { updatePreferences({ help: event.target.checked }); setPeek(false); }} />
              <span aria-hidden="true" />Montrer le modèle
            </label>
          )}
        </aside>
      </div>

      {live && result.hand && !dynamic && (
        <dl className="reading">
          <dt>Ce que lit la caméra</dt>
          {result.top3.map(({ label, probability }) => (
            <dd key={label} className={label === target ? "is-target" : ""}>
              <strong>{label}</strong><i aria-hidden="true"><b style={{ width: `${probability * 100}%` }} /></i><span>{Math.round(probability * 100)} %</span>
            </dd>
          ))}
        </dl>
      )}
    </div>
  );
}
