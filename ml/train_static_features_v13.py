"""V13 — quels features géométriques transfèrent entre personnes ?

Le test signer-independent V12 a révélé un paradoxe : les distances
géométriques (`geo_v1`) améliorent la métrique mono-signataire (LOSO) mais
dégradent le transfert vers une autre personne, car elles encodent la
morphologie de la main. La V13 teste l'hypothèse que les angles sont
invariants à la morphologie en comparant quatre jeux de features sur les
**trois** signaux d'évaluation à la fois :

- LOSO inter-sessions (même signataire, conditions différentes) ;
- signataire B (autre personne, jamais au train) — le signal décisif ;
- `Data_val` (référence secondaire saturée).

Chaque jeu est entraîné sur `session_001` + `session_002_outdoor`. La
sélection privilégie le top-1 vidéo du signataire B, puis la moyenne LOSO.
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

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    load_external_dataset,
    load_training_dataset,
)
from ml.train_static_geo_v8 import (
    dataset_handedness,
    evaluate_variant,
    load_external_handedness,
    load_label_handedness,
    train_variant,
)
from ml.train_static_loso_v7 import loso_directions
from ml.train_static_multisession_sweep import selection_for_strategy


def variant_config(config: dict[str, object], feature_set: str) -> dict[str, object]:
    return {
        "feature_set": feature_set,
        "augmentation_profile": str(config["augmentation_profile"]),
        "canonicalize_right_hand": bool(config["canonicalize_right_hand"]),
        "augmentations_per_real_frame": int(config["augmentations_per_real_frame"]),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path("ml/configs/static_features_v13.json"))
    parser.add_argument("--output-dir", type=Path, default=Path("reports/static_features_v13"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)

    session_ids = list(config["train_sessions"])
    external = load_external_dataset(Path(config["external"]))
    external_hand = load_external_handedness(Path(config["external"]))
    signer_b_dir = Path(config["signer_b"]["feature_dir"])
    signer_b = load_training_dataset(signer_b_dir, 1_000_000, source_group=config["signer_b"]["session_id"])
    signer_b_hand = dataset_handedness(signer_b, load_label_handedness(signer_b_dir))

    full_sessions: dict[str, StaticDataset] = {}
    full_handedness: dict[str, np.ndarray] = {}
    train_views: dict[str, tuple[StaticDataset, np.ndarray]] = {}
    for session_id, directory in config["train_sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        assert_disjoint_sources(complete, external)
        assert_disjoint_sources(complete, signer_b)
        by_label = load_label_handedness(Path(directory))
        full_sessions[session_id] = complete
        full_handedness[session_id] = dataset_handedness(complete, by_label)
        selection = selection_for_strategy(config["frame_selection"], complete.candidate_counts)
        selected = load_training_dataset(Path(directory), selection, source_group=session_id)
        train_views[session_id] = (selected, dataset_handedness(selected, by_label))

    all_metrics: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    for feature_set in config["feature_sets"]:
        variant = variant_config(config, feature_set)
        # LOSO inter-sessions : chaque session tenue a l'ecart une fois.
        for direction in loso_directions(session_ids):
            evaluation_session = str(direction["evaluation_session"])
            train_sessions = [str(name) for name in direction["train_sessions"]]
            held_out = full_sessions[evaluation_session]
            datasets = [train_views[name] for name in train_sessions]
            pipeline, summary = train_variant(datasets, config, variant)
            metrics, rows = evaluate_variant(
                f"loso_holdout_{evaluation_session}", feature_set, pipeline,
                held_out.shapes, full_handedness[evaluation_session], held_out.labels,
                variant, per_video=True,
            )
            metrics.update(summary)
            metrics["evaluation_role"] = "loso_heldout_session"
            all_metrics.append(metrics)
            all_predictions.extend(rows)

        # Entrainement sur les deux sessions, evalue sur signataire B et Data_val.
        datasets = [train_views[name] for name in session_ids]
        pipeline, summary = train_variant(datasets, config, variant)
        for scope, shapes, hand, labels, per_video, role in (
            ("signer_b_holdout", signer_b.shapes, signer_b_hand, signer_b.labels, True, "signer_independent_holdout"),
            ("data_val_reference", external.shapes, external_hand, external.labels, False, "secondary_saturated_dev"),
        ):
            metrics, rows = evaluate_variant(
                scope, feature_set, pipeline, shapes, hand, labels, variant, per_video=per_video
            )
            metrics.update(summary)
            metrics["evaluation_role"] = role
            all_metrics.append(metrics)
            all_predictions.extend(rows)
        signer_row = next(
            m for m in all_metrics if m["scope"] == "signer_b_holdout" and m["variant"] == feature_set
        )
        loso_rows = [
            m for m in all_metrics if str(m["scope"]).startswith("loso_") and m["variant"] == feature_set
        ]
        print(json.dumps({
            "feature_set": feature_set,
            "feature_dim": summary["feature_dim"],
            "signer_b_top1": round(float(signer_row["accuracy"]), 3),
            "loso_mean_top1": round(float(np.mean([float(m["accuracy"]) for m in loso_rows])), 3),
        }, ensure_ascii=False), flush=True)

    def mean_scope(feature_set: str, prefix: str, key: str) -> float:
        rows = [m for m in all_metrics if str(m["scope"]).startswith(prefix) and m["variant"] == feature_set]
        return float(np.mean([float(m[key]) for m in rows])) if rows else 0.0

    def scope_value(feature_set: str, scope: str, key: str) -> float:
        row = next(m for m in all_metrics if m["scope"] == scope and m["variant"] == feature_set)
        return float(row[key])

    best_feature_set = max(
        list(config["feature_sets"]),
        key=lambda fs: (
            scope_value(fs, "signer_b_holdout", "accuracy"),
            scope_value(fs, "signer_b_holdout", "macro_f1"),
            mean_scope(fs, "loso_", "accuracy"),
        ),
    )

    with (args.output_dir / "predictions.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(all_predictions[0]))
        writer.writeheader()
        writer.writerows(all_predictions)

    def feature_dim(feature_set: str) -> int:
        return next(int(m["feature_dim"]) for m in all_metrics if m["variant"] == feature_set)

    summary_table = {
        fs: {
            "feature_dim": feature_dim(fs),
            "loso_mean_top1": round(mean_scope(fs, "loso_", "accuracy"), 4),
            "loso_mean_frame_f1": round(mean_scope(fs, "loso_", "frame_macro_f1"), 4),
            "signer_b_top1": round(scope_value(fs, "signer_b_holdout", "accuracy"), 4),
            "signer_b_frame_top1": round(scope_value(fs, "signer_b_holdout", "frame_accuracy"), 4),
            "data_val_top1": round(scope_value(fs, "data_val_reference", "accuracy"), 4),
        }
        for fs in config["feature_sets"]
    }
    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "protocol": "three_way_loso_signerB_dataval",
        "selection_metric": "signer_b_top1_then_macro_f1_then_loso_mean",
        "best_feature_set": best_feature_set,
        "summary": summary_table,
        "metrics": all_metrics,
        "notes": [
            "signer_b est le seul signal cross-personne : critere de selection principal.",
            "Data_val reste une reference secondaire saturee.",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    names = list(config["feature_sets"])
    figure, axis = plt.subplots(figsize=(11, 6))
    x = np.arange(len(names))
    width = 0.26
    series = [
        ("Signataire B (cross-personne)", [summary_table[n]["signer_b_top1"] for n in names], "#1559e8"),
        ("LOSO moyen (même personne)", [summary_table[n]["loso_mean_top1"] for n in names], "#16a34a"),
        ("Data_val (référence)", [summary_table[n]["data_val_top1"] for n in names], "#94a3b8"),
    ]
    for offset, (label, values, color) in enumerate(series):
        positions = x + (offset - 1) * width
        axis.bar(positions, values, width, label=label, color=color)
        for position, value in zip(positions, values, strict=True):
            axis.text(position, value + 0.01, f"{value:.1%}", ha="center", fontsize=8)
    axis.set_xticks(x, names)
    axis.set_ylim(0, 1.12)
    axis.set_ylabel("Top-1")
    axis.set_title("V13 — features géométriques : même personne vs autre personne")
    axis.grid(axis="y", alpha=0.25)
    axis.legend()
    figure.tight_layout()
    figure.savefig(args.output_dir / "feature-comparison.png", dpi=180)
    plt.close(figure)

    print(json.dumps({"best_feature_set": best_feature_set, "summary": summary_table},
                     indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
