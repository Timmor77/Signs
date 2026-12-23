"""Exporte les points de la main de toutes les videos, pour mesurer J, P et Z.

La lecture des lettres en mouvement tourne dans le navigateur : on la mesure
donc avec son propre code (apps/web/scripts/evaluate-motion.mjs), nourri par ce
fichier. Les lettres fixes servent a compter les fausses alertes.

    python -m ml.export_motion_sequences
    node apps/web/scripts/evaluate-motion.mjs Data/features/motion_sequences.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from ml.extract_landmarks import DYNAMIC_LETTERS, load_repetition_bounds

SESSIONS = ("session_001", "session_002_outdoor", "session_003_signer_b")
ASPECT = 720 / 1280


def pack(frames: np.ndarray) -> list[list[list[float]] | None]:
    """Arrondit les points ; une image sans main devient None."""
    return [np.round(frame, 4).tolist() if np.isfinite(frame).all() else None for frame in frames]


def detect(video: Path, model: Path) -> tuple[np.ndarray, np.ndarray, float]:
    """Suit la main dans un clip, avec les seuils du navigateur (engine.js)."""
    import cv2
    import mediapipe as mp

    vision = mp.tasks.vision
    options = vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=1,
        min_hand_detection_confidence=0.3,
        min_hand_presence_confidence=0.3,
        min_tracking_confidence=0.3,
    )
    capture = cv2.VideoCapture(str(video))
    if not capture.isOpened():
        raise RuntimeError(f"Impossible d'ouvrir {video}")
    fps = float(capture.get(cv2.CAP_PROP_FPS))
    image, world = [], []
    missing = np.full((21, 3), np.nan)
    with vision.HandLandmarker.create_from_options(options) as landmarker:
        while True:
            ok, frame = capture.read()
            if not ok:
                break
            rgb = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            result = landmarker.detect_for_video(rgb, round(len(image) * 1000 / fps))
            found = bool(result.hand_landmarks)
            image.append([[p.x, p.y, p.z] for p in result.hand_landmarks[0]] if found else missing)
            world.append([[p.x, p.y, p.z] for p in result.hand_world_landmarks[0]] if found else missing)
    capture.release()
    return np.asarray(image), np.asarray(world), fps


def export_session(data: Path, session: str, model: Path) -> list[dict]:
    bounds = load_repetition_bounds(data / "manifests" / f"{session}_repetitions.csv")
    sequences = []
    for letter in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        features = data / "features" / session / f"{letter}.npz"
        if features.exists():
            with np.load(features) as archive:
                image, world, fps = archive["image_landmarks"], archive["world_landmarks"], float(archive["fps"])
        else:
            # Session 003 : extraite pour le seul modele statique, sans J, P ni Z.
            image, world, fps = detect(data / "processed" / session / f"{letter}.mp4", model)
        sequences.append({
            "session": session,
            "letter": letter,
            "fps": fps,
            "aspect": ASPECT,
            "bounds": bounds[letter].tolist() if letter in DYNAMIC_LETTERS else [],
            "image": pack(image),
            "world": pack(world),
        })
    return sequences


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("Data"))
    parser.add_argument("--model", type=Path, default=Path("models/mediapipe/hand_landmarker.task"))
    parser.add_argument("--output", type=Path, default=Path("Data/features/motion_sequences.json"))
    args = parser.parse_args()
    sequences = [sequence for session in SESSIONS for sequence in export_session(args.data, session, args.model)]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(sequences), encoding="utf-8")
    print(f"{len(sequences)} videos, {sum(len(s['image']) for s in sequences)} images -> {args.output}")


if __name__ == "__main__":
    main()
