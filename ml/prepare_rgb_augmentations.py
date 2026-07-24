"""Genere des crops de main et des variantes photometriques locales pour le RGB."""

from __future__ import annotations

import argparse
import csv
import hashlib
from pathlib import Path

import cv2
import numpy as np

from ml.static_dataset import STATIC_LABELS, select_diverse_indices


PROFILES = ("original", "low_light", "warm", "tone_light", "tone_deep", "cool")


def crop_square(frame: np.ndarray, points: np.ndarray, margin: float = 0.35) -> tuple[np.ndarray, np.ndarray]:
    height, width = frame.shape[:2]
    xy = points[:, :2] * np.array([width, height], dtype=np.float32)
    minimum = xy.min(axis=0)
    maximum = xy.max(axis=0)
    center = (minimum + maximum) / 2
    side = max(float((maximum - minimum).max()) * (1 + 2 * margin), 32.0)
    x0 = max(0, int(round(center[0] - side / 2)))
    y0 = max(0, int(round(center[1] - side / 2)))
    x1 = min(width, int(round(center[0] + side / 2)))
    y1 = min(height, int(round(center[1] + side / 2)))
    crop = frame[y0:y1, x0:x1]
    local = xy - np.array([x0, y0], dtype=np.float32)
    return crop, local


def hand_mask(shape: tuple[int, int], points: np.ndarray) -> np.ndarray:
    mask = np.zeros(shape, dtype=np.uint8)
    hull = cv2.convexHull(np.round(points).astype(np.int32))
    cv2.fillConvexPoly(mask, hull, 255)
    radius = max(5, int(min(shape) * 0.09))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (radius * 2 + 1, radius * 2 + 1))
    mask = cv2.dilate(mask, kernel)
    return cv2.GaussianBlur(mask, (0, 0), sigmaX=max(2.0, radius / 2)).astype(np.float32) / 255.0


def apply_profile(image: np.ndarray, mask: np.ndarray, profile: str) -> np.ndarray:
    base = image.astype(np.float32) / 255.0
    if profile == "original":
        transformed = base
        blend = np.ones_like(mask)
    elif profile == "low_light":
        transformed = np.clip(base ** 1.25 * 0.72, 0, 1)
        blend = np.ones_like(mask)
    elif profile == "warm":
        transformed = np.clip(base * np.array([0.90, 1.02, 1.13], dtype=np.float32), 0, 1)
        blend = np.ones_like(mask)
    elif profile == "cool":
        transformed = np.clip(base * np.array([1.12, 1.02, 0.92], dtype=np.float32), 0, 1)
        blend = np.ones_like(mask)
    else:
        lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB).astype(np.float32)
        if profile == "tone_light":
            lab[..., 0] = np.clip(lab[..., 0] * 1.18 + 8, 0, 255)
            lab[..., 1] = np.clip(lab[..., 1] - 2, 0, 255)
            lab[..., 2] = np.clip(lab[..., 2] + 5, 0, 255)
        elif profile == "tone_deep":
            lab[..., 0] = np.clip(lab[..., 0] * 0.64 - 2, 0, 255)
            lab[..., 1] = np.clip(lab[..., 1] + 7, 0, 255)
            lab[..., 2] = np.clip(lab[..., 2] + 12, 0, 255)
        else:
            raise ValueError(profile)
        transformed = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32) / 255.0
        blend = mask
    alpha = blend[..., None]
    return np.round(np.clip(base * (1 - alpha) + transformed * alpha, 0, 1) * 255).astype(np.uint8)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--video-dir", type=Path, default=Path("Data/processed/session_001"))
    parser.add_argument("--feature-dir", type=Path, default=Path("Data/features/session_001"))
    parser.add_argument("--output-dir", type=Path, default=Path("Data/augmented/static_rgb_v1"))
    parser.add_argument("--manifest", type=Path, default=Path("Data/manifests/static_rgb_v1.csv"))
    parser.add_argument("--frames-per-class", type=int, default=32)
    parser.add_argument("--dataset-id", default="static_rgb_v1")
    parser.add_argument("--source-dataset-id", default="real_session_001")
    parser.add_argument("--session-id", default="session_001")
    parser.add_argument("--subject-id", default="subject_001")
    parser.add_argument(
        "--usage",
        choices=("train", "evaluation_quarantine"),
        default="train",
        help="Les derives d'une session tenue a l'ecart ne doivent jamais entrer au train.",
    )
    args = parser.parse_args()

    rows: list[dict[str, object]] = []
    for label in STATIC_LABELS:
        with np.load(args.feature_dir / f"{label}.npz") as data:
            stable = data["stable_mask"] & data["valid"]
            indices = np.flatnonzero(stable)
            shapes = data["hand_shape"][indices]
            landmarks = data["image_landmarks_filled"]
        chosen = indices[select_diverse_indices(shapes, args.frames_per_class)]
        wanted = {int(value) for value in chosen}
        capture = cv2.VideoCapture(str(args.video_dir / f"{label}.mp4"))
        frame_index = 0
        while True:
            ok, frame = capture.read()
            if not ok:
                break
            if frame_index in wanted:
                crop, local_points = crop_square(frame, landmarks[frame_index])
                mask = hand_mask(crop.shape[:2], local_points)
                crop = cv2.resize(crop, (224, 224), interpolation=cv2.INTER_AREA)
                mask = cv2.resize(mask, (224, 224), interpolation=cv2.INTER_LINEAR)
                label_dir = args.output_dir / label
                label_dir.mkdir(parents=True, exist_ok=True)
                for profile in PROFILES:
                    output = label_dir / f"frame_{frame_index:04d}__{profile}.jpg"
                    encoded = apply_profile(crop, mask, profile)
                    if not cv2.imwrite(str(output), encoded, [cv2.IMWRITE_JPEG_QUALITY, 92]):
                        raise RuntimeError(f"Ecriture impossible: {output}")
                    rows.append({
                        "sample_id": f"{args.session_id}_{label}_{frame_index:04d}_{profile}",
                        "dataset_id": args.dataset_id,
                        "source_dataset_id": args.source_dataset_id,
                        "subject_id": args.subject_id,
                        "session_id": args.session_id,
                        "label": label,
                        "frame_index": frame_index,
                        "profile": profile,
                        "path": output.as_posix(),
                        "sha256": sha256(output),
                        "derivation": "rgb_crop_photometric_augmentation_v1",
                        "usage": args.usage,
                        "training_allowed": args.usage == "train",
                        "evaluation_allowed": False,
                        "synthetic_skin_tone": profile in {"tone_light", "tone_deep"},
                    })
            frame_index += 1
        capture.release()
        if len(wanted) != sum(row["label"] == label and row["profile"] == "original" for row in rows):
            raise RuntimeError(f"Frames RGB manquantes pour {label}")

    args.manifest.parent.mkdir(parents=True, exist_ok=True)
    with args.manifest.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(f"{len(rows)} images generees; manifeste: {args.manifest}")


if __name__ == "__main__":
    main()
