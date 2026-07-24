"""Budget de frames V9 : toutes les frames stables contre selection adaptative.

Le sweep V6 semblait montrer une saturation du budget de frames, mais il etait
mesure sur les 23 images de `Data_val`. La V9 rejoue la question avec la
metrique LOSO : selection adaptative 35 % avec 8 augmentations contre toutes
les frames stables avec 2 ou 4 augmentations, pour les deux configurations de
features issues de la V8 (`base` et `geo_right_hand`).
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import joblib
import numpy as np

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    load_external_dataset,
    load_training_dataset,
)
from ml.train_static_baselines import save_confusion_matrix
from ml.train_static_geo_v8 import (
    dataset_handedness,
    evaluate_variant,
    load_external_handedness,
    load_label_handedness,
    train_variant,
)
from ml.train_static_loso_v7 import loso_directions, save_loso_comparison
from ml.train_static_multisession_sweep import selection_for_strategy


def build_variant_views(
    config: dict[str, object],
    variant: dict[str, object],
    candidate_counts: dict[str, dict[str, int]],
    handedness_by_session: dict[str, dict[str, np.ndarray]],
) -> dict[str, tuple[StaticDataset, np.ndarray]]:
    """Charge les frames retenues par la selection propre a la variante."""
    views: dict[str, tuple[StaticDataset, np.ndarray]] = {}
    for session_id, directory in config["sessions"].items():
        selection = selection_for_strategy(
            variant["frame_selection"], candidate_counts[session_id]
        )
        dataset = load_training_dataset(Path(directory), selection, source_group=session_id)
        views[session_id] = (
            dataset,
            dataset_handedness(dataset, handedness_by_session[session_id]),
        )
    return views


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path("ml/configs/static_budget_v9_frames.json"))
    parser.add_argument("--output-dir", type=Path, default=Path("reports/static_budget_v9_frames"))
    parser.add_argument("--model-dir", type=Path, default=Path("models/trained/static_budget_v9"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_dir.mkdir(parents=True, exist_ok=True)

    session_ids = list(config["sessions"])
    external = load_external_dataset(Path(config["external"]))
    external_hand = load_external_handedness(Path(config["external"]))
    full_sessions: dict[str, StaticDataset] = {}
    candidate_counts: dict[str, dict[str, int]] = {}
    handedness_by_session: dict[str, dict[str, np.ndarray]] = {}
    full_handedness: dict[str, np.ndarray] = {}
    for session_id, directory in config["sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        assert_disjoint_sources(complete, external)
        full_sessions[session_id] = complete
        candidate_counts[session_id] = complete.candidate_counts
        handedness_by_session[session_id] = load_label_handedness(Path(directory))
        full_handedness[session_id] = dataset_handedness(
            complete, handedness_by_session[session_id]
        )

    variant_views = {
        name: build_variant_views(config, variant, candidate_counts, handedness_by_session)
        for name, variant in config["variants"].items()
    }

    all_metrics: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    direction_names: list[str] = []
    for direction in loso_directions(session_ids):
        evaluation_session = str(direction["evaluation_session"])
        train_sessions = [str(name) for name in direction["train_sessions"]]
        scope = f"loso_holdout_{evaluation_session}"
        direction_names.append(scope)
        held_out = full_sessions[evaluation_session]
        for variant_name, variant in config["variants"].items():
            datasets = [variant_views[variant_name][name] for name in train_sessions]
            for dataset, _ in datasets:
                assert_disjoint_sources(dataset, held_out)
            train_config = dict(config)
            train_config["augmentations_per_real_frame"] = variant[
                "augmentations_per_real_frame"
            ]
            pipeline, training_summary = train_variant(datasets, train_config, variant)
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
            metrics["real_frames"] = sum(len(dataset.labels) for dataset, _ in datasets)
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

    for variant_name, variant in config["variants"].items():
        datasets = [variant_views[variant_name][name] for name in session_ids]
        train_config = dict(config)
        train_config["augmentations_per_real_frame"] = variant["augmentations_per_real_frame"]
        pipeline, training_summary = train_variant(datasets, train_config, variant)
        if variant_name == best_variant_name:
            joblib.dump(pipeline, args.model_dir / f"mlp_{variant_name}.joblib")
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
        metrics["real_frames"] = sum(len(dataset.labels) for dataset, _ in datasets)
        metrics["train_sessions"] = session_ids
        metrics["evaluation_role"] = "secondary_saturated_dev"
        all_metrics.append(metrics)
        all_predictions.extend(rows)
        print(json.dumps(metrics, ensure_ascii=False), flush=True)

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
        "notes": [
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
        title="V9 — budget de frames réelles (LOSO)",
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
    print(json.dumps({"best_loso_variant": best_variant_name}, ensure_ascii=False))


if __name__ == "__main__":
    main()
