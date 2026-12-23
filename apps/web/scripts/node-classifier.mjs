// Le classifieur livre, avec les fichiers du navigateur, execute sous Node.
import { readFileSync } from "node:fs";
import { createMlp } from "../src/recognition/mlp.js";

const models = new URL("../public/models/", import.meta.url);

export function loadClassifier() {
  const { weights } = JSON.parse(readFileSync(new URL("static-alphabet.manifest.json", models)));
  const file = readFileSync(new URL(weights.file, models));
  const run = createMlp(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), weights.layers);
  return (features) => Array.from(run(features));
}
