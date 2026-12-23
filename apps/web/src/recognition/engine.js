// Le moteur de reconnaissance : MediaPipe trouve la main, un petit reseau lit
// la lettre. Tourne dans un worker (recognition.worker.js), ou sur le fil
// principal si le navigateur ne sait pas faire mieux.

import { createMlp } from "./mlp.js";
import { STATIC_LABELS, encodeHandShape } from "./staticAlphabet.js";

// Seuils mesures sur 23 lettres x 8 images reelles, transitions floutees
// comprises : 0,50 laissait 6,5 % des images sans main et une lettre jamais
// detectee ; 0,30 tombe a 2,2 % et zero lettre perdue, a cout identique.
const CONFIDENCE = 0.3;

async function createLandmarker(base, module) {
  const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(`${base}vendor/mediapipe-wasm`, module);
  const open = (delegate) => HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: CONFIDENCE,
    minHandPresenceConfidence: CONFIDENCE,
    minTrackingConfidence: CONFIDENCE,
  });
  // Premier appel a blanc : la compilation des shaders prend plusieurs
  // secondes, autant qu'elle ait lieu avant l'ouverture de la camera.
  const warm = (landmarker) => {
    const blank = typeof OffscreenCanvas === "undefined" ? document.createElement("canvas") : new OffscreenCanvas(64, 64);
    blank.width = 64;
    blank.height = 64;
    blank.getContext("2d").fillRect(0, 0, 64, 64);
    landmarker.detectForVideo(blank, performance.now());
    return landmarker;
  };
  try {
    return { landmarker: warm(await open("GPU")), delegate: "GPU" };
  } catch {
    return { landmarker: warm(await open("CPU")), delegate: "CPU" };
  }
}

async function createClassifier(base) {
  const load = async (path) => {
    const response = await fetch(`${base}models/${path}`);
    if (!response.ok) throw new Error(`${path} : ${response.status}`);
    return response;
  };
  const manifest = await (await load("static-alphabet.manifest.json")).json();
  if (manifest.labels.join() !== STATIC_LABELS.join()) throw new Error("Lettres du modele et du client differentes");
  return createMlp(await (await load(manifest.weights.file)).arrayBuffer(), manifest.weights.layers);
}

export async function createEngine(base, { module = false } = {}) {
  const [{ landmarker, delegate }, classify] = await Promise.all([createLandmarker(base, module), createClassifier(base)]);
  let lastStamp = 0;
  return {
    delegate,
    classify,
    async read(frame, width, height) {
      // MediaPipe exige des horodatages strictement croissants.
      lastStamp = Math.max(lastStamp + 1, performance.now());
      const detection = landmarker.detectForVideo(frame, lastStamp);
      const landmarks = detection.landmarks?.[0];
      if (!landmarks) return null;
      const features = encodeHandShape(landmarks, width / height);
      if (!features) return null;
      return {
        landmarks,
        world: detection.worldLandmarks?.[0] ?? null,
        // Image non retournee : l'etiquette designe la vraie main.
        hand: detection.handedness?.[0]?.[0]?.categoryName === "Left" ? "gauche" : "droite",
        probabilities: classify(features),
      };
    },
    close: () => landmarker.close(),
  };
}
