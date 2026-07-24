"""Prepare un petit jeu externe A-Z issu de captures d'une meme video."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import string
from dataclasses import asdict, dataclass
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

from ml.extract_landmarks import DYNAMIC_LETTERS, draw_landmarks, normalize_hand_shape


DATASET_ID = "validation_external_video_001"


@dataclass(frozen=True)
class ValidationRecord:
    dataset_id: str
    label: str
    source_file: str
    source_sha256: str
    source_width: int
    source_height: int
    normalized_file: str
    hand_crop_file: str
    detected: bool
    handedness: str
    handedness_score: float
    bbox_x_min: float
    bbox_y_min: float
    bbox_x_max: float
    bbox_y_max: float
    evaluation_policy: str
    provenance: str
    license_status: str
    publishable: bool


def ordered_source_files(source_dir: Path) -> list[Path]:
    """Retourne les 26 sources suivant la convention explicite A.png a Z.png."""
    expected = [source_dir / f"{label}.png" for label in string.ascii_uppercase]
    missing = [path.name for path in expected if not path.exists()]
    if missing:
        raise FileNotFoundError(f"Captures absentes: {missing}")
    actual = {path.name for path in source_dir.glob("*.png")}
    unexpected = sorted(actual.difference(path.name for path in expected))
    if unexpected:
        raise ValueError(f"Captures PNG inattendues: {unexpected}")
    return expected


def composite_rgba(image: np.ndarray, background: int = 245) -> np.ndarray:
    """Supprime l'alpha sur un fond neutre et retourne du BGR 8 bits."""
    if image.ndim == 2:
        return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    if image.shape[2] == 3:
        return image
    color = image[:, :, :3].astype(np.float32)
    alpha = image[:, :, 3:4].astype(np.float32) / 255.0
    return np.clip(color * alpha + background * (1.0 - alpha), 0, 255).astype(np.uint8)


def letterbox_square(image: np.ndarray, size: int = 768, background: int = 245) -> np.ndarray:
    """Redimensionne sans deformation et complete en carre."""
    height, width = image.shape[:2]
    scale = min(size / width, size / height)
    resized = cv2.resize(
        image,
        (max(1, round(width * scale)), max(1, round(height * scale))),
        interpolation=cv2.INTER_AREA,
    )
    canvas = np.full((size, size, 3), background, dtype=np.uint8)
    y = (size - resized.shape[0]) // 2
    x = (size - resized.shape[1]) // 2
    canvas[y:y + resized.shape[0], x:x + resized.shape[1]] = resized
    return canvas


def hand_bbox(landmarks: np.ndarray, margin: float = 0.35) -> np.ndarray:
    """Calcule une boite carree normalisee autour des 21 points."""
    x_min, y_min = landmarks[:, :2].min(axis=0)
    x_max, y_max = landmarks[:, :2].max(axis=0)
    center_x, center_y = (x_min + x_max) / 2, (y_min + y_max) / 2
    side = max(x_max - x_min, y_max - y_min) * (1.0 + 2.0 * margin)
    side = max(side, 0.12)
    return np.array(
        [
            max(0.0, center_x - side / 2),
            max(0.0, center_y - side / 2),
            min(1.0, center_x + side / 2),
            min(1.0, center_y + side / 2),
        ],
        dtype=np.float32,
    )


def crop_bbox(image: np.ndarray, bbox: np.ndarray, size: int = 256) -> np.ndarray:
    height, width = image.shape[:2]
    x0, y0, x1, y1 = bbox
    crop = image[
        int(y0 * height):max(int(y0 * height) + 1, int(np.ceil(y1 * height))),
        int(x0 * width):max(int(x0 * width) + 1, int(np.ceil(x1 * width))),
    ]
    return letterbox_square(crop, size=size)


def build_contact_sheet(images: list[np.ndarray], labels: list[str], path: Path) -> None:
    cell_size, columns = 256, 6
    rows = int(np.ceil(len(images) / columns))
    sheet = np.full((rows * cell_size, columns * cell_size, 3), 245, dtype=np.uint8)
    for index, (image, label) in enumerate(zip(images, labels, strict=True)):
        cell = cv2.resize(image, (cell_size, cell_size))
        cv2.putText(cell, label, (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (20, 20, 20), 2)
        row, column = divmod(index, columns)
        sheet[row * cell_size:(row + 1) * cell_size, column * cell_size:(column + 1) * cell_size] = cell
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(path), sheet)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path, default=Path("Data_val"))
    parser.add_argument("--output-dir", type=Path, default=Path("Data/validation") / DATASET_ID)
    parser.add_argument("--feature-file", type=Path, default=Path("Data/features") / f"{DATASET_ID}.npz")
    parser.add_argument("--manifest", type=Path, default=Path("Data/manifests") / f"{DATASET_ID}.csv")
    parser.add_argument("--summary", type=Path, default=Path("Data/manifests") / f"{DATASET_ID}.json")
    parser.add_argument("--qa", type=Path, default=Path("Data/qa") / f"{DATASET_ID}-contact.jpg")
    parser.add_argument(
        "--qa-crops",
        type=Path,
        default=Path("Data/qa") / f"{DATASET_ID}-crops.jpg",
    )
    parser.add_argument("--model", type=Path, default=Path("models/mediapipe/hand_landmarker.task"))
    args = parser.parse_args()

    sources = ordered_source_files(args.source_dir)
    image_dir = args.output_dir / "images"
    crop_dir = args.output_dir / "hand_crops"
    image_dir.mkdir(parents=True, exist_ok=True)
    crop_dir.mkdir(parents=True, exist_ok=True)

    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(args.model)),
        running_mode=mp.tasks.vision.RunningMode.IMAGE,
        num_hands=1,
        min_hand_detection_confidence=0.30,
        min_hand_presence_confidence=0.30,
    )

    labels = list(string.ascii_uppercase)
    image_landmarks = np.full((26, 21, 3), np.nan, dtype=np.float32)
    world_landmarks = np.full((26, 21, 3), np.nan, dtype=np.float32)
    bboxes = np.full((26, 4), np.nan, dtype=np.float32)
    detected = np.zeros(26, dtype=bool)
    handedness = np.full(26, "", dtype="<U8")
    scores = np.full(26, np.nan, dtype=np.float32)
    records: list[ValidationRecord] = []
    qa_images: list[np.ndarray] = []
    qa_crops: list[np.ndarray] = []

    with mp.tasks.vision.HandLandmarker.create_from_options(options) as landmarker:
        for index, (label, source) in enumerate(zip(labels, sources, strict=True)):
            raw = cv2.imread(str(source), cv2.IMREAD_UNCHANGED)
            if raw is None:
                raise RuntimeError(f"Image illisible: {source}")
            source_height, source_width = raw.shape[:2]
            normalized = letterbox_square(composite_rgba(raw))
            normalized_path = image_dir / f"{label}.jpg"
            cv2.imwrite(str(normalized_path), normalized, [cv2.IMWRITE_JPEG_QUALITY, 95])

            rgb = cv2.cvtColor(normalized, cv2.COLOR_BGR2RGB)
            result = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
            crop_relative = ""
            bbox = np.full(4, np.nan, dtype=np.float32)
            hand_name, hand_score = "", np.nan
            qa_image = normalized.copy()
            qa_crop = np.full((256, 256, 3), 245, dtype=np.uint8)
            if result.hand_landmarks:
                hand = np.asarray(
                    [[point.x, point.y, point.z] for point in result.hand_landmarks[0]],
                    dtype=np.float32,
                )
                world = np.asarray(
                    [[point.x, point.y, point.z] for point in result.hand_world_landmarks[0]],
                    dtype=np.float32,
                )
                category = result.handedness[0][0]
                bbox = hand_bbox(hand)
                crop = crop_bbox(normalized, bbox)
                crop_path = crop_dir / f"{label}.jpg"
                cv2.imwrite(str(crop_path), crop, [cv2.IMWRITE_JPEG_QUALITY, 96])
                qa_crop = crop
                crop_relative = str(crop_path.relative_to(args.output_dir)).replace("\\", "/")
                image_landmarks[index] = hand
                world_landmarks[index] = world
                bboxes[index] = bbox
                detected[index] = True
                hand_name = category.category_name
                hand_score = float(category.score)
                handedness[index] = hand_name
                scores[index] = hand_score
                qa_image = draw_landmarks(normalized, hand, label)
            qa_images.append(qa_image)
            qa_crops.append(qa_crop)

            policy = "snapshot_only_dynamic_excluded" if label in DYNAMIC_LETTERS else "external_static_sanity"
            records.append(
                ValidationRecord(
                    dataset_id=DATASET_ID,
                    label=label,
                    source_file=source.name,
                    source_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                    source_width=source_width,
                    source_height=source_height,
                    normalized_file=f"images/{label}.jpg",
                    hand_crop_file=crop_relative,
                    detected=bool(detected[index]),
                    handedness=hand_name,
                    handedness_score=round(hand_score, 6) if np.isfinite(hand_score) else 0.0,
                    bbox_x_min=round(float(bbox[0]), 6) if np.isfinite(bbox[0]) else 0.0,
                    bbox_y_min=round(float(bbox[1]), 6) if np.isfinite(bbox[1]) else 0.0,
                    bbox_x_max=round(float(bbox[2]), 6) if np.isfinite(bbox[2]) else 0.0,
                    bbox_y_max=round(float(bbox[3]), 6) if np.isfinite(bbox[3]) else 0.0,
                    evaluation_policy=policy,
                    provenance="user_provided_screenshots_from_single_external_video",
                    license_status="unknown",
                    publishable=False,
                )
            )

    hand_shape = normalize_hand_shape(image_landmarks, detected)
    args.feature_file.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        args.feature_file,
        schema_version=np.array("1.0"),
        dataset_id=np.array(DATASET_ID),
        labels=np.asarray(labels),
        detected=detected,
        temporal_eligible=np.asarray([label not in DYNAMIC_LETTERS for label in labels]),
        image_landmarks=image_landmarks,
        world_landmarks=world_landmarks,
        hand_shape=hand_shape,
        bbox=bboxes,
        handedness=handedness,
        handedness_score=scores,
    )

    args.manifest.parent.mkdir(parents=True, exist_ok=True)
    with args.manifest.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(asdict(records[0]).keys()))
        writer.writeheader()
        writer.writerows(asdict(record) for record in records)

    summary = {
        "schema_version": "1.0",
        "dataset_id": DATASET_ID,
        "grain": "one screenshot per letter from one external signer and one video",
        "images": 26,
        "detected": int(detected.sum()),
        "detection_rate": round(float(detected.mean()), 6),
        "missed_labels": [label for label, value in zip(labels, detected, strict=True) if not value],
        "static_sanity_labels": [label for label in labels if label not in DYNAMIC_LETTERS],
        "dynamic_snapshot_excluded": sorted(DYNAMIC_LETTERS),
        "intended_use": "local external-signer sanity check only",
        "training_allowed": False,
        "license_status": "unknown",
        "publishable": False,
    }
    args.summary.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    build_contact_sheet(qa_images, labels, args.qa)
    build_contact_sheet(qa_crops, labels, args.qa_crops)
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
