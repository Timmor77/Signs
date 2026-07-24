"""Compare des budgets de frames sur deux sessions reelles et Data_val."""

from __future__ import annotations

import argparse
import csv
import json
import time
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import onnxruntime as ort
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from skl2onnx import to_onnx

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    augment_training_shapes,
    load_external_dataset,
    load_generated_dataset,
    load_training_dataset,
)
from ml.train_static_baselines import (
    evaluate_probabilities,
    measure_latency,
    save_confidence_by_letter,
    save_confusion_matrix,
)


def selection_for_strategy(
    strategy: dict[str, object], candidate_counts: dict[str, int]
) -> dict[str, int]:
    if strategy["mode"] == "fixed":
        requested = int(strategy["frames"])
        return {label: min(requested, candidate_counts[label]) for label in STATIC_LABELS}
    if strategy["mode"] == "adaptive":
        fraction = float(strategy["fraction"])
        minimum = int(strategy["minimum"])
        maximum = int(strategy["maximum"])
        return {
            label: min(
                candidate_counts[label],
                max(minimum, min(maximum, int(round(candidate_counts[label] * fraction)))),
            )
            for label in STATIC_LABELS
        }
    raise ValueError(f"Strategie inconnue: {strategy}")


def build_pipeline(config: dict[str, object], seed: int) -> Pipeline:
    model = MLPClassifier(
        hidden_layer_sizes=tuple(config["mlp_hidden_layers"]),
        activation="relu",
        solver="adam",
        alpha=float(config["mlp_alpha"]),
        batch_size=int(config["mlp_batch_size"]),
        learning_rate_init=float(config["mlp_learning_rate"]),
        max_iter=int(config["mlp_max_iter"]),
        tol=float(config["mlp_tolerance"]),
        early_stopping=False,
        random_state=seed,
    )
    return Pipeline([("scaler", StandardScaler()), ("mlp", model)])


def build_real_training_data(
    config: dict[str, object], selections: dict[str, dict[str, int]]
) -> tuple[np.ndarray, np.ndarray, list[StaticDataset], dict[str, object]]:
    feature_parts: list[np.ndarray] = []
    label_parts: list[np.ndarray] = []
    datasets: list[StaticDataset] = []
    summary: dict[str, object] = {}
    for offset, (session_id, directory) in enumerate(config["sessions"].items()):
        dataset = load_training_dataset(
            Path(directory), selections[session_id], source_group=session_id
        )
        datasets.append(dataset)
        features, labels = augment_training_shapes(
            dataset.shapes,
            dataset.labels,
            int(config["augmentations_per_real_frame"]),
            int(config["seed"]) + offset,
            str(config["augmentation_profile"]),
        )
        feature_parts.append(features)
        label_parts.append(labels)
        summary[session_id] = {
            "selected_real_frames": len(dataset.labels),
            "augmented_examples": len(labels),
            "per_label": {
                label: int(np.sum(dataset.labels == label)) for label in STATIC_LABELS
            },
        }
    return (
        np.concatenate(feature_parts),
        np.concatenate(label_parts),
        datasets,
        summary,
    )


def add_generated_light(
    features: np.ndarray,
    labels: np.ndarray,
    config: dict[str, object],
) -> tuple[np.ndarray, np.ndarray, dict[str, int]]:
    generated = load_generated_dataset(Path(config["generated_feature_file"]))
    parts_x = [features]
    parts_y = [labels]
    summary: dict[str, int] = {}
    for offset, label in enumerate(sorted(set(generated.labels))):
        included = generated.labels == label
        part_x, part_y = augment_training_shapes(
            generated.shapes[included],
            generated.labels[included],
            int(config["generated_light_augmentations"][label]),
            int(config["seed"]) + 200 + offset,
            str(config["augmentation_profile"]),
        )
        parts_x.append(part_x)
        parts_y.append(part_y)
        summary[label] = len(part_y)
    return np.concatenate(parts_x), np.concatenate(parts_y), summary


def train_and_evaluate(
    name: str,
    features: np.ndarray,
    labels: np.ndarray,
    external: StaticDataset,
    config: dict[str, object],
) -> tuple[Pipeline, dict[str, object], list[dict[str, object]]]:
    pipeline = build_pipeline(config, int(config["seed"]))
    started = time.perf_counter()
    pipeline.fit(features, labels)
    elapsed = time.perf_counter() - started
    if tuple(pipeline.classes_) != STATIC_LABELS:
        raise RuntimeError("Ordre de classes inattendu")
    probabilities = pipeline.predict_proba(external.features)
    metrics, predictions = evaluate_probabilities(
        name, probabilities, external.labels, pipeline.classes_
    )
    mlp = pipeline.named_steps["mlp"]
    metrics.update(
        training_examples=len(labels),
        training_seconds=round(elapsed, 3),
        iterations=int(mlp.n_iter_),
        final_loss=float(mlp.loss_),
    )
    return pipeline, metrics, predictions


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--config", type=Path, default=Path("ml/configs/static_multisession_v6_sweep.json")
    )
    parser.add_argument("--output-dir", type=Path, default=Path("reports/static_multisession_v6_sweep"))
    parser.add_argument("--model-dir", type=Path, default=Path("models/trained/static_multisession_v6"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_dir.mkdir(parents=True, exist_ok=True)
    external = load_external_dataset(Path(config["external"]))

    all_candidates: dict[str, dict[str, int]] = {}
    for session_id, directory in config["sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        assert_disjoint_sources(complete, external)
        all_candidates[session_id] = complete.candidate_counts

    experiments: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    selections_by_experiment: dict[str, dict[str, dict[str, int]]] = {}
    pipelines: dict[str, Pipeline] = {}
    training_cache: dict[str, tuple[np.ndarray, np.ndarray, dict[str, object]]] = {}
    for name, strategy in config["strategies"].items():
        selections = {
            session_id: selection_for_strategy(strategy, all_candidates[session_id])
            for session_id in config["sessions"]
        }
        features, labels, _, session_summary = build_real_training_data(config, selections)
        pipeline, metrics, predictions = train_and_evaluate(
            name, features, labels, external, config
        )
        metrics["uses_generated"] = False
        metrics["sessions"] = session_summary
        experiments.append(metrics)
        all_predictions.extend(predictions)
        selections_by_experiment[name] = selections
        pipelines[name] = pipeline
        training_cache[name] = (features, labels, session_summary)
        print(json.dumps(metrics, ensure_ascii=False), flush=True)

    best_real = max(
        experiments,
        key=lambda row: (
            float(row["accuracy"]),
            float(row["macro_f1"]),
            float(row["top3_accuracy"]),
            -float(row["training_seconds"]),
        ),
    )
    best_real_name = str(best_real["model"])
    real_features, real_labels, session_summary = training_cache[best_real_name]
    mixed_features, mixed_labels, generated_summary = add_generated_light(
        real_features, real_labels, config
    )
    mixed_name = f"{best_real_name}_plus_synthetic_light"
    pipeline, mixed_metrics, predictions = train_and_evaluate(
        mixed_name, mixed_features, mixed_labels, external, config
    )
    mixed_metrics["uses_generated"] = True
    mixed_metrics["sessions"] = session_summary
    mixed_metrics["generated_examples_by_label"] = generated_summary
    experiments.append(mixed_metrics)
    all_predictions.extend(predictions)
    selections_by_experiment[mixed_name] = selections_by_experiment[best_real_name]
    pipelines[mixed_name] = pipeline
    print(json.dumps(mixed_metrics, ensure_ascii=False), flush=True)

    best = max(
        experiments,
        key=lambda row: (
            float(row["accuracy"]),
            float(row["macro_f1"]),
            float(row["top3_accuracy"]),
            -float(row["training_seconds"]),
        ),
    )
    best_name = str(best["model"])
    best_pipeline = pipelines[best_name]
    joblib.dump(best_pipeline, args.model_dir / "mlp.joblib")
    onnx_model = to_onnx(
        best_pipeline,
        external.features[:1].astype(np.float32),
        target_opset=18,
        options={id(best_pipeline.named_steps["mlp"]): {"zipmap": False}},
    )
    onnx_path = args.model_dir / "mlp.onnx"
    onnx_path.write_bytes(onnx_model.SerializeToString())
    runtime = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = runtime.get_inputs()[0].name
    outputs = runtime.run(None, {input_name: external.features.astype(np.float32)})
    sklearn_probabilities = best_pipeline.predict_proba(external.features)
    parity_error = float(np.max(np.abs(np.asarray(outputs[1]) - sklearn_probabilities)))
    labels_equal = bool(
        np.array_equal(np.asarray(outputs[0]).astype(str), best_pipeline.predict(external.features))
    )
    if parity_error > 1e-4 or not labels_equal:
        raise RuntimeError("Parite ONNX invalide")
    latency = measure_latency(
        lambda values: runtime.run(None, {input_name: values.astype(np.float32)}),
        external.features[:1],
    )

    with (args.output_dir / "predictions.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(all_predictions[0]))
        writer.writeheader()
        writer.writerows(all_predictions)
    selection_rows = []
    for experiment_name, sessions in selections_by_experiment.items():
        for session_id, selection in sessions.items():
            for label, selected in selection.items():
                selection_rows.append({
                    "experiment": experiment_name,
                    "session_id": session_id,
                    "label": label,
                    "candidate_frames": all_candidates[session_id][label],
                    "selected_frames": selected,
                })
    with (args.output_dir / "frame-selection.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(selection_rows[0]))
        writer.writeheader()
        writer.writerows(selection_rows)

    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "train_sessions": list(config["sessions"]),
        "evaluation_dataset": "validation_external_video_001",
        "evaluation_role": "development_only",
        "candidate_frames": all_candidates,
        "experiments": experiments,
        "best_experiment": best_name,
        "export": {
            "onnx_size_kb": onnx_path.stat().st_size / 1024,
            "onnx_max_probability_error": parity_error,
            "onnx_labels_equal": labels_equal,
            "latency_p50_ms": latency["p50_ms"],
            "latency_p95_ms": latency["p95_ms"],
        },
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    names = [str(row["model"]) for row in experiments]
    x = np.arange(len(names))
    width = 0.25
    figure, axis = plt.subplots(figsize=(13, 6.5))
    for offset, (key, label, color) in enumerate((
        ("accuracy", "Top-1", "#2563eb"),
        ("macro_f1", "Macro-F1", "#16a34a"),
        ("top3_accuracy", "Top-3", "#93b4ff"),
    )):
        values = [float(row[key]) for row in experiments]
        positions = x + (offset - 1) * width
        axis.bar(positions, values, width, label=label, color=color)
        for position, value in zip(positions, values, strict=True):
            axis.text(position, value + 0.012, f"{value:.1%}", ha="center", fontsize=8)
    axis.set_xticks(x, names, rotation=12, ha="right")
    axis.set_ylim(0, 1.08)
    axis.set_ylabel("Score Data_val")
    axis.set_title("V6 — compromis frames réelles par vidéo")
    axis.grid(axis="y", alpha=0.25)
    axis.legend()
    figure.tight_layout()
    figure.savefig(args.output_dir / "strategy-comparison.png", dpi=180)
    plt.close(figure)

    best_rows = [row for row in all_predictions if row["model"] == best_name]
    save_confusion_matrix(best_rows, np.asarray(STATIC_LABELS), args.output_dir / "confusion-best.png")
    save_confidence_by_letter(best_rows, args.output_dir / "confidence-best.png")
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
