import { useCallback, useEffect, useRef, useState } from "react";
import { CameraSlash, Check, Eye, EyeSlash, SkipForward, VideoCamera } from "@phosphor-icons/react";
import { LETTERS } from "../content/letters.js";
import { Applause, Hand } from "../hand/Hand.jsx";
import { addPractice, recordLetter } from "../progress.js";
import { coachLetter } from "../recognition/coach.js";
import { MOTION_START, MOTION_STEPS, MOTION_TIPS } from "../recognition/motion.js";
import { isDynamic } from "../recognition/staticAlphabet.js";
import { useRecognition } from "../recognition/useRecognition.js";
import { updatePreferences, updateProgress, useStore, useTexts } from "../store.js";

// Le temps de voir que c'est gagne avant de passer a la lettre suivante.
const CELEBRATION_MS = 1000;

// Les refus que l'interface sait expliquer (textes : session.errors).
const CAMERA_ERRORS = ["NotAllowedError", "NotFoundError", "NotReadableError", "insecure"];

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
      if (alive.current) setStatus(CAMERA_ERRORS.includes(error.name) ? error.name : "NotReadableError");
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
  const t = useTexts().session;
  const missing = fingers.filter((finger) => !finger.ok).map((finger) => finger.name);
  return (
    <div className="finger-check" role="img" aria-label={missing.length ? t.fingersWrong(missing.join(", ")) : t.fingersOk}>
      {fingers.map((finger) => <span key={finger.name} className={finger.ok ? "is-ok" : ""} title={finger.name} />)}
    </div>
  );
}

// Les etapes d'une lettre en mouvement : faites, en cours, a venir.
function StepCheck({ letter, step, done }) {
  const { language } = useStore();
  const { session, lesson } = useTexts();
  const steps = MOTION_STEPS[language][letter];
  return (
    <div className="step-check" role="img" aria-label={done ? session.gestureDone : lesson.step(step + 1, steps.length)}>
      {steps.map(({ title }, i) => <span key={title} className={done || i < step ? "is-ok" : i === step ? "is-now" : ""} />)}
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

function message(t, { result, advice, target, motion, celebrating, hidden }) {
  if (celebrating) return { tone: "ok", title: t.won(target), detail: "" };
  if (!result.hand) {
    return result.lost
      ? { tone: "warn", title: t.lost, detail: t.lostDetail }
      : { tone: "", title: t.noHand, detail: t.noHandDetail };
  }
  if (motion) return { tone: "", title: motion.title, detail: motion.tip ?? advice?.tip ?? motion.detail };
  if (result.matching) return { tone: "ok", title: t.right, detail: t.rightDetail };
  if (result.letter === target) return { tone: "", title: t.almost, detail: advice?.tip ?? t.almostDetail };
  return { tone: "", title: t.wrong(result.letter), detail: advice?.tip ?? (hidden ? t.wrongHidden : t.wrongDetail) };
}

function Summary({ results, title, onRestart, onDone, doneLabel }) {
  const t = useTexts().session;
  const learned = results.filter((entry) => !entry.skipped);
  return (
    <section className="session-summary" aria-labelledby="summary-title">
      <Applause />
      <h2 id="summary-title" tabIndex={-1} ref={(node) => node?.focus({ preventScroll: true })}>{title ?? t.summary(learned.length)}</h2>
      <ul className="summary-letters">
        {results.map((entry, i) => (
          <li key={i} className={entry.skipped ? "is-skipped" : ""}>
            <strong>{entry.letter}</strong>
            <span>{entry.skipped ? t.skipped : t.seconds(entry.seconds)}</span>
          </li>
        ))}
      </ul>
      {learned.length < results.length && <p>{t.comeBack}</p>}
      <div className="actions">
        <button className="button is-yellow" onClick={onRestart}>{t.again}</button>
        {onDone && <button className="button is-ghost-light" onClick={onDone}>{doneLabel ?? t.finish}</button>}
      </div>
    </section>
  );
}

// Une serie de lettres a signer.
// - `letters` : la serie ; `memory` : modele cache au depart ;
// - `endless` : pas de fin, on choisit la lettre qu'on veut ;
// - `onDone`  : bouton de sortie du bilan.
export function CameraSession({ letters, memory = false, endless = false, title, onDone, doneLabel }) {
  const { preferences, language } = useStore();
  const t = useTexts().session;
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
  const gesture = result.motion?.letter === target ? result.motion : { step: 0 };
  const motion = dynamic ? { step: gesture.step, ...MOTION_STEPS[language][target][gesture.step], tip: gesture.reversed ? MOTION_TIPS[language].reversed : null } : null;
  // Un geste part d'une lettre fixe : le coach corrige d'abord cette pose. Pour le
  // Z, la lettre lue n'importe pas, seuls comptent les doigts.
  const advice = !dynamic
    ? coachLetter(target, result.measure, result.letter, language)
    : result.motion?.letter === target ? coachLetter(MOTION_START[target], result.measure, target === "Z" ? null : result.letter, language) : null;
  // Un geste va vite : ses etapes s'affichent presque aussitot.
  const coach = useSteady(message(t, { result, advice, target, motion, celebrating, hidden: !showModel }), dynamic ? 90 : 350);

  if (finished) return <Summary results={results} title={title} onRestart={restart} onDone={onDone} doneLabel={doneLabel} />;

  const live = camera.status === "live";
  const problem = t.errors[camera.status];
  const position = index % letters.length;

  return (
    <div className="session">
      <ol ref={trackRef} className="session-track" aria-label={t.letters}>
        {letters.map((letter, i) => {
          const state = i === position ? "is-now" : !endless && i < position ? (results[i]?.skipped ? "is-skipped" : "is-done") : "";
          return (
            <li key={i}>
              <button className={state} aria-current={i === position ? "step" : undefined} disabled={!endless && i !== position} onClick={() => jump(i)}>
                {state === "is-done" ? <><Check weight="bold" aria-hidden="true" /><span className="sr-only">{t.validated(letter)}</span></> : letter}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="session-grid">
        <div className="stage-frame">
          <div ref={stageRef} className={`stage ${live ? "is-live" : ""} ${celebrating ? "is-won" : ""}`}>
            <video ref={videoRef} playsInline muted onLoadedMetadata={syncRatio} onResize={syncRatio} aria-label={t.video} />
            <canvas ref={canvasRef} aria-hidden="true" />
            {live ? result.fps > 0 && <span className="stage-rate">{t.rate(result.fps)}</span> : (
              <div className="stage-door">
                {problem ? <CameraSlash size={40} aria-hidden="true" /> : <VideoCamera size={40} aria-hidden="true" />}
                <strong>{problem?.title ?? t.ready}</strong>
                <p>{problem?.detail ?? t.privacy}</p>
                <button className="button is-yellow" onClick={begin} disabled={camera.status === "loading"}>
                  {camera.status === "loading" ? t.opening : problem ? t.retry : t.open}
                </button>
              </div>
            )}
            {modelStatus === "error" && (
              <div className="stage-error" role="alert">
                <p>{t.failed}</p>
                <button className="button is-small is-yellow" onClick={() => recognition.retry().then(() => live && recognition.start(videoRef.current, canvasRef.current))}>{t.reload}</button>
              </div>
            )}
          </div>
          {live && (
            <div className={`stage-coach ${coach.tone ? `is-${coach.tone}` : ""}`}>
              <div className={`hold ${dynamic && result.hold > 0 ? "is-moving" : ""}`} style={{ "--hold": celebrating ? 1 : result.hold }}>
                <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" /><circle cx="32" cy="32" r="28" pathLength="1" /></svg>
                {celebrating ? <Check weight="bold" aria-hidden="true" /> : <span aria-hidden="true">{target}</span>}
              </div>
              <p aria-live="polite"><strong>{modelStatus === "loading" ? t.loading : coach.title}</strong>
                <span>{modelStatus === "loading" ? t.loadingDetail : coach.detail}</span></p>
              {result.hand && advice && !dynamic && <FingerCheck fingers={advice.fingers} />}
              {dynamic && modelStatus === "ready" && <StepCheck letter={target} step={motion.step} done={celebrating} />}
            </div>
          )}
        </div>

        <aside className="model" aria-label={t.model}>
          <div className="model-view">
            {showModel ? <Hand sign={target} turnable /> : <span className="model-letter" aria-hidden="true">{target}</span>}
            {showModel && <span className="model-tag" aria-hidden="true">{target}</span>}
          </div>
          <div className="model-text">
            <h2>{LETTERS[language][target].tip}</h2>
            <p>{LETTERS[language][target].detail}</p>
          </div>
          <div className="model-actions">
            {hideModel && <button className="button is-small is-ghost-light" onClick={() => setPeek(!peek)}>{peek ? <EyeSlash aria-hidden="true" /> : <Eye aria-hidden="true" />}{peek ? t.hideModel : t.seeModel}</button>}
            <button className="button is-small is-ghost-light" onClick={endless ? () => jump(index + 1) : skip}><SkipForward aria-hidden="true" />{t.skip}</button>
          </div>
          {result.signing && result.signing !== preferences.hand && (
            <p className="hand-hint">{t.otherHand[result.signing]}
              <button onClick={() => updatePreferences({ hand: result.signing })}>{t.flip}</button></p>
          )}
          {!memory && (
            <label className="switch">
              <input type="checkbox" checked={preferences.help} onChange={(event) => { updatePreferences({ help: event.target.checked }); setPeek(false); }} />
              <span aria-hidden="true" />{t.showModel}
            </label>
          )}
        </aside>
      </div>

      {live && result.hand && !dynamic && (
        <dl className="reading">
          <dt>{t.reading}</dt>
          {result.top3.map(({ label, probability }) => (
            <dd key={label} className={label === target ? "is-target" : ""}>
              <strong>{label}</strong><i aria-hidden="true"><b style={{ width: `${probability * 100}%` }} /></i><span>{t.percent(Math.round(probability * 100))}</span>
            </dd>
          ))}
        </dl>
      )}
    </div>
  );
}
