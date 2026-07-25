import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowsClockwise, Camera, Check, HandPalm, ShieldCheck, Sparkle } from "@phosphor-icons/react";
import { ALPHABET, DYNAMIC_LETTERS } from "./recognition/staticAlphabet";
import { LETTERS } from "./content/curriculum";
import { useStaticRecognition } from "./recognition/useStaticRecognition";

const SUCCESS_FRAMES = 12;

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
        appareil. Choisissez une lettre, reproduisez-la, tenez-la un instant.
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
          <div className="target-block">
            <p className="panel-label">Lettre à former</p>
            <div className="target-copy">
              <strong>{target} — {LETTERS[target].tip}</strong>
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
