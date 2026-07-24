"""Evalue un classifieur statique par session, avec une prediction par video."""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import onnxruntime as ort

from ml.static_dataset import STATIC_LABELS, encode_hand_shapes, select_diverse_indices
from ml.train_static_baselines import evaluate_probabilities, save_confusion_matrix


def load_session_features(feature_dir: Path, samples_per_class: int) -> tuple[dict[str, np.ndarray], dict[str, int]]:
    features: dict[str, np.ndarray] = {}
    counts: dict[str, int] = {}
    for label in STATIC_LABELS:
        with np.load(feature_dir / f"{label}.npz") as archive:
            allowed = archive["stable_mask"] & archive["valid"]
            allowed &= np.isfinite(archive["hand_shape"]).all(axis=(1, 2))
            shapes = archive["hand_shape"][allowed].astype(np.float32)
        if not len(shapes):
            raise ValueError(f"Aucune frame stable pour {label}")
        selected = select_diverse_indices(shapes, samples_per_class)
        features[label] = encode_hand_shapes(shapes[selected])
        counts[label] = len(selected)
    return features, counts


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--feature-dir", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    session_features, frame_counts = load_session_features(
        args.feature_dir, int(config["samples_per_class"])
    )
    true_labels = np.asarray(STATIC_LABELS)
    metrics: list[dict[str, object]] = []
    predictions: list[dict[str, object]] = []
    parity: dict[str, dict[str, object]] = {}

    for name, paths in config["models"].items():
        model = joblib.load(paths["joblib"])
        classes = model.classes_.astype(str)
        if tuple(classes) != STATIC_LABELS:
            raise ValueError(f"Classes inattendues pour {name}")
        aggregated: list[np.ndarray] = []
        all_features: list[np.ndarray] = []
        for label in STATIC_LABELS:
            values = session_features[label]
            aggregated.append(model.predict_proba(values).mean(axis=0))
            all_features.append(values)
        probabilities = np.asarray(aggregated, dtype=np.float32)
        model_metrics, model_predictions = evaluate_probabilities(
            name, probabilities, true_labels, classes
        )
        model_metrics["aggregation"] = "mean_probability_per_letter_video"
        metrics.append(model_metrics)
        for row in model_predictions:
            row["dataset_id"] = config["dataset_id"]
            row["session_id"] = config["session_id"]
            row["selected_frames"] = frame_counts[str(row["true_label"])]
            predictions.append(row)

        runtime = ort.InferenceSession(paths["onnx"], providers=["CPUExecutionProvider"])
        input_name = runtime.get_inputs()[0].name
        concatenated = np.concatenate(all_features).astype(np.float32)
        outputs = runtime.run(None, {input_name: concatenated})
        sklearn_probabilities = model.predict_proba(concatenated)
        parity[name] = {
            "max_probability_error": float(
                np.max(np.abs(np.asarray(outputs[1]) - sklearn_probabilities))
            ),
            "labels_equal": bool(
                np.array_equal(np.asarray(outputs[0]).astype(str), model.predict(concatenated))
            ),
        }
        if parity[name]["max_probability_error"] > 1e-4 or not parity[name]["labels_equal"]:
            raise RuntimeError(f"Parite ONNX invalide pour {name}")

    with (args.output_dir / "predictions.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(predictions[0]))
        writer.writeheader()
        writer.writerows(predictions)
    result = {
        "schema_version": "1.0",
        "dataset_id": config["dataset_id"],
        "session_id": config["session_id"],
        "split": "held_out_development_session",
        "unit_of_evaluation": "one_aggregated_prediction_per_letter_video",
        "selected_frames_by_label": frame_counts,
        "models": metrics,
        "onnx_parity": parity,
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    figure, axis = plt.subplots(figsize=(9, 5.5))
    x = np.arange(len(metrics))
    width = 0.34
    accuracy = [float(row["accuracy"]) for row in metrics]
    top3 = [float(row["top3_accuracy"]) for row in metrics]
    axis.bar(x - width / 2, accuracy, width, label="Top-1", color="#2563eb")
    axis.bar(x + width / 2, top3, width, label="Top-3", color="#93b4ff")
    for position, value in zip(x - width / 2, accuracy, strict=True):
        axis.text(position, value + 0.018, f"{value:.1%}", ha="center")
    for position, value in zip(x + width / 2, top3, strict=True):
        axis.text(position, value + 0.018, f"{value:.1%}", ha="center")
    axis.set_xticks(x, [str(row["model"]) for row in metrics])
    axis.set_ylim(0, 1.08)
    axis.set_ylabel("Score par vidéo-lettre")
    axis.set_title("Généralisation sur session_002_outdoor")
    axis.grid(axis="y", alpha=0.25)
    axis.legend()
    figure.tight_layout()
    figure.savefig(args.output_dir / "model-comparison.png", dpi=180)
    plt.close(figure)

    best_name = str(max(metrics, key=lambda row: float(row["accuracy"]))["model"])
    best_rows = [row for row in predictions if row["model"] == best_name]
    save_confusion_matrix(best_rows, np.asarray(STATIC_LABELS), args.output_dir / "confusion-best.png")
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
