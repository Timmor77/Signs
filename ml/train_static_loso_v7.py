"""Protocole LOSO inter-sessions avec ensemble multi-graines et TTA (V7).

Chaque session reelle devient une fois le jeu d'evaluation tenu a l'ecart,
pendant que les autres servent au train. L'evaluation est rapportee par frame
et par video-lettre. Les variantes comparees sont un MLP seul, le meme MLP
avec TTA par rotations, un ensemble de graines et l'ensemble avec TTA.
`Data_val` n'est consulte qu'en reference secondaire saturee, jamais pour
choisir une variante.
"""

from __future__ import annotations

import argparse
import csv
import json
import time
from collections.abc import Sequence
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import Pipeline

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    augment_training_shapes,
    encode_hand_shapes,
    load_external_dataset,
    load_training_dataset,
)
from ml.train_static_baselines import (
    evaluate_probabilities,
    measure_latency,
    save_confusion_matrix,
)
from ml.train_static_multisession_sweep import build_pipeline, selection_for_strategy


def loso_directions(session_ids: Sequence[str]) -> list[dict[str, object]]:
    """Chaque session est tenue a l'ecart une fois, les autres vont au train."""
    if len(session_ids) < 2:
        raise ValueError("Le protocole LOSO exige au moins deux sessions")
    if len(set(session_ids)) != len(session_ids):
        raise ValueError("Les identifiants de session doivent etre uniques")
    return [
        {
            "evaluation_session": held_out,
            "train_sessions": [other for other in session_ids if other != held_out],
        }
        for held_out in session_ids
    ]


def rotate_shapes(shapes: np.ndarray, angle_degrees: float) -> np.ndarray:
    """Applique la rotation plane de l'augmentation, sans bruit ni echelle."""
    if shapes.ndim != 3 or shapes.shape[1:] != (21, 3):
        raise ValueError(f"Forme de landmarks inattendue: {shapes.shape}")
    angle = np.deg2rad(angle_degrees)
    rotation = np.array(
        [[np.cos(angle), -np.sin(angle)], [np.sin(angle), np.cos(angle)]],
        dtype=np.float32,
    )
    rotated = shapes.astype(np.float32).copy()
    rotated[:, :, :2] = rotated[:, :, :2] @ rotation.T
    return rotated


def predict_proba_tta(
    pipelines: Sequence[Pipeline], shapes: np.ndarray, angles: Sequence[float]
) -> np.ndarray:
    """Moyenne les probabilites sur les membres de l'ensemble et les rotations."""
    if not len(pipelines) or not len(angles):
        raise ValueError("Au moins un modele et un angle sont requis")
    total: np.ndarray | None = None
    for angle in angles:
        features = encode_hand_shapes(rotate_shapes(shapes, angle))
        for pipeline in pipelines:
            probabilities = pipeline.predict_proba(features)
            total = probabilities if total is None else total + probabilities
    return total / (len(pipelines) * len(angles))


def aggregate_per_video(probabilities: np.ndarray, labels: np.ndarray) -> np.ndarray:
    """Moyenne les probabilites des frames en une prediction par video-lettre."""
    if len(probabilities) != len(labels):
        raise ValueError("Probabilites et labels de tailles differentes")
    rows = []
    for label in STATIC_LABELS:
        included = labels == label
        if not included.any():
            raise ValueError(f"Aucune frame evaluable pour {label}")
        rows.append(probabilities[included].mean(axis=0))
    return np.asarray(rows)


def variant_definitions(config: dict[str, object]) -> dict[str, dict[str, object]]:
    angles = [float(angle) for angle in config["tta_angles_degrees"]]
    members = int(config["ensemble_seeds"])
    return {
        "single": {"models": 1, "angles": [0.0]},
        "single_tta": {"models": 1, "angles": angles},
        f"ensemble{members}": {"models": members, "angles": [0.0]},
        f"ensemble{members}_tta": {"models": members, "angles": angles},
    }


def build_member_training_data(
    datasets: Sequence[StaticDataset], config: dict[str, object], member: int
) -> tuple[np.ndarray, np.ndarray]:
    """Augmente chaque session avec une graine propre au membre d'ensemble.

    Le membre 0 reprend exactement les graines de la V6 (`seed + offset`) pour
    que la variante `single` reste comparable aux resultats precedents.
    """
    feature_parts: list[np.ndarray] = []
    label_parts: list[np.ndarray] = []
    for offset, dataset in enumerate(datasets):
        features, labels = augment_training_shapes(
            dataset.shapes,
            dataset.labels,
            int(config["augmentations_per_real_frame"]),
            int(config["seed"]) + 1000 * member + offset,
            str(config["augmentation_profile"]),
        )
        feature_parts.append(features)
        label_parts.append(labels)
    return np.concatenate(feature_parts), np.concatenate(label_parts)


def train_ensemble(
    datasets: Sequence[StaticDataset], config: dict[str, object]
) -> tuple[list[Pipeline], list[float]]:
    pipelines: list[Pipeline] = []
    member_seconds: list[float] = []
    for member in range(int(config["ensemble_seeds"])):
        features, labels = build_member_training_data(datasets, config, member)
        pipeline = build_pipeline(config, int(config["seed"]) + member)
        started = time.perf_counter()
        pipeline.fit(features, labels)
        member_seconds.append(round(time.perf_counter() - started, 3))
        if tuple(pipeline.classes_) != STATIC_LABELS:
            raise RuntimeError("Ordre de classes inattendu")
        pipelines.append(pipeline)
    return pipelines, member_seconds


def evaluate_variants(
    scope: str,
    pipelines: Sequence[Pipeline],
    member_seconds: Sequence[float],
    shapes: np.ndarray,
    labels: np.ndarray,
    config: dict[str, object],
    per_video: bool,
) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    """Evalue les quatre variantes sur un jeu de frames etiquetees."""
    classes = np.asarray(STATIC_LABELS)
    metrics_rows: list[dict[str, object]] = []
    prediction_rows: list[dict[str, object]] = []
    for variant, spec in variant_definitions(config).items():
        used = pipelines[: int(spec["models"])]
        frame_probabilities = predict_proba_tta(used, shapes, spec["angles"])
        frame_predicted = classes[frame_probabilities.argmax(axis=1)]
        if per_video:
            video_probabilities = aggregate_per_video(frame_probabilities, labels)
            video_truth = classes
        else:
            video_probabilities = frame_probabilities
            video_truth = labels
        video_metrics, rows = evaluate_probabilities(
            f"{scope}/{variant}", video_probabilities, video_truth, classes
        )
        video_metrics.update(
            scope=scope,
            variant=variant,
            models=len(used),
            tta_angles=len(spec["angles"]),
            frame_count=len(labels),
            frame_accuracy=float(accuracy_score(labels, frame_predicted)),
            frame_macro_f1=float(
                f1_score(labels, frame_predicted, labels=classes, average="macro", zero_division=0)
            ),
            training_seconds=round(float(sum(member_seconds[: len(used)])), 3),
        )
        metrics_rows.append(video_metrics)
        for row in rows:
            row["scope"] = scope
            row["variant"] = variant
        prediction_rows.extend(rows)
    return metrics_rows, prediction_rows


def save_loso_comparison(
    metrics: list[dict[str, object]],
    directions: list[str],
    path: Path,
    title: str = "V7 — LOSO inter-sessions : ensemble et TTA",
) -> None:
    variants = list(dict.fromkeys(str(row["variant"]) for row in metrics))
    positions = np.arange(len(variants))
    series = []
    for direction in directions:
        rows = {str(row["variant"]): row for row in metrics if row["scope"] == direction}
        series.append((f"{direction} — vidéo", [float(rows[v]["accuracy"]) for v in variants]))
        series.append((f"{direction} — frame", [float(rows[v]["frame_accuracy"]) for v in variants]))
    width = 0.8 / len(series)
    figure, axis = plt.subplots(figsize=(13, 6.5))
    palette = ["#2563eb", "#93b4ff", "#16a34a", "#86efac"]
    for index, (name, values) in enumerate(series):
        offsets = positions + (index - (len(series) - 1) / 2) * width
        axis.bar(offsets, values, width, label=name, color=palette[index % len(palette)])
        for x, value in zip(offsets, values, strict=True):
            axis.text(x, value + 0.008, f"{value:.1%}", ha="center", fontsize=7, rotation=90)
    axis.set_xticks(positions, variants)
    axis.set_ylim(0, 1.12)
    axis.set_ylabel("Top-1 sur la session tenue à l'écart")
    axis.set_title(title)
    axis.grid(axis="y", alpha=0.25)
    axis.legend(loc="lower right", fontsize=8)
    figure.tight_layout()
    figure.savefig(path, dpi=180)
    plt.close(figure)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--config", type=Path, default=Path("ml/configs/static_loso_v7_ensemble_tta.json")
    )
    parser.add_argument(
        "--output-dir", type=Path, default=Path("reports/static_loso_v7_ensemble_tta")
    )
    parser.add_argument(
        "--model-dir", type=Path, default=Path("models/trained/static_loso_v7")
    )
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_dir.mkdir(parents=True, exist_ok=True)

    session_ids = list(config["sessions"])
    external = load_external_dataset(Path(config["external"]))
    full_sessions: dict[str, StaticDataset] = {}
    train_views: dict[str, StaticDataset] = {}
    for session_id, directory in config["sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        assert_disjoint_sources(complete, external)
        full_sessions[session_id] = complete
        selection = selection_for_strategy(config["frame_selection"], complete.candidate_counts)
        train_views[session_id] = load_training_dataset(
            Path(directory), selection, source_group=session_id
        )

    all_metrics: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    direction_names: list[str] = []
    for direction in loso_directions(session_ids):
        evaluation_session = str(direction["evaluation_session"])
        train_sessions = [str(name) for name in direction["train_sessions"]]
        scope = f"loso_holdout_{evaluation_session}"
        direction_names.append(scope)
        train_datasets = [train_views[name] for name in train_sessions]
        for dataset in train_datasets:
            assert_disjoint_sources(dataset, full_sessions[evaluation_session])
        pipelines, member_seconds = train_ensemble(train_datasets, config)
        held_out = full_sessions[evaluation_session]
        metrics_rows, prediction_rows = evaluate_variants(
            scope,
            pipelines,
            member_seconds,
            held_out.shapes,
            held_out.labels,
            config,
            per_video=True,
        )
        for row in metrics_rows:
            row["train_sessions"] = train_sessions
            row["evaluation_role"] = "loso_heldout_session"
            print(json.dumps(row, ensure_ascii=False), flush=True)
        all_metrics.extend(metrics_rows)
        all_predictions.extend(prediction_rows)

    # Reference secondaire : train sur toutes les sessions, regard final sur
    # Data_val. Ce jeu est sature (23 images deja consultees) et ne sert plus
    # a departager les variantes.
    final_pipelines, final_seconds = train_ensemble(
        [train_views[name] for name in session_ids], config
    )
    external_metrics, external_predictions = evaluate_variants(
        "all_sessions_to_data_val",
        final_pipelines,
        final_seconds,
        external.shapes,
        external.labels,
        config,
        per_video=False,
    )
    for row in external_metrics:
        row["train_sessions"] = session_ids
        row["evaluation_role"] = "secondary_saturated_dev"
        print(json.dumps(row, ensure_ascii=False), flush=True)
    all_metrics.extend(external_metrics)
    all_predictions.extend(external_predictions)

    for member, pipeline in enumerate(final_pipelines):
        joblib.dump(pipeline, args.model_dir / f"member_{member}.joblib")

    tta_angles = [float(angle) for angle in config["tta_angles_degrees"]]
    latency = measure_latency(
        lambda sample: predict_proba_tta(final_pipelines, sample, tta_angles),
        external.shapes[:1],
        runs=200,
    )

    loso_rows = [row for row in all_metrics if str(row["scope"]).startswith("loso_")]
    best_variant = max(
        {str(row["variant"]) for row in loso_rows},
        key=lambda variant: (
            float(np.mean([
                float(row["accuracy"]) for row in loso_rows if row["variant"] == variant
            ])),
            float(np.mean([
                float(row["frame_macro_f1"]) for row in loso_rows if row["variant"] == variant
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
        "frame_selection": config["frame_selection"],
        "ensemble_seeds": int(config["ensemble_seeds"]),
        "tta_angles_degrees": tta_angles,
        "selection_metric": "loso_video_top1_then_frame_macro_f1",
        "best_loso_variant": best_variant,
        "metrics": all_metrics,
        "ensemble_tta_python_latency": latency,
        "notes": [
            "Data_val est une reference secondaire saturee, jamais un critere de selection.",
            "La latence mesuree est celle du pipeline sklearn complet (ensemble + TTA), pas un export ONNX.",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    save_loso_comparison(loso_rows, direction_names, args.output_dir / "loso-comparison.png")
    for scope in direction_names:
        best_rows = [
            row
            for row in all_predictions
            if row["scope"] == scope and row["variant"] == best_variant
        ]
        save_confusion_matrix(
            best_rows,
            np.asarray(STATIC_LABELS),
            args.output_dir / f"confusion-{scope}-{best_variant}.png",
        )
    print(json.dumps({key: result[key] for key in (
        "best_loso_variant", "ensemble_tta_python_latency"
    )}, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
