// Copie les assets binaires nécessaires à la reconnaissance locale.
// Exécuté automatiquement avant `npm run dev` et `npm run build`.
// Ces fichiers sont volumineux ou générés : ils restent hors de Git.
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(root, "..", "..");

// Le modèle MediaPipe n'est pas versionné (5 Mo de binaire tiers). Il était
// jusqu'ici récupéré par un script PowerShell, ce qui le rendait inaccessible
// sur macOS, sur Linux et en intégration continue. On le télécharge ici, avec
// la même vérification d'empreinte : un binaire tiers non vérifié n'a rien à
// faire dans un pipeline d'inférence.
const LANDMARKER = {
  path: join(repo, "models", "mediapipe", "hand_landmarker.task"),
  url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  sha256: "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
};

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function ensureLandmarker() {
  if (existsSync(LANDMARKER.path)) {
    const actual = sha256(readFileSync(LANDMARKER.path));
    if (actual === LANDMARKER.sha256) return true;
    console.error(`[assets] empreinte inattendue, retéléchargement\n  attendu: ${LANDMARKER.sha256}\n  obtenu : ${actual}`);
  }
  console.log("[assets] téléchargement du modèle MediaPipe…");
  const response = await fetch(LANDMARKER.url);
  if (!response.ok) {
    console.error(`[assets] ÉCHEC: ${LANDMARKER.url} a répondu ${response.status}`);
    return false;
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const actual = sha256(buffer);
  if (actual !== LANDMARKER.sha256) {
    console.error(`[assets] ÉCHEC: empreinte MediaPipe invalide\n  attendu: ${LANDMARKER.sha256}\n  obtenu : ${actual}`);
    return false;
  }
  mkdirSync(dirname(LANDMARKER.path), { recursive: true });
  writeFileSync(LANDMARKER.path, buffer);
  return true;
}

const jobs = [
  {
    label: "MediaPipe tasks-vision WASM",
    from: join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm"),
    to: join(root, "public", "vendor", "mediapipe-wasm"),
    dir: true,
  },
  {
    label: "MediaPipe hand_landmarker.task",
    from: LANDMARKER.path,
    to: join(root, "public", "models", "hand_landmarker.task"),
    prepare: ensureLandmarker,
  },
];

let failed = false;
for (const job of jobs) {
  if (job.prepare && !(await job.prepare())) {
    failed = true;
    continue;
  }
  if (!existsSync(job.from)) {
    console.error(`[assets] MANQUANT: ${job.label}\n  attendu: ${job.from}`);
    failed = true;
    continue;
  }
  mkdirSync(dirname(job.to), { recursive: true });
  if (job.dir) {
    cpSync(job.from, job.to, { recursive: true });
  } else {
    copyFileSync(job.from, job.to);
  }
  console.log(`[assets] ok: ${job.label}`);
}
if (failed) process.exit(1);
