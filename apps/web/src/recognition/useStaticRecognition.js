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

// BASE_URL vaut « / » en local et « /Signs/ » sur GitHub Pages : les modeles
// doivent suivre, sinon la demo publiee les cherche a la racine du domaine.
const BASE = import.meta.env.BASE_URL;
const MODEL_URL = `${BASE}models/static-alphabet.onnx`;
const MANIFEST_URL = `${BASE}models/static-alphabet.manifest.json`;
const PARITY_URL = `${BASE}models/static-alphabet.parity.json`;
const LANDMARKER_URL = `${BASE}models/hand_landmarker.task`;
const MEDIAPIPE_WASM = `${BASE}vendor/mediapipe-wasm`;
// Au-dela, on considere que le cadre est vide plutot qu'une main juste perdue.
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
  // Seuils mesures sur 23 lettres x 8 frames reelles, transitions floutees
  // comprises : 0,50 laissait 6,5 % des frames sans main et une lettre jamais
  // detectee ; 0,30 tombe a 2,2 % et zero lettre perdue, a cout identique.
  // Descendre a 0,15 n'ameliore plus rien.
  //
  // Un second detecteur en mode IMAGE avait ete essaye pour rattraper les
  // pertes : il montait bien a 100 %, mais deux taches sur le meme module WASM
  // se reinitialisent mutuellement — 86 ms par frame au lieu de 56, soit la
  // moitie de la cadence pour 2 % de detection. Un seul detecteur, donc.
  const landmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: LANDMARKER_URL },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.3,
    minHandPresenceConfidence: 0.3,
    minTrackingConfidence: 0.3,
  });
  const inputName = session.inputNames[0];
  const infer = async (features) => {
    const feeds = { [inputName]: new ort.Tensor("float32", features, [1, 84]) };
    const outputs = await session.run(feeds);
    // zipmap désactivé à l'export : la 2e sortie est le tenseur de probabilités.
    const probabilities = outputs[session.outputNames[1]].data;
    return Float64Array.from(probabilities);
  };
  return { landmarker, infer, manifest, ort, session };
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
          engine.landmarker.close();
          return;
        }
        engineRef.current = engine;
        // Vérification de parité accessible en console (développement).
        window.__signesParity = async () => {
          const fixture = await fetch(PARITY_URL).then((r) => r.json());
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
      engineRef.current?.landmarker.close();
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
      const landmarks = firstHandLandmarks(detection);
      if (landmarks) {
        missed = 0;
        hadHand = true;
      } else {
        missed += 1;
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
