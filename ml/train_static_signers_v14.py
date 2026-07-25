"""V14 — validation croisée inter-signataires, puis modèle final multi-signataires.

Le signataire B ayant donné son accord pour l'entraînement, il n'existe plus de
personne tenue à l'écart : le score « signataire jamais vu » de la V12/V13 ne
peut plus être mesuré directement sur le modèle livré.

Ce module applique donc le protocole standard :

1. **Estimation** — validation croisée *leave-one-subject-out* : chaque
   signataire est retiré de l'entraînement à tour de rôle et sert de test.
   La moyenne des plis est l'estimation honnête de ce que le modèle fait
   face à une nouvelle personne.
2. **Déploiement** — le modèle final est réentraîné sur *toutes* les données.
   Il devrait être meilleur en pratique, mais son score ne peut plus être
   mesuré sur une personne inconnue : c'est l'estimation du point 1 qui est
   rapportée.

Attention à l'asymétrie : `subject_001` fournit deux sessions, `subject_002`
une seule. Le pli qui s'entraîne sur `subject_002` dispose donc de bien moins
de données ; les deux plis sont rapportés séparément pour rester lisibles.
"""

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
from skl2onnx import to_onnx

from ml.static_dataset import (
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
from ml.train_static_multisession_sweep import selection_for_strategy

SessionView = tuple[StaticDataset, np.ndarray]


def session_directories(config: dict[str, object]) -> dict[str, str]:
    """Aplati les sujets en un dictionnaire session -> répertoire."""
    flat: dict[str, str] = {}
    for sessions in config["subjects"].values():
        flat.update(sessions)
    return flat


def subject_of(config: dict[str, object], session_id: str) -> str:
    for subject, sessions in config["subjects"].items():
        if session_id in sessions:
            return subject
    raise KeyError(session_id)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path("ml/configs/static_signers_v14.json"))
    parser.add_argument("--output-dir", type=Path, default=Path("reports/static_signers_v14"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    model_dir = Path(str(config["model_dir"]))
    model_dir.mkdir(parents=True, exist_ok=True)

    variant = {
        "feature_set": str(config["feature_set"]),
        "augmentation_profile": str(config["augmentation_profile"]),
        "canonicalize_right_hand": bool(config["canonicalize_right_hand"]),
        "augmentations_per_real_frame": int(config["augmentations_per_real_frame"]),
    }

    external = load_external_dataset(Path(config["external"]))
    external_hand = load_external_handedness(Path(config["external"]))

    # Chaque session est chargée deux fois : complète (évaluation) et
    # sous-échantillonnée selon la stratégie de frames (entraînement).
    full: dict[str, StaticDataset] = {}
    full_hand: dict[str, np.ndarray] = {}
    train_views: dict[str, SessionView] = {}
    for session_id, directory in session_directories(config).items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        assert_disjoint_sources(complete, external)
        by_label = load_label_handedness(Path(directory))
        full[session_id] = complete
        full_hand[session_id] = dataset_handedness(complete, by_label)
        selection = selection_for_strategy(config["frame_selection"], complete.candidate_counts)
        selected = load_training_dataset(Path(directory), selection, source_group=session_id)
        train_views[session_id] = (selected, dataset_handedness(selected, by_label))

    all_metrics: list[dict[str, object]] = []
    all_predictions: list[dict[str, object]] = []
    fold_summaries: list[dict[str, object]] = []

    # --- 1. Validation croisée leave-one-subject-out -----------------------
    for held_out_subject, held_out_sessions in config["subjects"].items():
        train_sessions = [s for s in session_directories(config) if s not in held_out_sessions]
        datasets = [train_views[s] for s in train_sessions]
        pipeline, summary = train_variant(datasets, config, variant)

        session_scores: list[float] = []
        for session_id in held_out_sessions:
            metrics, rows = evaluate_variant(
                f"heldout_{session_id}", "base", pipeline,
                full[session_id].shapes, full_hand[session_id], full[session_id].labels,
                variant, per_video=True,
            )
            metrics.update(summary)
            metrics["evaluation_role"] = "leave_one_subject_out"
            metrics["held_out_subject"] = held_out_subject
            metrics["train_sessions"] = ",".join(train_sessions)
            all_metrics.append(metrics)
            all_predictions.extend(rows)
            session_scores.append(float(metrics["accuracy"]))

        fold_summaries.append({
            "held_out_subject": held_out_subject,
            "held_out_sessions": list(held_out_sessions),
            "train_sessions": train_sessions,
            "training_examples": int(summary["training_examples"]),
            "top1_per_session": [round(s, 4) for s in session_scores],
            "top1_mean": round(float(np.mean(session_scores)), 4),
        })
        print(json.dumps({
            "fold_held_out": held_out_subject,
            "top1_mean": round(float(np.mean(session_scores)), 3),
            "training_examples": int(summary["training_examples"]),
        }, ensure_ascii=False), flush=True)

    cross_signer_estimate = float(np.mean([f["top1_mean"] for f in fold_summaries]))

    # --- 2. Modèle final entraîné sur tous les signataires -----------------
    every_session = list(session_directories(config))
    final_pipeline, final_summary = train_variant(
        [train_views[s] for s in every_session], config, variant
    )

    # Contrôle de bonne foi : le modèle final a vu ces données, ce score ne
    # mesure donc pas la généralisation. Il sert seulement à détecter un
    # entraînement raté.
    for session_id in every_session:
        metrics, _ = evaluate_variant(
            f"fit_check_{session_id}", "base", final_pipeline,
            full[session_id].shapes, full_hand[session_id], full[session_id].labels,
            variant, per_video=True,
        )
        metrics.update(final_summary)
        metrics["evaluation_role"] = "seen_in_training_not_a_generalisation_measure"
        all_metrics.append(metrics)

    external_metrics, _ = evaluate_variant(
        "data_val_reference", "base", final_pipeline,
        external.shapes, external_hand, external.labels, variant, per_video=False,
    )
    external_metrics.update(final_summary)
    external_metrics["evaluation_role"] = "secondary_saturated_dev"
    all_metrics.append(external_metrics)

    # --- 3. Sérialisation + parité ONNX -----------------------------------
    joblib.dump(final_pipeline, model_dir / "mlp.joblib")
    reference_features = external.features.astype(np.float32)
    started = time.perf_counter()
    onnx_model = to_onnx(
        final_pipeline,
        reference_features[:1],
        target_opset=18,
        options={id(final_pipeline[-1]): {"zipmap": False}},
    )
    (model_dir / "mlp.onnx").write_bytes(onnx_model.SerializeToString())
    runtime = ort.InferenceSession(str(model_dir / "mlp.onnx"), providers=["CPUExecutionProvider"])
    outputs = runtime.run(None, {runtime.get_inputs()[0].name: reference_features})
    sklearn_probabilities = final_pipeline.predict_proba(external.features)
    parity_error = float(np.max(np.abs(np.asarray(outputs[1]) - sklearn_probabilities)))
    labels_equal = bool(
        np.array_equal(np.asarray(outputs[0]).astype(str), final_pipeline.predict(external.features))
    )
    export_seconds = round(time.perf_counter() - started, 3)

    with (args.output_dir / "predictions.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(all_predictions[0]))
        writer.writeheader()
        writer.writerows(all_predictions)

    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "protocol": "leave_one_subject_out_then_train_on_all",
        "reported_metric": "cross_signer_estimate_from_loso_folds",
        "cross_signer_estimate": round(cross_signer_estimate, 4),
        "folds": fold_summaries,
        "final_model": {
            "trained_on": every_session,
            "training_examples": int(final_summary["training_examples"]),
            "feature_dim": int(final_summary["feature_dim"]),
            "onnx_parity_max_abs_error": parity_error,
            "onnx_labels_match": labels_equal,
            "export_seconds": export_seconds,
            "path": str(model_dir),
        },
        "metrics": all_metrics,
        "notes": [
            "Le modele final a vu les deux signataires : aucun score sur personne inconnue ne peut plus etre mesure sur lui.",
            "Le chiffre rapporte est l'estimation issue des plis leave-one-subject-out.",
            "Les plis sont asymetriques : subject_001 fournit deux sessions, subject_002 une seule.",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    labels = [f"{f['held_out_subject']}\n(tenu a l'ecart)" for f in fold_summaries]
    values = [f["top1_mean"] for f in fold_summaries]
    figure, axis = plt.subplots(figsize=(8, 5))
    bars = axis.bar(labels, values, color=["#1559e8", "#d85e3c"], width=0.5)
    for bar, value in zip(bars, values, strict=True):
        axis.text(bar.get_x() + bar.get_width() / 2, value + 0.015, f"{value:.1%}",
                  ha="center", fontweight="bold")
    axis.axhline(cross_signer_estimate, ls="--", color="#555",
                 label=f"Estimation moyenne : {cross_signer_estimate:.1%}")
    axis.set_ylim(0, 1.1)
    axis.set_ylabel("Top-1 par video")
    axis.set_title("V14 — validation croisee inter-signataires")
    axis.grid(axis="y", alpha=0.25)
    axis.legend()
    figure.tight_layout()
    figure.savefig(args.output_dir / "cross-signer-folds.png", dpi=180)
    plt.close(figure)

    print(json.dumps({
        "cross_signer_estimate": round(cross_signer_estimate, 4),
        "folds": fold_summaries,
        "onnx_parity_max_abs_error": parity_error,
        "onnx_labels_match": labels_equal,
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
