"""Comparaison factorielle V8 : features geometriques et main canonique.

L'expérience compare quatre variantes sous le protocole LOSO installe en V7 :
`base` (84 features, miroir aleatoire), `right_hand` (canonicalisation droite
et augmentation sans miroir), `geo` (33 features geometriques en plus) et
`geo_right_hand` (les deux leviers combines). La selection se fait sur le
top-1 video LOSO, puis le macro-F1 frame ; `Data_val` reste une reference
secondaire saturee.
"""

from __future__ import annotations

import argparse
import csv
import json
import time
from pathlib import Path

import joblib
import numpy as np
import onnxruntime as ort
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import Pipeline
from skl2onnx import to_onnx

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    augment_training_shapes,
    canonicalize_right_hand,
    encode_hand_shapes,
    load_external_dataset,
    load_training_dataset,
)
from ml.train_static_baselines import (
    evaluate_probabilities,
    measure_latency,
    save_confusion_matrix,
)
from ml.train_static_loso_v7 import aggregate_per_video, loso_directions, save_loso_comparison
from ml.train_static_multisession_sweep import build_pipeline, selection_for_strategy


def load_label_handedness(feature_dir: Path) -> dict[str, np.ndarray]:
    """Handedness MediaPipe par frame source, pour chaque lettre statique."""
    values: dict[str, np.ndarray] = {}
    for label in STATIC_LABELS:
        with np.load(feature_dir / f"{label}.npz") as archive:
            values[label] = archive["handedness"].astype(str)
    return values


def dataset_handedness(
    dataset: StaticDataset, by_label: dict[str, np.ndarray]
) -> np.ndarray:
    """Aligne le handedness source sur les frames retenues par le dataset."""
    if np.any(dataset.frame_indices < 0):
        raise ValueError("Indices de frames sources requis pour le handedness")
    return np.asarray(
        [
            by_label[label][frame]
            for label, frame in zip(dataset.labels, dataset.frame_indices, strict=True)
        ]
    )


def load_external_handedness(feature_file: Path) -> np.ndarray:
    with np.load(feature_file) as data:
        labels = data["labels"].astype(str)
        allowed = np.isin(labels, STATIC_LABELS) & data["detected"]
        return data["handedness"].astype(str)[allowed]


def variant_shapes(
    shapes: np.ndarray, handedness: np.ndarray, variant: dict[str, object]
) -> tuple[np.ndarray, int]:
    """Applique la canonicalisation droite si la variante la demande."""
    if not bool(variant["canonicalize_right_hand"]):
        return shapes, 0
    flipped = int(np.sum(np.asarray(handedness) == "Left"))
    return canonicalize_right_hand(shapes, handedness), flipped


def build_training_data(
    datasets: list[tuple[StaticDataset, np.ndarray]],
    config: dict[str, object],
    variant: dict[str, object],
) -> tuple[np.ndarray, np.ndarray, int]:
    feature_parts: list[np.ndarray] = []
    label_parts: list[np.ndarray] = []
    flipped_total = 0
    for offset, (dataset, handedness) in enumerate(datasets):
        shapes, flipped = variant_shapes(dataset.shapes, handedness, variant)
        flipped_total += flipped
        features, labels = augment_training_shapes(
            shapes,
            dataset.labels,
            int(config["augmentations_per_real_frame"]),
            int(config["seed"]) + offset,
            str(variant["augmentation_profile"]),
            feature_set=str(variant["feature_set"]),
        )
        feature_parts.append(features)
        label_parts.append(labels)
    return np.concatenate(feature_parts), np.concatenate(label_parts), flipped_total


def train_variant(
    datasets: list[tuple[StaticDataset, np.ndarray]],
    config: dict[str, object],
    variant: dict[str, object],
) -> tuple[Pipeline, dict[str, object]]:
    features, labels, flipped = build_training_data(datasets, config, variant)
    pipeline = build_pipeline(config, int(config["seed"]))
    started = time.perf_counter()
    pipeline.fit(features, labels)
    elapsed = time.perf_counter() - started
    if tuple(pipeline.classes_) != STATIC_LABELS:
        raise RuntimeError("Ordre de classes inattendu")
    summary = {
        "training_examples": len(labels),
        "training_seconds": round(elapsed, 3),
        "feature_dim": int(features.shape[1]),
        "train_left_frames_flipped": flipped,
    }
    return pipeline, summary


def evaluate_variant(
    scope: str,
    variant_name: str,
    pipeline: Pipeline,
    shapes: np.ndarray,
    handedness: np.ndarray,
    labels: np.ndarray,
    variant: dict[str, object],
    per_video: bool,
) -> tuple[dict[str, object], list[dict[str, object]]]:
    classes = np.asarray(STATIC_LABELS)
    eval_shapes, flipped = variant_shapes(shapes, handedness, variant)
    features = encode_hand_shapes(eval_shapes, feature_set=str(variant["feature_set"]))
    frame_probabilities = pipeline.predict_proba(features)
    frame_predicted = classes[frame_probabilities.argmax(axis=1)]
    if per_video:
        probabilities = aggregate_per_video(frame_probabilities, labels)
        truth = classes
    else:
        probabilities = frame_probabilities
        truth = labels
    metrics, rows = evaluate_probabilities(
        f"{scope}/{variant_name}", probabilities, truth, classes
    )
    metrics.update(
        scope=scope,
        variant=variant_name,
        feature_set=str(variant["feature_set"]),
        augmentation_profile=str(variant["augmentation_profile"]),
        canonicalize_right_hand=bool(variant["canonicalize_right_hand"]),
        evaluation_left_frames_flipped=flipped,
        frame_count=len(labels),
        frame_accuracy=float(accuracy_score(labels, frame_predicted)),
        frame_macro_f1=float(
            f1_score(labels, frame_predicted, labels=classes, average="macro", zero_division=0)
        ),
    )
    for row in rows:
        row["scope"] = scope
        row["variant"] = variant_name
    return metrics, rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--config", type=Path, default=Path("ml/configs/static_geo_v8_features_handedness.json")
    )
    parser.add_argument(
        "--output-dir", type=Path, default=Path("reports/static_geo_v8_features_handedness")
    )
    parser.add_argument("--model-dir", type=Path, default=Path("models/trained/static_geo_v8"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_dir.mkdir(parents=True, exist_ok=True)

    session_ids = list(config["sessions"])
    external = load_external_dataset(Path(config["external"]))
    external_hand = load_external_handedness(Path(config["external"]))
    full_sessions: dict[str, StaticDataset] = {}
    full_handedness: dict[str, np.ndarray] = {}
    train_views: dict[str, tuple[StaticDataset, np.ndarray]] = {}
    for session_id, directory in config["sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        assert_disjoint_sources(complete, external)
        by_label = load_label_handedness(Path(directory))
        full_sessions[session_id] = complete
        full_handedness[session_id] = dataset_handedness(complete, by_label)
        selection = selection_for_strategy(config["frame_selection"], complete.candidate_counts)
        selected = load_training_dataset(Path(directory), selection, source_group=session_id)
        train_views[session_id] = (selected, dataset_handedness(selected, by_label))

    all_metrics: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    direction_names: list[str] = []
    for direction in loso_directions(session_ids):
        evaluation_session = str(direction["evaluation_session"])
        train_sessions = [str(name) for name in direction["train_sessions"]]
        scope = f"loso_holdout_{evaluation_session}"
        direction_names.append(scope)
        held_out = full_sessions[evaluation_session]
        datasets = [train_views[name] for name in train_sessions]
        for dataset, _ in datasets:
            assert_disjoint_sources(dataset, held_out)
        for variant_name, variant in config["variants"].items():
            pipeline, training_summary = train_variant(datasets, config, variant)
            metrics, rows = evaluate_variant(
                scope,
                variant_name,
                pipeline,
                held_out.shapes,
                full_handedness[evaluation_session],
                held_out.labels,
                variant,
                per_video=True,
            )
            metrics.update(training_summary)
            metrics["train_sessions"] = train_sessions
            metrics["evaluation_role"] = "loso_heldout_session"
            all_metrics.append(metrics)
            all_predictions.extend(rows)
            print(json.dumps(metrics, ensure_ascii=False), flush=True)

    loso_rows = [row for row in all_metrics if str(row["scope"]).startswith("loso_")]
    best_variant_name = max(
        list(config["variants"]),
        key=lambda name: (
            float(np.mean([
                float(row["accuracy"]) for row in loso_rows if row["variant"] == name
            ])),
            float(np.mean([
                float(row["frame_macro_f1"]) for row in loso_rows if row["variant"] == name
            ])),
        ),
    )

    # Reference secondaire : train sur les deux sessions, regard sur Data_val.
    final_pipelines: dict[str, Pipeline] = {}
    for variant_name, variant in config["variants"].items():
        pipeline, training_summary = train_variant(
            [train_views[name] for name in session_ids], config, variant
        )
        final_pipelines[variant_name] = pipeline
        metrics, rows = evaluate_variant(
            "all_sessions_to_data_val",
            variant_name,
            pipeline,
            external.shapes,
            external_hand,
            external.labels,
            variant,
            per_video=False,
        )
        metrics.update(training_summary)
        metrics["train_sessions"] = session_ids
        metrics["evaluation_role"] = "secondary_saturated_dev"
        all_metrics.append(metrics)
        all_predictions.extend(rows)
        print(json.dumps(metrics, ensure_ascii=False), flush=True)

    best_variant = config["variants"][best_variant_name]
    best_pipeline = final_pipelines[best_variant_name]
    joblib.dump(best_pipeline, args.model_dir / f"mlp_{best_variant_name}.joblib")
    external_best_shapes, _ = variant_shapes(external.shapes, external_hand, best_variant)
    external_features = encode_hand_shapes(
        external_best_shapes, feature_set=str(best_variant["feature_set"])
    ).astype(np.float32)
    onnx_model = to_onnx(
        best_pipeline,
        external_features[:1],
        target_opset=18,
        options={id(best_pipeline.named_steps["mlp"]): {"zipmap": False}},
    )
    onnx_path = args.model_dir / f"mlp_{best_variant_name}.onnx"
    onnx_path.write_bytes(onnx_model.SerializeToString())
    runtime = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = runtime.get_inputs()[0].name
    outputs = runtime.run(None, {input_name: external_features})
    sklearn_probabilities = best_pipeline.predict_proba(external_features)
    parity_error = float(np.max(np.abs(np.asarray(outputs[1]) - sklearn_probabilities)))
    labels_equal = bool(
        np.array_equal(
            np.asarray(outputs[0]).astype(str), best_pipeline.predict(external_features)
        )
    )
    if parity_error > 1e-4 or not labels_equal:
        raise RuntimeError("Parite ONNX invalide")
    latency = measure_latency(
        lambda values: runtime.run(None, {input_name: values.astype(np.float32)}),
        external_features[:1],
    )

    with (args.output_dir / "predictions.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(all_predictions[0]))
        writer.writeheader()
        writer.writerows(all_predictions)

    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "protocol": "leave_one_session_out",
        "sessions": session_ids,
        "variants": config["variants"],
        "selection_metric": "loso_video_top1_then_frame_macro_f1",
        "best_loso_variant": best_variant_name,
        "metrics": all_metrics,
        "export": {
            "variant": best_variant_name,
            "onnx_size_kb": onnx_path.stat().st_size / 1024,
            "onnx_max_probability_error": parity_error,
            "onnx_labels_equal": labels_equal,
            "latency_p50_ms": latency["p50_ms"],
            "latency_p95_ms": latency["p95_ms"],
        },
        "notes": [
            "Data_val est une reference secondaire saturee, jamais un critere de selection.",
            "La canonicalisation droite doit etre repliquee a l'inference avant l'encodage.",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    save_loso_comparison(
        loso_rows,
        direction_names,
        args.output_dir / "variant-comparison.png",
        title="V8 — features géométriques et main canonique (LOSO)",
    )
    for scope in direction_names:
        best_rows = [
            row
            for row in all_predictions
            if row["scope"] == scope and row["variant"] == best_variant_name
        ]
        save_confusion_matrix(
            best_rows,
            np.asarray(STATIC_LABELS),
            args.output_dir / f"confusion-{scope}-{best_variant_name}.png",
        )
    print(json.dumps({"best_loso_variant": best_variant_name, "export": result["export"]},
                     indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
