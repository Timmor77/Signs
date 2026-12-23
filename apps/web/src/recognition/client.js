// Acces au moteur depuis l'interface. Un seul moteur pour toute la visite :
// quitter puis rouvrir la camera ne recharge rien.
import { texts } from "../store.js";
import { createEngine } from "./engine.js";

const base = () => new URL(import.meta.env.BASE_URL, window.location.href).href;

async function startWorker() {
  const worker = new Worker(new URL("./recognition.worker.js", import.meta.url), { type: "module" });
  const pending = new Map();
  let nextId = 0;
  const fail = (message) => {
    for (const { reject } of pending.values()) reject(new Error(message));
    pending.clear();
  };
  worker.onmessage = ({ data }) => {
    const call = pending.get(data.id);
    if (!call) return;
    pending.delete(data.id);
    if (data.error) call.reject(new Error(data.error));
    else call.resolve(data.value);
  };
  worker.onerror = (event) => fail(event.message || texts().console.workerStopped);
  const send = (message, transfer = []) => new Promise((resolve, reject) => {
    nextId += 1;
    pending.set(nextId, { resolve, reject });
    worker.postMessage({ ...message, id: nextId }, transfer);
  });
  try {
    const { delegate } = await send({ type: "init", base: base() });
    return {
      delegate,
      place: "worker",
      async read(video) {
        const frame = await createImageBitmap(video);
        return send({ type: "read", frame }, [frame]);
      },
      classify: (features) => send({ type: "classify", features }),
    };
  } catch (error) {
    worker.terminate();
    throw error;
  }
}

async function start() {
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      return await startWorker();
    } catch (error) {
      console.warn(texts().console.noWorker, error);
    }
  }
  const engine = await createEngine(base());
  return { ...engine, place: "page", read: (video) => engine.read(video, video.videoWidth, video.videoHeight) };
}

let loading = null;

export function loadRecognition() {
  loading ??= start().then((engine) => {
    // Verification de parite, a lancer dans la console.
    window.__signesParity = () => checkParity(engine);
    return engine;
  }).catch((error) => {
    // Une coupure reseau ne doit pas condamner la page : le prochain appel
    // retente un chargement complet.
    loading = null;
    throw error;
  });
  return loading;
}

async function checkParity(engine) {
  const fixture = await fetch(`${import.meta.env.BASE_URL}models/static-alphabet.parity.json`).then((r) => r.json());
  let maxError = 0;
  for (const sample of fixture.samples) {
    const probabilities = await engine.classify(Float32Array.from(sample.features));
    sample.expected_probabilities.forEach((expected, i) => { maxError = Math.max(maxError, Math.abs(expected - probabilities[i])); });
  }
  return { samples: fixture.samples.length, maxError, ok: maxError < fixture.tolerance, delegate: engine.delegate, place: engine.place };
}
