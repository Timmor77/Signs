// Logique pure de la reconnaissance statique.
// Reference : ml/extract_landmarks.py (normalize_hand_shape) et
// ml/static_dataset.py (encode_hand_shapes). Le contrat d'entree du modele est
// decrit dans public/models/static-alphabet.manifest.json.

export const STATIC_LABELS = "ABCDEFGHIKLMNOQRSTUVWXY".split("");
export const DYNAMIC_LETTERS = ["J", "P", "Z"];
export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
export const isDynamic = (letter) => DYNAMIC_LETTERS.includes(letter);

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

// Proportions sous lesquelles le modele lit la main.
//
// MediaPipe divise x par la largeur de l'image et y par sa hauteur : la meme
// main donne des coordonnees differentes selon le format de la camera. Le
// modele a appris sur des videos en portrait (720 x 1280) ; une webcam en
// paysage lui montrait donc une main trois fois trop etroite. On repasse par
// des proportions reelles, puis on applique toujours le meme etirement.
//
// 4/3 est le centre du plateau mesure entre 1 et 16/9 sur trois sources
// independantes (reports/web_inference_v15/REPORT.md) : 63-70 % de bonnes
// lettres avec une webcam 16:9 brute, 83-100 % une fois corrigee.
export const INPUT_STRETCH = 4 / 3;

// Centre au poignet, normalise par la taille 2D de la paume, aplatit en
// 63 coordonnees + 21 indicateurs de presence (84 valeurs).
// `aspect` est le rapport largeur / hauteur de l'image analysee.
export function encodeHandShape(landmarks, aspect) {
  if (!landmarks || landmarks.length !== 21 || !(aspect > 0)) return null;
  const wrist = landmarks[0];
  const wide = aspect * INPUT_STRETCH;
  const palm = Math.hypot((landmarks[9].x - wrist.x) * wide, landmarks[9].y - wrist.y);
  if (!Number.isFinite(palm) || palm < 1e-6) return null;
  const features = new Float32Array(84);
  for (let i = 0; i < 21; i += 1) {
    const point = landmarks[i];
    features[i * 3] = ((point.x - wrist.x) * wide) / palm;
    features[i * 3 + 1] = (point.y - wrist.y) / palm;
    // MediaPipe exprime z a la meme echelle que x.
    features[i * 3 + 2] = ((point.z - wrist.z) * wide) / palm;
    features[63 + i] = 1;
  }
  return features;
}

export function topK(probabilities, k = 3) {
  return STATIC_LABELS
    .map((label, index) => ({ label, probability: probabilities[index] }))
    .sort((a, b) => b.probability - a.probability)
    .slice(0, k);
}

// Moyenne glissante des probabilites.
// L'agregation temporelle est le stabilisateur le plus efficace mesure
// (rapports V7 a V11). Tout est compte en millisecondes et non en images : a
// 60 images par seconde comme a 12, l'eleve tient la pose aussi longtemps.
export class PredictionSmoother {
  constructor({ windowMs = 320, gapMs = 280 } = {}) {
    this.windowMs = windowMs;
    // Une image sans main (flou, doigt masque) ne doit pas tout remettre a
    // zero : on garde l'historique tant que l'absence reste breve.
    this.gapMs = gapMs;
    this.reset();
  }

  reset() {
    this.frames = [];
    this.label = null;
    this.since = 0;
    this.last = 0;
  }

  push(probabilities, now) {
    if (this.frames.length && now - this.last > this.gapMs) this.reset();
    this.last = now;
    this.frames.push({ probabilities, now });
    while (now - this.frames[0].now > this.windowMs) this.frames.shift();
    const smoothed = new Float64Array(probabilities.length);
    for (const frame of this.frames) {
      for (let i = 0; i < smoothed.length; i += 1) smoothed[i] += frame.probabilities[i] / this.frames.length;
    }
    let best = 0;
    for (let i = 1; i < smoothed.length; i += 1) if (smoothed[i] > smoothed[best]) best = i;
    const label = STATIC_LABELS[best];
    if (label !== this.label) {
      this.label = label;
      this.since = now;
    }
    return { smoothed, label, confidence: smoothed[best], heldMs: now - this.since };
  }

  // Vrai si la main vient de disparaitre depuis trop longtemps pour l'ignorer.
  isGone(now) {
    return !this.frames.length || now - this.last > this.gapMs;
  }
}
