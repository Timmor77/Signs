import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowsClockwise, Brain, Camera, Check, Eye, EyeSlash, HandPalm, Images, ShieldCheck, Sparkle } from "@phosphor-icons/react";
import { ALPHABET, DYNAMIC_LETTERS } from "./recognition/staticAlphabet";
import { ALPHABET_IMAGE_CREDIT, LETTERS, letterImagePath } from "./content/curriculum";
import { useStaticRecognition } from "./recognition/useStaticRecognition";

const SUCCESS_FRAMES = 12;
const MODE_KEY = "signs.practice.mode";

// Deux façons de pratiquer la même lettre :
// - « guide » montre le modèle photo à côté de la caméra, on reproduit ;
// - « memoire » ne donne que la lettre et la description du geste, on restitue.
// La difference tient a la photo, pas au moteur : la reconnaissance est
// identique dans les deux cas.
const MODES = {
  guide: { label: "Guidé", icon: Images, panel: "Modèle à reproduire", hint: "Le modèle reste affiché : reproduisez-le." },
  memoire: { label: "De mémoire", icon: Brain, panel: "À former de mémoire", hint: "Pas de modèle : à vous de retrouver la configuration." },
};

function readMode() {
  try {
    const stored = localStorage.getItem(MODE_KEY);
    return stored === "memoire" || stored === "guide" ? stored : "guide";
  } catch {
    return "guide";
  }
}

function nextStaticLetter(letter, direction = 1) {
  let index = ALPHABET.indexOf(letter);
  do {
    index = (index + direction + 26) % 26;
  } while (DYNAMIC_LETTERS.includes(ALPHABET[index]));
  return ALPHABET[index];
}

export function CameraPractice({ initialLetter }) {
  const [cameraState, setCameraState] = useState("idle");
  const [target, setTarget] = useState(
    initialLetter && !DYNAMIC_LETTERS.includes(initialLetter) ? initialLetter : "A"
  );
  const [validated, setValidated] = useState(false);
  const [mode, setMode] = useState(readMode);
  const [revealed, setRevealed] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const stageRef = useRef(null);
  const { modelStatus, result, start, stop } = useStaticRecognition();

  const startCamera = async () => {
    try {
      setCameraState("loading");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setCameraState("live");
      start(video, canvasRef.current);
    } catch {
      setCameraState("denied");
    }
  };

  useEffect(() => () => {
    stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, [stop]);

  const matching = result.hand && result.letter === target;
  const holdProgress = matching ? Math.min(result.stableCount / SUCCESS_FRAMES, 1) : 0;
  useEffect(() => {
    if (matching && result.stableCount >= SUCCESS_FRAMES && !validated) setValidated(true);
  }, [matching, result.stableCount, validated]);

  // `play()` peut résoudre avant que les dimensions du flux soient connues :
  // c'est `loadedmetadata` qui fait foi pour caler le cadre sur la caméra.
  const syncStageRatio = () => {
    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) return;
    stageRef.current?.style.setProperty("--cam-ratio", `${video.videoWidth} / ${video.videoHeight}`);
  };

  const pickTarget = (letter) => {
    if (DYNAMIC_LETTERS.includes(letter)) return;
    setTarget(letter);
    setValidated(false);
    // Changer de lettre remasque le modèle : sinon l'aide demandée une fois
    // resterait ouverte pour tout le reste de la série.
    setRevealed(false);
  };

  const changeMode = (next) => {
    setMode(next);
    setRevealed(false);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* stockage indisponible */ }
  };

  // Un seul message à la fois, lu sans quitter la caméra des yeux.
  const coach = useMemo(() => {
    if (!result.hand) {
      return result.lost
        ? { tone: "lost", title: "Main perdue de vue", detail: "Ouvrez la main à plat une seconde : elle sera reprise." }
        : { tone: "empty", title: "Aucune main détectée", detail: "Paume vers la caméra, main entière dans le cadre." };
    }
    if (validated) return { tone: "done", title: "Lettre validée", detail: "Passez à la suivante quand vous voulez." };
    if (matching) return { tone: "match", title: "C’est la bonne lettre", detail: "Tenez la pose un instant." };
    return { tone: "seen", title: `Je lis un ${result.letter}`, detail: `Ajustez pour former le ${target}.` };
  }, [result.hand, result.lost, result.letter, matching, validated, target]);

  return (
    <section className="content-page camera-page page-enter">
      <p className="eyebrow">Pratique caméra</p>
      <h1>À vous de <em>signer.</em></h1>
      <p className="lead">
        La reconnaissance tourne entièrement dans votre navigateur : aucune image ne quitte cet
        appareil. {MODES[mode].hint}
      </p>

      <div className="camera-layout">
        <div className="camera-column">
          <div ref={stageRef} className={`camera-stage ${cameraState === "live" ? "is-live" : ""}`}>
            <video ref={videoRef} autoPlay playsInline muted onLoadedMetadata={syncStageRatio} onResize={syncStageRatio} />
            <canvas ref={canvasRef} className="hand-overlay" aria-hidden="true" />

            {cameraState === "live" && (
              <div className="stage-hud">
                <div className={`hud-target ${validated ? "is-validated" : ""}`}>
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <circle cx="50" cy="50" r="46" className="ring-track" />
                    <circle cx="50" cy="50" r="46" className="ring-fill"
                      strokeDasharray={`${holdProgress * 289} 289`} />
                  </svg>
                  {validated ? <Check size={26} weight="bold" /> : <span>{target}</span>}
                </div>
                <div className={`hud-status is-${coach.tone}`} aria-live="polite">
                  <strong>{coach.title}</strong>
                  <small>{coach.detail}</small>
                </div>
                {result.hand && (
                  <div className={`hud-guess ${matching ? "is-match" : ""}`}>
                    <span>{result.letter}</span>
                    <small>{Math.round(result.confidence * 100)} %</small>
                  </div>
                )}
              </div>
            )}

            {cameraState !== "live" && (
              <div className="camera-empty">
                <Camera size={38} />
                <strong>{cameraState === "denied" ? "Accès à la caméra refusé" : "Caméra prête quand vous l’êtes"}</strong>
                <span>
                  {cameraState === "denied"
                    ? "Autorisez la caméra dans votre navigateur puis réessayez."
                    : "Aucune image n’est envoyée ou enregistrée."}
                </span>
                <button onClick={startCamera} disabled={cameraState === "loading" || modelStatus === "loading"}>
                  {cameraState === "loading" ? "Connexion…" : modelStatus === "loading" ? "Préparation du modèle…" : cameraState === "denied" ? "Réessayer" : "Activer la caméra"}
                </button>
              </div>
            )}
            {cameraState === "live" && result.fps > 0 && (
              <span className="fps-badge" aria-hidden="true">{result.fps} i/s</span>
            )}
          </div>
          <div className="camera-meta">
            <span><ShieldCheck size={17} /> 100 % local — modèle de 147 Ko</span>
            <span>23 lettres statiques · <em>J, P, Z</em> arrivent avec le modèle temporel</span>
            {modelStatus === "error" && (
              <span className="model-error" role="alert">Reconnaissance indisponible — la caméra reste utilisable.</span>
            )}
          </div>
        </div>

        <aside className="practice-panel">
          <div className="mode-switch" role="tablist" aria-label="Façon de pratiquer">
            {Object.entries(MODES).map(([key, { label, icon: Icon }]) => (
              <button key={key} role="tab" aria-selected={mode === key}
                className={mode === key ? "active" : ""} onClick={() => changeMode(key)}>
                <Icon size={16} weight={mode === key ? "fill" : "regular"} /> {label}
              </button>
            ))}
          </div>

          <div className="target-block">
            <p className="panel-label">{MODES[mode].panel}</p>

            {mode === "guide" || revealed ? (
              <figure className="ref-card">
                <img src={letterImagePath(target)} alt={`Configuration de la main pour la lettre ${target} en LSF`} />
                <span className="ref-badge">{target}</span>
                {/* En mode mémoire le modèle est une aide ponctuelle : elle doit
                    se refermer aussi facilement qu'elle s'ouvre. */}
                {mode === "memoire" && (
                  <button className="ref-hide" onClick={() => setRevealed(false)}>
                    <EyeSlash size={14} /> Masquer
                  </button>
                )}
                <figcaption>{ALPHABET_IMAGE_CREDIT}</figcaption>
              </figure>
            ) : (
              <div className="recall-card">
                <span className="recall-letter">{target}</span>
                <button className="ghost reveal-btn" onClick={() => setRevealed(true)}>
                  <Eye size={15} /> Montrer le modèle
                </button>
              </div>
            )}

            <div className="target-copy">
              <strong>{mode === "guide" ? LETTERS[target].tip : LETTERS[target].detail}</strong>
              <div className="target-actions">
                <button onClick={() => pickTarget(nextStaticLetter(target, -1))} aria-label="Lettre précédente">←</button>
                <button className={validated ? "pulse" : ""} onClick={() => pickTarget(nextStaticLetter(target, 1))}>
                  Suivante <ArrowRight size={16} />
                </button>
                <button onClick={() => {
                  let letter;
                  do { letter = ALPHABET[Math.floor(Math.random() * 26)]; }
                  while (DYNAMIC_LETTERS.includes(letter) || letter === target);
                  pickTarget(letter);
                }} aria-label="Lettre aléatoire"><ArrowsClockwise size={17} /></button>
              </div>
            </div>
            <div className="letter-chips" role="listbox" aria-label="Choisir une lettre">
              {ALPHABET.map((letter) => {
                const dynamic = DYNAMIC_LETTERS.includes(letter);
                return (
                  <button key={letter} role="option" aria-selected={letter === target}
                    className={`${letter === target ? "active" : ""} ${dynamic ? "soon" : ""}`}
                    disabled={dynamic} title={dynamic ? "Bientôt — cette lettre demande un mouvement" : `Pratiquer ${letter}`}
                    onClick={() => pickTarget(letter)}>
                    {letter}
                  </button>
                );
              })}
            </div>
            <p className="chips-hint"><Sparkle size={14} /> Les lettres grisées demandent un mouvement — bientôt disponibles.</p>
          </div>

          <div className="detect-block" aria-live="polite">
            <p className="panel-label">Ce que voit le modèle</p>
            {cameraState === "live" && result.hand ? (
              <ul className="detect-top3" aria-label="Trois lettres les plus probables">
                {result.top3.map(({ label, probability }) => (
                  <li key={label} className={label === target ? "is-target" : ""}>
                    <span>{label}</span>
                    <i><b style={{ width: `${Math.max(4, probability * 100)}%` }} /></i>
                    <small>{Math.round(probability * 100)} %</small>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="detect-empty">
                <HandPalm size={26} />
                <p>
                  {cameraState === "live"
                    ? "Le classement des lettres s’affiche dès qu’une main est suivie."
                    : "Activez la caméra pour voir la reconnaissance en direct."}
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
