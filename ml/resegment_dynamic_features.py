"""Applique des bornes revues aux features dynamiques sans refaire MediaPipe."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np

from ml.extract_landmarks import (
    DYNAMIC_LETTERS,
    build_repetition_masks,
    compute_repetition_wrist_trajectory,
    load_repetition_bounds,
    validate_feature_archive,
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--feature-dir", type=Path, required=True)
    parser.add_argument("--repetitions", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--summary", type=Path, required=True)
    args = parser.parse_args()
    bounds_by_label = load_repetition_bounds(args.repetitions)

    training_frames: dict[str, int] = {}
    for label in sorted(DYNAMIC_LETTERS):
        path = args.feature_dir / f"{label}.npz"
        with np.load(path) as archive:
            payload = {key: archive[key] for key in archive.files}
        valid = payload["valid"]
        bounds = bounds_by_label[label]
        repetition_id, repetition_mask = build_repetition_masks(len(valid), bounds)
        training_mask = repetition_mask & valid
        payload.update(
            repetition_bounds=bounds,
            repetition_count=np.array(len(bounds), dtype=np.int16),
            repetition_id=repetition_id,
            training_mask=training_mask,
            repetition_wrist_trajectory=compute_repetition_wrist_trajectory(
                payload["image_landmarks_filled"], valid, bounds
            ),
        )
        np.savez_compressed(path, **payload)
        validate_feature_archive(path)
        training_frames[label] = int(training_mask.sum())

    with args.report.open(newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
        fieldnames = list(rows[0])
    for row in rows:
        label = row["label"]
        if label in DYNAMIC_LETTERS:
            row["repetitions"] = str(len(bounds_by_label[label]))
            row["training_frames"] = str(training_frames[label])
    with args.report.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    summary = json.loads(args.summary.read_text(encoding="utf-8"))
    summary["dynamic_repetitions"] = {
        label: len(bounds_by_label[label]) for label in sorted(DYNAMIC_LETTERS)
    }
    summary["dynamic_segmentation_review"] = "agent_visual_review"
    args.summary.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"repetitions": summary["dynamic_repetitions"], "training_frames": training_frames}, indent=2))


if __name__ == "__main__":
    main()
