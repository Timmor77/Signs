"""Extrait les points MediaPipe des photos de reference de l'alphabet.

Les 26 photos de Clairette (Wikimedia Commons, CC BY-SA) illustrent deja
l'application. Une troisieme personne y signe tout l'alphabet, et elle n'est
jamais entree a l'entrainement : c'est donc aussi un petit controle independant
du modele, sans nouvelle collecte.

La sortie sert de jeu fixe aux tests web (coach, encodage) et au script
`apps/web/scripts/evaluate-inference.mjs`. Aucune donnee privee n'y figure.

    uv run --group ml python -m ml.extract_reference_hands
"""

from __future__ import annotations

import json
import string
from pathlib import Path

import cv2
import mediapipe as mp
from mediapipe.tasks import python as mp_tasks
from mediapipe.tasks.python import vision

PHOTOS = Path("apps/web/public/alphabet")
OUTPUT = Path("apps/web/tests/fixtures/reference-hands.json")
MODEL = Path("models/mediapipe/hand_landmarker.task")
# Les photos font 200 x 150 : le detecteur de paume prefere une image plus grande.
UPSCALE = 3


def rounded(points: list) -> list[list[float]]:
    return [[round(point.x, 5), round(point.y, 5), round(point.z, 5)] for point in points]


def main() -> None:
    options = vision.HandLandmarkerOptions(
        base_options=mp_tasks.BaseOptions(model_asset_path=str(MODEL)),
        num_hands=1,
        min_hand_detection_confidence=0.2,
        min_hand_presence_confidence=0.2,
    )
    hands = {}
    with vision.HandLandmarker.create_from_options(options) as landmarker:
        for letter in string.ascii_uppercase:
            image = cv2.imread(str(PHOTOS / f"{letter.lower()}.jpg"))
            height, width = image.shape[:2]
            image = cv2.resize(image, (width * UPSCALE, height * UPSCALE), interpolation=cv2.INTER_CUBIC)
            rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            result = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
            if not result.hand_landmarks:
                print(f"{letter}: aucune main detectee")
                continue
            hands[letter] = {
                "aspect": round(width / height, 5),
                "handedness": result.handedness[0][0].category_name,
                "image": rounded(result.hand_landmarks[0]),
                "world": rounded(result.hand_world_landmarks[0]),
            }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        json.dumps({
            "note": "Points MediaPipe des photos de Clairette, Wikimedia Commons, CC BY-SA. Genere par ml/extract_reference_hands.py.",
            "hands": hands,
        }, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(f"{len(hands)} mains dans {OUTPUT}")


if __name__ == "__main__":
    main()
