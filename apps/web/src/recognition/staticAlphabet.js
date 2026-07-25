// Logique pure de la reconnaissance statique — miroir exact du pipeline Python.
// Référence : ml/extract_landmarks.py (normalize_hand_shape) et
// ml/static_dataset.py (encode_hand_shapes). Le contrat d'entrée du modèle est
// décrit dans public/models/static-alphabet.manifest.json.

export const STATIC_LABELS = "ABCDEFGHIKLMNOQRSTUVWXY".split("");
export const DYNAMIC_LETTERS = ["J", "P", "Z"];
export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

// Landmarks de la première main d'un résultat MediaPipe.
// tasks-vision expose `landmarks` ; `handLandmarks` n'existe plus depuis la
// 0.10 et lire ce nom rendait la reconnaissance muette sans lever d'erreur.
// On accepte les deux pour survivre à une montée de version.
export function firstHandLandmarks(detection) {
  return detection?.landmarks?.[0] ?? detection?.handLandmarks?.[0] ?? null;
}

// Centre au poignet, normalise par la taille 2D de la paume, aplatit en
// 63 coordonnées + 21 indicateurs de présence (84 features).
export function encodeHandShape(landmarks) {
  if (!landmarks || landmarks.length !== 21) return null;
  const wrist = landmarks[0];
  const palmScale = Math.hypot(landmarks[9].x - wrist.x, landmarks[9].y - wrist.y);
  if (!Number.isFinite(palmScale) || palmScale < 1e-6) return null;
  const features = new Float32Array(84);
  for (let i = 0; i < 21; i += 1) {
    const point = landmarks[i];
    features[i * 3] = (point.x - wrist.x) / palmScale;
    features[i * 3 + 1] = (point.y - wrist.y) / palmScale;
    features[i * 3 + 2] = (point.z - wrist.z) / palmScale;
    features[63 + i] = 1;
  }
  return features;
}

export function topK(probabilities, labels, k = 3) {
  return labels
    .map((label, index) => ({ label, probability: probabilities[index] }))
    .sort((a, b) => b.probability - a.probability)
    .slice(0, k);
}

// Moyenne glissante des probabilités + compteur de stabilité du top-1.
// L'agrégation temporelle est le stabilisateur le plus efficace mesuré
// (rapports V7 à V11) : elle remplace ensembles et TTA à coût quasi nul.
export class PredictionSmoother {
  constructor(windowSize = 9) {
    this.windowSize = windowSize;
    this.reset();
  }

  reset() {
    this.window = [];
    this.stableLabelIndex = -1;
    this.stableCount = 0;
  }

  push(probabilities) {
    this.window.push(probabilities);
    if (this.window.length > this.windowSize) this.window.shift();
    const size = probabilities.length;
    const smoothed = new Float64Array(size);
    for (const frame of this.window) {
      for (let i = 0; i < size; i += 1) smoothed[i] += frame[i];
    }
    for (let i = 0; i < size; i += 1) smoothed[i] /= this.window.length;
    let best = 0;
    for (let i = 1; i < size; i += 1) if (smoothed[i] > smoothed[best]) best = i;
    if (best === this.stableLabelIndex) {
      this.stableCount += 1;
    } else {
      this.stableLabelIndex = best;
      this.stableCount = 1;
    }
    return { smoothed, bestIndex: best, stableCount: this.stableCount };
  }
}
