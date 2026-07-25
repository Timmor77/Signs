import { useCallback, useEffect, useRef, useState } from "react";
import {
  HAND_CONNECTIONS,
  PredictionSmoother,
  STATIC_LABELS,
  encodeHandShape,
  firstHandLandmarks,
  topK,
} from "./staticAlphabet";

// Toute l'inférence est locale : le flux caméra ne quitte jamais l'appareil.
// MediaPipe détecte la main (mode VIDEO, suivi temporel), le MLP ONNX (147 Ko)
// classe la forme, une moyenne glissante stabilise la prédiction.

const MODEL_URL = "/models/static-alphabet.onnx";
const MANIFEST_URL = "/models/static-alphabet.manifest.json";
const LANDMARKER_URL = "/models/hand_landmarker.task";
const MEDIAPIPE_WASM = "/vendor/mediapipe-wasm";
// Frames pendant lesquelles on cherche activement a reprendre une main perdue.
const RECOVERY_FRAMES = 20;

async function createEngine() {
  const [{ FilesetResolver, HandLandmarker }, ort, manifest] = await Promise.all([
    import("@mediapipe/tasks-vision"),
    // Variante wasm uniquement : evite d'embarquer le bundle WebGPU (26 Mo).
    import("onnxruntime-web/wasm"),
    fetch(MANIFEST_URL).then((response) => response.json()),
  ]);
  if (JSON.stringify(manifest.labels) !== JSON.stringify(STATIC_LABELS)) {
    throw new Error("Labels du manifeste incohérents avec le client");
  }
  // Le runtime wasm d'ORT est fourni par le bundle Vite (code-splitting) ;
  // un seul thread suffit largement pour un MLP de 147 Ko.
  ort.env.wasm.numThreads = 1;
  const [vision, session] = await Promise.all([
    FilesetResolver.forVisionTasks(MEDIAPIPE_WASM),
    ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"] }),
  ]);
  const landmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: LANDMARKER_URL },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.5,
    // Presence et suivi volontairement plus bas que l'extraction : en direct on
    // change de configuration en continu, et une transition floue suffisait a
    // faire lacher le suivi — il fallait alors ressortir la main du cadre.
    minHandPresenceConfidence: 0.35,
    minTrackingConfidence: 0.35,
  });
  // Second detecteur, plus permissif, en mode IMAGE : quand le suivi temporel
  // lache la main (pose fermee, paume masquee, main immobile), une detection
  // isolee a 0,25 la rattrape. C'est la strategie exacte de l'extraction des
  // donnees d'entrainement (ml/extract_landmarks.py) ; sans elle, l'inference
  // etait plus stricte que l'entrainement.
  const fallbackLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: LANDMARKER_URL },
    runningMode: "IMAGE",
    numHands: 1,
    minHandDetectionConfidence: 0.25,
    minHandPresenceConfidence: 0.25,
  });
  const inputName = session.inputNames[0];
  const infer = async (features) => {
    const feeds = { [inputName]: new ort.Tensor("float32", features, [1, 84]) };
    const outputs = await session.run(feeds);
    // zipmap désactivé à l'export : la 2e sortie est le tenseur de probabilités.
    const probabilities = outputs[session.outputNames[1]].data;
    return Float64Array.from(probabilities);
  };
  return { landmarker, fallbackLandmarker, infer, manifest, ort, session };
}

function closeEngine(engine) {
  engine?.landmarker.close();
  engine?.fallbackLandmarker.close();
}

function drawOverlay(canvas, video, landmarks) {
  const context = canvas.getContext("2d");
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!landmarks) return;
  const points = landmarks.map((p) => [p.x * canvas.width, p.y * canvas.height]);
  context.lineWidth = Math.max(2, canvas.width / 240);
  context.strokeStyle = "rgba(255, 255, 255, 0.85)";
  context.lineCap = "round";
  for (const [from, to] of HAND_CONNECTIONS) {
    context.beginPath();
    context.moveTo(points[from][0], points[from][1]);
    context.lineTo(points[to][0], points[to][1]);
    context.stroke();
  }
  context.fillStyle = "#1559e8";
  const radius = Math.max(3, canvas.width / 180);
  for (const [x, y] of points) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

export function useStaticRecognition() {
  const [modelStatus, setModelStatus] = useState("loading");
  const [result, setResult] = useState({ hand: false });
  const engineRef = useRef(null);
  const loopRef = useRef({ running: false, frame: 0 });
  const smootherRef = useRef(new PredictionSmoother(9));

  useEffect(() => {
    let cancelled = false;
    createEngine()
      .then((engine) => {
        if (cancelled) {
          closeEngine(engine);
          return;
        }
        engineRef.current = engine;
        // Vérification de parité accessible en console (développement).
        window.__signesParity = async () => {
          const fixture = await fetch("/models/static-alphabet.parity.json").then((r) => r.json());
          let maxError = 0;
          for (const sample of fixture.samples) {
            const probabilities = await engine.infer(Float32Array.from(sample.features));
            sample.expected_probabilities.forEach((expected, index) => {
              maxError = Math.max(maxError, Math.abs(expected - probabilities[index]));
            });
          }
          return { samples: fixture.samples.length, maxError, ok: maxError < fixture.tolerance };
        };
        setModelStatus("ready");
      })
      .catch((error) => {
        console.error("Chargement de la reconnaissance impossible", error);
        if (!cancelled) setModelStatus("error");
      });
    return () => {
      cancelled = true;
      loopRef.current.running = false;
      closeEngine(engineRef.current);
      engineRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    loopRef.current.running = false;
    smootherRef.current.reset();
    setResult({ hand: false });
  }, []);

  const start = useCallback((video, canvas) => {
    const engine = engineRef.current;
    if (!engine || loopRef.current.running) return;
    loopRef.current.running = true;
    smootherRef.current.reset();
    let lastVideoTime = -1;
    let lastFpsStamp = performance.now();
    let framesSinceStamp = 0;
    let fps = 0;
    let busy = false;
    let missed = 0;
    let hadHand = false;

    const step = () => {
      if (!loopRef.current.running) return;
      requestAnimationFrame(step);
      if (busy || video.readyState < 2 || video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      const detection = engine.landmarker.detectForVideo(video, performance.now());
      let landmarks = firstHandLandmarks(detection);
      if (landmarks) {
        missed = 0;
        hadHand = true;
      } else {
        // Une main vient d'etre perdue : on relance une detection complete a
        // chaque frame pour la reprendre tout de suite. Passe une seconde sans
        // rien, le cadre est probablement vide et une frame sur cinq suffit.
        missed += 1;
        if (missed <= RECOVERY_FRAMES || missed % 5 === 0) {
          landmarks = firstHandLandmarks(engine.fallbackLandmarker.detect(video));
        }
      }
      drawOverlay(canvas, video, landmarks);
      framesSinceStamp += 1;
      const now = performance.now();
      if (now - lastFpsStamp >= 1000) {
        fps = Math.round((framesSinceStamp * 1000) / (now - lastFpsStamp));
        framesSinceStamp = 0;
        lastFpsStamp = now;
      }
      if (!landmarks) {
        smootherRef.current.reset();
        // `lost` distingue « je n'ai jamais vu de main » de « je viens de la
        // perdre » : les deux appellent un message different a l'ecran.
        setResult({ hand: false, fps, lost: hadHand && missed <= RECOVERY_FRAMES });
        return;
      }
      const features = encodeHandShape(landmarks);
      if (!features) return;
      busy = true;
      engine
        .infer(features)
        .then((probabilities) => {
          const { smoothed, bestIndex, stableCount } = smootherRef.current.push(probabilities);
          setResult({
            hand: true,
            fps,
            letter: STATIC_LABELS[bestIndex],
            confidence: smoothed[bestIndex],
            stableCount,
            top3: topK(Array.from(smoothed), STATIC_LABELS, 3),
          });
        })
        .catch((error) => console.error("Inférence échouée", error))
        .finally(() => {
          busy = false;
        });
    };
    requestAnimationFrame(step);
  }, []);

  return { modelStatus, result, start, stop };
}
