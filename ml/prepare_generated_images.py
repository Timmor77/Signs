"""Prepare les images synthetiques et conserve leur generateur dans la provenance."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

from ml.extract_landmarks import draw_landmarks, normalize_hand_shape
from ml.prepare_validation_images import (
    build_contact_sheet,
    composite_rgba,
    crop_bbox,
    hand_bbox,
    letterbox_square,
)


DATASET_ID = "generated_static_v2"
ALLOWED_LABELS = {"F", "R", "T", "V", "X", "Y"}


def generator_from_filename(path: Path) -> str:
    """Les exports ChatGPT sont explicites; les autres viennent de Gemini."""
    return "chatgpt" if "chatgpt" in path.name.casefold() else "gemini"


def source_images(root: Path) -> list[tuple[str, Path]]:
    rows: list[tuple[str, Path]] = []
    for label_dir in sorted(path for path in root.iterdir() if path.is_dir()):
        label = label_dir.name.upper()
        if label not in ALLOWED_LABELS:
            raise ValueError(f"Dossier de label inattendu: {label_dir}")
        files = sorted(
            path
            for path in label_dir.iterdir()
            if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png"}
        )
        rows.extend((label, path) for path in files)
    if not rows:
        raise FileNotFoundError(f"Aucune image dans {root}")
    return rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", type=Path, default=Path("Data_generated"))
    parser.add_argument("--output-dir", type=Path, default=Path("Data/generated") / DATASET_ID)
    parser.add_argument("--feature-file", type=Path, default=Path("Data/features") / f"{DATASET_ID}.npz")
    parser.add_argument("--manifest", type=Path, default=Path("Data/manifests") / f"{DATASET_ID}.csv")
    parser.add_argument("--summary", type=Path, default=Path("Data/manifests") / f"{DATASET_ID}.json")
    parser.add_argument("--qa", type=Path, default=Path("Data/qa") / f"{DATASET_ID}-contact.jpg")
    parser.add_argument("--model", type=Path, default=Path("models/mediapipe/hand_landmarker.task"))
    args = parser.parse_args()

    sources = source_images(args.source_dir)
    image_dir = args.output_dir / "images"
    crop_dir = args.output_dir / "hand_crops"
    image_dir.mkdir(parents=True, exist_ok=True)
    crop_dir.mkdir(parents=True, exist_ok=True)
    count = len(sources)
    image_landmarks = np.full((count, 21, 3), np.nan, np.float32)
    world_landmarks = np.full((count, 21, 3), np.nan, np.float32)
    detected = np.zeros(count, dtype=bool)
    labels = np.asarray([label for label, _ in sources])
    generators = np.asarray([generator_from_filename(path) for _, path in sources])
    sample_ids: list[str] = []
    records: list[dict[str, object]] = []
    qa_images: list[np.ndarray] = []

    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(args.model)),
        running_mode=mp.tasks.vision.RunningMode.IMAGE,
        num_hands=1,
        min_hand_detection_confidence=0.30,
        min_hand_presence_confidence=0.30,
    )
    counters = {label: 0 for label in ALLOWED_LABELS}
    with mp.tasks.vision.HandLandmarker.create_from_options(options) as landmarker:
        for index, (label, source) in enumerate(sources):
            generator = generators[index]
            counters[label] += 1
            sample_id = f"{label}_{generator}_{counters[label]:03d}"
            sample_ids.append(sample_id)
            # imread echoue sous Windows sur certains noms Unicode (notamment `…`).
            raw = cv2.imdecode(np.frombuffer(source.read_bytes(), dtype=np.uint8), cv2.IMREAD_UNCHANGED)
            if raw is None:
                raise RuntimeError(f"Image illisible: {source}")
            normalized = letterbox_square(composite_rgba(raw))
            normalized_path = image_dir / f"{sample_id}.jpg"
            cv2.imwrite(str(normalized_path), normalized, [cv2.IMWRITE_JPEG_QUALITY, 95])
            rgb = cv2.cvtColor(normalized, cv2.COLOR_BGR2RGB)
            result = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
            qa = normalized.copy()
            handedness = ""
            score = 0.0
            crop_path = ""
            if result.hand_landmarks:
                hand = np.asarray([[p.x, p.y, p.z] for p in result.hand_landmarks[0]], np.float32)
                world = np.asarray([[p.x, p.y, p.z] for p in result.hand_world_landmarks[0]], np.float32)
                category = result.handedness[0][0]
                image_landmarks[index] = hand
                world_landmarks[index] = world
                detected[index] = True
                handedness = category.category_name
                score = float(category.score)
                crop = crop_bbox(normalized, hand_bbox(hand))
                crop_file = crop_dir / f"{sample_id}.jpg"
                cv2.imwrite(str(crop_file), crop, [cv2.IMWRITE_JPEG_QUALITY, 96])
                crop_path = str(crop_file.relative_to(args.output_dir)).replace("\\", "/")
                qa = draw_landmarks(normalized, hand, sample_id)
            qa_images.append(qa)
            records.append({
                "dataset_id": DATASET_ID,
                "sample_id": sample_id,
                "label": label,
                "source_file": str(source.relative_to(args.source_dir)).replace("\\", "/"),
                "source_sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
                "detected": bool(detected[index]),
                "handedness": handedness,
                "handedness_score": round(score, 6),
                "normalized_file": f"images/{sample_id}.jpg",
                "hand_crop_file": crop_path,
                "generator": generator,
                "provenance": "synthetic_from_user_supplied_reference",
                "possible_validation_reference_leakage": True,
                "training_allowed": True,
                "evaluation_allowed": False,
                "publishable": False,
                "visual_review": "accepted_before_landmark_qa",
            })

    hand_shape = normalize_hand_shape(image_landmarks, detected)
    args.feature_file.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        args.feature_file,
        schema_version=np.array("1.0"),
        dataset_id=np.array(DATASET_ID),
        sample_ids=np.asarray(sample_ids),
        labels=labels,
        generators=generators,
        detected=detected,
        image_landmarks=image_landmarks,
        world_landmarks=world_landmarks,
        hand_shape=hand_shape,
    )
    args.manifest.parent.mkdir(parents=True, exist_ok=True)
    with args.manifest.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(records[0]))
        writer.writeheader()
        writer.writerows(records)
    summary = {
        "schema_version": "1.0",
        "dataset_id": DATASET_ID,
        "images": count,
        "labels": {label: int(np.sum(labels == label)) for label in sorted(ALLOWED_LABELS)},
        "generators": {
            generator: int(np.sum(generators == generator))
            for generator in sorted(set(generators))
        },
        "detected": int(detected.sum()),
        "missed": [sample_ids[i] for i in np.flatnonzero(~detected)],
        "training_allowed": True,
        "evaluation_allowed": False,
        "possible_validation_reference_leakage": True,
        "publishable": False,
    }
    args.summary.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    build_contact_sheet(qa_images, sample_ids, args.qa)
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
