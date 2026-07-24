"""Premier test signer-independent (V12) : entraîné sur A, évalué sur B.

Les modèles candidats sont entraînés sur les deux sessions du signataire
principal (`session_001` + `session_002_outdoor`) puis évalués sur
`session_003_signer_b`, filmé par une autre personne à la morphologie de main
différente. Cette session n'entre jamais à l'entraînement : c'est la première
mesure de généralisation à un signataire inconnu du projet. `Data_val` sert de
référence secondaire. La température de calibration issue de la V11 est
appliquée pour rapporter la confiance sur le nouveau signataire.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from sklearn.pipeline import Pipeline

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    encode_hand_shapes,
    load_external_dataset,
    load_generated_dataset,
    load_training_dataset,
)
from ml.train_static_baselines import expected_calibration_error, save_confusion_matrix
from ml.train_static_geo_v8 import (
    dataset_handedness,
    evaluate_variant,
    load_external_handedness,
    load_label_handedness,
    variant_shapes,
)
from ml.train_static_loso_v7 import aggregate_per_video
from ml.train_static_multisession_sweep import selection_for_strategy
from ml.train_static_reject_v11 import apply_temperature
from ml.train_static_synthetic_v10 import (
    synthetic_training_examples,
    train_variant_with_synthetic,
)


def build_train_views(
    config: dict[str, object], variant: dict[str, object]
) -> list[tuple[StaticDataset, np.ndarray]]:
    views: list[tuple[StaticDataset, np.ndarray]] = []
    for session_id, directory in config["train_sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        selection = selection_for_strategy(
            variant["frame_selection"], complete.candidate_counts
        )
        selected = load_training_dataset(Path(directory), selection, source_group=session_id)
        handedness = dataset_handedness(selected, load_label_handedness(Path(directory)))
        views.append((selected, handedness))
    return views


def signer_b_video_probabilities(
    pipeline: Pipeline,
    signer_b: StaticDataset,
    handedness: np.ndarray,
    variant: dict[str, object],
) -> np.ndarray:
    """Probabilités agrégées par vidéo-lettre du signataire B."""
    shapes, _ = variant_shapes(signer_b.shapes, handedness, variant)
    features = encode_hand_shapes(shapes, feature_set=str(variant["feature_set"]))
    frame_probabilities = pipeline.predict_proba(features)
    return aggregate_per_video(frame_probabilities, signer_b.labels)


def calibration_report(probabilities: np.ndarray, temperature: float) -> dict[str, object]:
    """Confiance vidéo brute puis calibrée sur le nouveau signataire."""
    classes = np.asarray(STATIC_LABELS)
    true_indices = np.arange(len(STATIC_LABELS))  # une vidéo par lettre, dans l'ordre
    correct = classes[probabilities.argmax(axis=1)] == classes

    def scores(values: np.ndarray) -> dict[str, float]:
        picked = values[np.arange(len(true_indices)), true_indices]
        return {
            "mean_confidence": float(values.max(axis=1).mean()),
            "nll": float(-np.log(np.clip(picked, 1e-12, 1.0)).mean()),
            "ece_5_bins": expected_calibration_error(values.max(axis=1), correct),
        }

    return {
        "temperature": temperature,
        "uncalibrated": scores(probabilities),
        "calibrated": scores(apply_temperature(probabilities, temperature)),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--config", type=Path, default=Path("ml/configs/signer_independent_v12.json")
    )
    parser.add_argument(
        "--output-dir", type=Path, default=Path("reports/signer_independent_v12")
    )
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)

    signer_b_dir = Path(config["signer_b"]["feature_dir"])
    signer_b = load_training_dataset(
        signer_b_dir, 1_000_000, source_group=config["signer_b"]["session_id"]
    )
    signer_b_hand = dataset_handedness(signer_b, load_label_handedness(signer_b_dir))
    external = load_external_dataset(Path(config["external"]))
    external_hand = load_external_handedness(Path(config["external"]))
    generated = load_generated_dataset(
        Path(config["generated_feature_file"]), source_group="generated_static_v2"
    )
    temperature = float(config["calibration_temperature"])

    all_metrics: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    calibration: dict[str, object] = {}
    for variant_name, variant in config["variants"].items():
        train_views = build_train_views(config, variant)
        for dataset, _ in train_views:
            assert_disjoint_sources(dataset, signer_b)
        synthetic = None
        if bool(variant["use_synthetic"]):
            synthetic = synthetic_training_examples(
                generated,
                np.ones(len(generated.labels), dtype=bool),
                config,
                variant,
            )
        pipeline, training_summary = train_variant_with_synthetic(
            train_views, synthetic, config, variant
        )

        metrics, rows = evaluate_variant(
            "signer_b_holdout",
            variant_name,
            pipeline,
            signer_b.shapes,
            signer_b_hand,
            signer_b.labels,
            variant,
            per_video=True,
        )
        metrics.update(training_summary)
        metrics["evaluation_role"] = "signer_independent_holdout"
        all_metrics.append(metrics)
        all_predictions.extend(rows)
        video_probabilities = signer_b_video_probabilities(
            pipeline, signer_b, signer_b_hand, variant
        )
        calibration[variant_name] = calibration_report(video_probabilities, temperature)

        ext_metrics, ext_rows = evaluate_variant(
            "data_val_reference",
            variant_name,
            pipeline,
            external.shapes,
            external_hand,
            external.labels,
            variant,
            per_video=False,
        )
        ext_metrics.update(training_summary)
        ext_metrics["evaluation_role"] = "secondary_saturated_dev"
        all_metrics.append(ext_metrics)
        all_predictions.extend(ext_rows)
        print(json.dumps({k: metrics[k] for k in ("model", "accuracy", "macro_f1",
              "top3_accuracy", "frame_accuracy")}, ensure_ascii=False), flush=True)

    with (args.output_dir / "predictions.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(all_predictions[0]))
        writer.writeheader()
        writer.writerows(all_predictions)

    signer_rows = [row for row in all_metrics if row["scope"] == "signer_b_holdout"]
    best_variant = max(
        signer_rows,
        key=lambda row: (float(row["accuracy"]), float(row["macro_f1"])),
    )["variant"]

    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "protocol": "signer_independent_holdout",
        "train_sessions": list(config["train_sessions"]),
        "signer_b_session": config["signer_b"]["session_id"],
        "signer_b_note": "second signataire, morphologie differente, jamais au train",
        "calibration_temperature": temperature,
        "best_signer_b_variant": best_variant,
        "metrics": all_metrics,
        "calibration": calibration,
        "notes": [
            "session_003_signer_b n'entre jamais a l'entrainement : premiere mesure signer-independent.",
            "Data_val reste une reference secondaire saturee.",
            "J/P/Z du signataire B ne sont pas revises : evaluation statique uniquement.",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    names = list(config["variants"])
    signer_by_variant = {row["variant"]: row for row in signer_rows}
    ref_by_variant = {
        row["variant"]: row
        for row in all_metrics
        if row["scope"] == "data_val_reference"
    }
    figure, axis = plt.subplots(figsize=(11, 6))
    x = np.arange(len(names))
    width = 0.26
    series = [
        ("Signer B — vidéo", [float(signer_by_variant[n]["accuracy"]) for n in names], "#2563eb"),
        ("Signer B — frame", [float(signer_by_variant[n]["frame_accuracy"]) for n in names], "#93b4ff"),
        ("Data_val (réf. signant A)", [float(ref_by_variant[n]["accuracy"]) for n in names], "#94a3b8"),
    ]
    for offset, (label, values, color) in enumerate(series):
        positions = x + (offset - 1) * width
        axis.bar(positions, values, width, label=label, color=color)
        for position, value in zip(positions, values, strict=True):
            axis.text(position, value + 0.01, f"{value:.1%}", ha="center", fontsize=8)
    axis.set_xticks(x, names, rotation=12, ha="right")
    axis.set_ylim(0, 1.12)
    axis.set_ylabel("Top-1")
    axis.set_title("V12 — premier test signer-independent (entraîné sur A, évalué sur B)")
    axis.grid(axis="y", alpha=0.25)
    axis.legend()
    figure.tight_layout()
    figure.savefig(args.output_dir / "signer-independent-comparison.png", dpi=180)
    plt.close(figure)

    best_rows = [
        row
        for row in all_predictions
        if row["scope"] == "signer_b_holdout" and row["variant"] == best_variant
    ]
    save_confusion_matrix(
        best_rows, np.asarray(STATIC_LABELS), args.output_dir / f"confusion-signer-b-{best_variant}.png"
    )
    print(json.dumps({"best_signer_b_variant": best_variant,
                      "calibration_best": calibration[best_variant]}, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
