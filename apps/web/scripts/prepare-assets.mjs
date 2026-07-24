// Copie les assets binaires nécessaires à la reconnaissance locale.
// Exécuté automatiquement avant `npm run dev` et `npm run build`.
// Ces fichiers sont volumineux ou générés : ils restent hors de Git.
import { copyFileSync, cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(root, "..", "..");

const jobs = [
  {
    label: "MediaPipe tasks-vision WASM",
    from: join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm"),
    to: join(root, "public", "vendor", "mediapipe-wasm"),
    dir: true,
  },
  {
    label: "MediaPipe hand_landmarker.task",
    from: join(repo, "models", "mediapipe", "hand_landmarker.task"),
    to: join(root, "public", "models", "hand_landmarker.task"),
    optionalHint:
      "Lancez scripts/download_mediapipe_model.ps1 a la racine du depot pour le telecharger.",
  },
];

let failed = false;
for (const job of jobs) {
  if (!existsSync(job.from)) {
    console.error(`[assets] MANQUANT: ${job.label}\n  attendu: ${job.from}`);
    if (job.optionalHint) console.error(`  ${job.optionalHint}`);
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
