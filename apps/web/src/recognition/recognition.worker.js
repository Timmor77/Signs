// Reconnaissance hors du fil principal : l'interface reste fluide pendant que
// MediaPipe travaille, y compris au premier chargement.
import { createEngine } from "./engine.js";

let engine;

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === "init") {
      engine = await createEngine(data.base, { module: true });
      self.postMessage({ id, value: { delegate: engine.delegate } });
    } else if (type === "read") {
      const { frame } = data;
      const value = await engine.read(frame, frame.width, frame.height);
      frame.close();
      self.postMessage({ id, value });
    } else if (type === "classify") {
      self.postMessage({ id, value: await engine.classify(data.features) });
    }
  } catch (error) {
    data.frame?.close();
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
