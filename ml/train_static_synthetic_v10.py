"""Synthetique V10 : filtrage par plus proche voisin reel et role diagnostique.

Le diagnostic du plan d'amelioration a montre que 53 des 70 poses generees
sont plus proches d'une autre classe reelle que de la leur, ce qui explique la
regression des ablations V6. La V10 compare sous LOSO : aucun synthetique,
tout le synthetique en augmentation legere, et le sous-ensemble filtre dont le
plus proche voisin reel — calcule uniquement sur les sessions du train de la
direction — porte le bon label. Les 70 poses servent aussi de diagnostic
cross-morphologie en evaluation, marque comme contamine pour les variantes qui
les utilisent au train.
"""

from __future__ import annotations

import argparse
import csv
import json
import time
from pathlib import Path

import numpy as np
from sklearn.metrics import accuracy_score
from sklearn.pipeline import Pipeline

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    augment_training_shapes,
    encode_hand_shapes,
    load_external_dataset,
    load_generated_dataset,
    load_training_dataset,
)
from ml.train_static_geo_v8 import (
    build_training_data,
    dataset_handedness,
    evaluate_variant,
    load_external_handedness,
    load_label_handedness,
)
from ml.train_static_loso_v7 import loso_directions, save_loso_comparison
from ml.train_static_multisession_sweep import build_pipeline, selection_for_strategy


def nearest_real_class(
    generated_shapes: np.ndarray, real_shapes_by_label: dict[str, np.ndarray]
) -> np.ndarray:
    """Classe reelle du plus proche voisin de chaque pose generee."""
    flattened = generated_shapes.reshape(len(generated_shapes), -1).astype(np.float64)
    best_labels = np.empty(len(flattened), dtype=object)
    best_distances = np.full(len(flattened), np.inf)
    for label, shapes in real_shapes_by_label.items():
        reference = shapes.reshape(len(shapes), -1).astype(np.float64)
        for index, pose in enumerate(flattened):
            distance = float(np.min(np.linalg.norm(reference - pose, axis=1)))
            if distance < best_distances[index]:
                best_distances[index] = distance
                best_labels[index] = label
    return best_labels.astype(str)


def filter_generated(
    generated: StaticDataset, real_shapes_by_label: dict[str, np.ndarray]
) -> np.ndarray:
    """Masque des poses dont le plus proche voisin reel porte leur label."""
    return nearest_real_class(generated.shapes, real_shapes_by_label) == generated.labels


def synthetic_training_examples(
    generated: StaticDataset,
    included: np.ndarray,
    config: dict[str, object],
    data_config: dict[str, object],
) -> tuple[np.ndarray, np.ndarray]:
    if not included.any():
        raise ValueError("Aucune pose synthetique retenue")
    features, labels = augment_training_shapes(
        generated.shapes[included],
        generated.labels[included],
        int(config["synthetic_augmentations"]),
        int(config["seed"]) + 500,
        str(data_config["augmentation_profile"]),
        feature_set=str(data_config["feature_set"]),
    )
    return features, labels


def train_variant_with_synthetic(
    real_datasets: list[tuple[StaticDataset, np.ndarray]],
    synthetic: tuple[np.ndarray, np.ndarray] | None,
    config: dict[str, object],
    data_config: dict[str, object],
) -> tuple[Pipeline, dict[str, object]]:
    train_config = dict(config)
    train_config["augmentations_per_real_frame"] = data_config[
        "augmentations_per_real_frame"
    ]
    features, labels, _ = build_training_data(real_datasets, train_config, data_config)
    synthetic_count = 0
    if synthetic is not None:
        features = np.concatenate([features, synthetic[0]])
        labels = np.concatenate([labels, synthetic[1]])
        synthetic_count = len(synthetic[1])
    pipeline = build_pipeline(config, int(config["seed"]))
    started = time.perf_counter()
    pipeline.fit(features, labels)
    elapsed = time.perf_counter() - started
    if tuple(pipeline.classes_) != STATIC_LABELS:
        raise RuntimeError("Ordre de classes inattendu")
    summary = {
        "training_examples": len(labels),
        "synthetic_examples": synthetic_count,
        "training_seconds": round(elapsed, 3),
    }
    return pipeline, summary


def generated_dev_top1(
    pipeline: Pipeline, generated: StaticDataset, data_config: dict[str, object]
) -> float:
    """Top-1 sur les 70 poses generees : signal cross-morphologie."""
    features = encode_hand_shapes(
        generated.shapes, feature_set=str(data_config["feature_set"])
    )
    predicted = pipeline.predict(features)
    return float(accuracy_score(generated.labels, predicted))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--config", type=Path, default=Path("ml/configs/static_synthetic_v10_filtered.json")
    )
    parser.add_argument(
        "--output-dir", type=Path, default=Path("reports/static_synthetic_v10_filtered")
    )
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    data_config = config["data_config"]
    args.output_dir.mkdir(parents=True, exist_ok=True)

    session_ids = list(config["sessions"])
    external = load_external_dataset(Path(config["external"]))
    external_hand = load_external_handedness(Path(config["external"]))
    generated = load_generated_dataset(
        Path(config["generated_feature_file"]), source_group="generated_static_v2"
    )
    full_sessions: dict[str, StaticDataset] = {}
    train_views: dict[str, tuple[StaticDataset, np.ndarray]] = {}
    full_handedness: dict[str, np.ndarray] = {}
    real_stable_by_session: dict[str, dict[str, np.ndarray]] = {}
    for session_id, directory in config["sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        assert_disjoint_sources(complete, external)
        assert_disjoint_sources(complete, generated)
        by_label = load_label_handedness(Path(directory))
        full_sessions[session_id] = complete
        full_handedness[session_id] = dataset_handedness(complete, by_label)
        selection = selection_for_strategy(
            data_config["frame_selection"], complete.candidate_counts
        )
        selected = load_training_dataset(Path(directory), selection, source_group=session_id)
        train_views[session_id] = (selected, dataset_handedness(selected, by_label))
        real_stable_by_session[session_id] = {
            label: complete.shapes[complete.labels == label] for label in STATIC_LABELS
        }

    def real_shapes_for(sessions: list[str]) -> dict[str, np.ndarray]:
        return {
            label: np.concatenate(
                [real_stable_by_session[name][label] for name in sessions]
            )
            for label in STATIC_LABELS
        }

    all_metrics: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    direction_names: list[str] = []
    filter_details: dict[str, dict[str, object]] = {}
    scopes = [
        (direction, f"loso_holdout_{direction['evaluation_session']}")
        for direction in loso_directions(session_ids)
    ] + [(None, "all_sessions_to_data_val")]
    for direction, scope in scopes:
        if direction is None:
            train_sessions = session_ids
            eval_shapes = external.shapes
            eval_hand = external_hand
            eval_labels = external.labels
            per_video = False
            role = "secondary_saturated_dev"
        else:
            evaluation_session = str(direction["evaluation_session"])
            train_sessions = [str(name) for name in direction["train_sessions"]]
            direction_names.append(scope)
            held_out = full_sessions[evaluation_session]
            eval_shapes = held_out.shapes
            eval_hand = full_handedness[evaluation_session]
            eval_labels = held_out.labels
            per_video = True
            role = "loso_heldout_session"
        real_datasets = [train_views[name] for name in train_sessions]
        keep = filter_generated(generated, real_shapes_for(train_sessions))
        filter_details[scope] = {
            "kept": int(keep.sum()),
            "total": len(keep),
            "kept_by_label": {
                label: int(np.sum(keep & (generated.labels == label)))
                for label in sorted(set(generated.labels))
            },
        }
        variants = {
            "control_no_synthetic": None,
            "synthetic_all_light": np.ones(len(keep), dtype=bool),
            "synthetic_filtered_light": keep,
        }
        for variant_name, included in variants.items():
            synthetic = (
                synthetic_training_examples(generated, included, config, data_config)
                if included is not None
                else None
            )
            pipeline, training_summary = train_variant_with_synthetic(
                real_datasets, synthetic, config, data_config
            )
            metrics, rows = evaluate_variant(
                scope,
                variant_name,
                pipeline,
                eval_shapes,
                eval_hand,
                eval_labels,
                data_config,
                per_video=per_video,
            )
            metrics["variant"] = variant_name
            metrics.update(training_summary)
            metrics["train_sessions"] = train_sessions
            metrics["evaluation_role"] = role
            metrics["generated_dev_top1"] = generated_dev_top1(
                pipeline, generated, data_config
            )
            metrics["generated_dev_contaminated"] = included is not None
            for row in rows:
                row["variant"] = variant_name
            all_metrics.append(metrics)
            all_predictions.extend(rows)
            print(json.dumps(metrics, ensure_ascii=False), flush=True)

    loso_rows = [row for row in all_metrics if str(row["scope"]).startswith("loso_")]
    best_variant_name = max(
        ["control_no_synthetic", "synthetic_all_light", "synthetic_filtered_light"],
        key=lambda name: (
            float(np.mean([
                float(row["accuracy"]) for row in loso_rows if row["variant"] == name
            ])),
            float(np.mean([
                float(row["frame_macro_f1"]) for row in loso_rows if row["variant"] == name
            ])),
        ),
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
        "data_config": data_config,
        "synthetic_augmentations": config["synthetic_augmentations"],
        "selection_metric": "loso_video_top1_then_frame_macro_f1",
        "best_loso_variant": best_variant_name,
        "filter_details": filter_details,
        "metrics": all_metrics,
        "notes": [
            "Le filtre plus proche voisin est calcule uniquement sur les sessions du train de chaque direction.",
            "generated_dev_top1 est contamine pour les variantes entrainees avec du synthetique.",
            "Data_val est une reference secondaire saturee, jamais un critere de selection.",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    save_loso_comparison(
        loso_rows,
        direction_names,
        args.output_dir / "variant-comparison.png",
        title="V10 — synthétique filtré par voisin réel (LOSO)",
    )
    print(json.dumps({"best_loso_variant": best_variant_name,
                      "filter_details": filter_details}, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
