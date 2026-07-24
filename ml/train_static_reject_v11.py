"""Calibration par temperature et rejet `unknown` (V11, levier 7).

Les negatifs proviennent de donnees deja enregistrees : frames de transition a
fort mouvement des lettres statiques et segments exclus du `training_mask` des
lettres dynamiques J/P/Z. Ce sont des negatifs bruites — certains restent
proches d'une vraie pose — et ils sont documentes comme tels.

Protocole par direction LOSO : le modele lettres est entraine sur la session
de train ; la temperature est ajustee sur la session tenue a l'ecart de
L'AUTRE direction puis appliquee ici (aucune fuite). Le balayage de seuil
mesure couverture, precision sur les frames acceptees et taux d'acceptation
des negatifs. Une variante 24 classes entraine en plus une classe `UNKNOWN`
sur les negatifs des sessions de train uniquement.
"""

from __future__ import annotations

import argparse
import json
import string
import time
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.optimize import minimize_scalar
from sklearn.pipeline import Pipeline

from ml.extract_landmarks import DYNAMIC_LETTERS
from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    augment_training_shapes,
    encode_hand_shapes,
    load_training_dataset,
    select_diverse_indices,
)
from ml.train_static_baselines import expected_calibration_error
from ml.train_static_geo_v8 import (
    build_training_data,
    dataset_handedness,
    load_label_handedness,
    variant_shapes,
)
from ml.train_static_loso_v7 import aggregate_per_video, loso_directions
from ml.train_static_multisession_sweep import build_pipeline, selection_for_strategy


def apply_temperature(probabilities: np.ndarray, temperature: float) -> np.ndarray:
    """Adoucit ou durcit les probabilites : p^(1/T) renormalise."""
    if temperature <= 0:
        raise ValueError("La temperature doit etre strictement positive")
    scaled = np.clip(probabilities, 1e-12, 1.0) ** (1.0 / temperature)
    return scaled / scaled.sum(axis=1, keepdims=True)


def fit_temperature(probabilities: np.ndarray, true_indices: np.ndarray) -> float:
    """Minimise la NLL des lettres reelles sur un jeu de calibration."""

    def negative_log_likelihood(log_temperature: float) -> float:
        calibrated = apply_temperature(probabilities, float(np.exp(log_temperature)))
        picked = calibrated[np.arange(len(true_indices)), true_indices]
        return float(-np.log(np.clip(picked, 1e-12, 1.0)).mean())

    result = minimize_scalar(negative_log_likelihood, bounds=(-2.5, 2.5), method="bounded")
    return float(np.exp(result.x))


def load_negative_shapes(
    feature_dir: Path, motion_percentile: float
) -> tuple[np.ndarray, dict[str, int]]:
    """Poses reelles « pas une lettre tenue » deja presentes dans les archives."""
    parts: list[np.ndarray] = []
    counts: dict[str, int] = {}
    for label in string.ascii_uppercase:
        with np.load(feature_dir / f"{label}.npz") as archive:
            finite = np.isfinite(archive["hand_shape"]).all(axis=(1, 2))
            usable = archive["valid"] & archive["sequence_mask"] & finite
            if label in DYNAMIC_LETTERS:
                included = usable & ~archive["training_mask"]
            else:
                transitional = usable & ~archive["stable_mask"]
                if not transitional.any():
                    counts[label] = 0
                    continue
                threshold = np.percentile(
                    archive["motion"][transitional], motion_percentile
                )
                included = transitional & (archive["motion"] >= threshold)
            shapes = archive["hand_shape"][included].astype(np.float32)
        counts[label] = len(shapes)
        if len(shapes):
            parts.append(shapes)
    if not parts:
        raise ValueError(f"Aucun negatif extrait de {feature_dir}")
    return np.concatenate(parts), counts


def rejection_sweep(
    letter_probabilities: np.ndarray,
    letter_labels: np.ndarray,
    negative_probabilities: np.ndarray,
    thresholds: list[float],
) -> list[dict[str, float]]:
    classes = np.asarray(STATIC_LABELS)
    predicted = classes[letter_probabilities.argmax(axis=1)]
    confidence = letter_probabilities.max(axis=1)
    negative_confidence = negative_probabilities.max(axis=1)
    rows = []
    for threshold in thresholds:
        accepted = confidence >= threshold
        coverage = float(accepted.mean())
        accuracy = (
            float((predicted[accepted] == letter_labels[accepted]).mean())
            if accepted.any()
            else 0.0
        )
        rows.append(
            {
                "threshold": float(threshold),
                "letter_coverage": coverage,
                "accuracy_on_accepted": accuracy,
                "negative_acceptance": float((negative_confidence >= threshold).mean()),
            }
        )
    return rows


def recommend_threshold(
    sweeps_by_direction: dict[str, list[dict[str, float]]],
    thresholds: list[float],
    max_false_positive_rate: float,
) -> dict[str, object]:
    """Plus petit seuil dont les faux positifs restent sous la cible partout."""
    for threshold in thresholds:
        rows = [
            next(row for row in sweep if row["threshold"] == threshold)
            for sweep in sweeps_by_direction.values()
        ]
        if all(row["negative_acceptance"] <= max_false_positive_rate for row in rows):
            return {
                "threshold": float(threshold),
                "meets_target": True,
                "per_direction": {
                    name: next(row for row in sweep if row["threshold"] == threshold)
                    for name, sweep in sweeps_by_direction.items()
                },
            }
    last = thresholds[-1]
    return {
        "threshold": float(last),
        "meets_target": False,
        "per_direction": {
            name: next(row for row in sweep if row["threshold"] == last)
            for name, sweep in sweeps_by_direction.items()
        },
    }


def train_letters_model(
    datasets: list[tuple[StaticDataset, np.ndarray]],
    config: dict[str, object],
) -> Pipeline:
    model_config = config["model_config"]
    train_config = dict(config)
    train_config["augmentations_per_real_frame"] = model_config[
        "augmentations_per_real_frame"
    ]
    features, labels, _ = build_training_data(datasets, train_config, model_config)
    pipeline = build_pipeline(config, int(config["seed"]))
    pipeline.fit(features, labels)
    if tuple(pipeline.classes_) != STATIC_LABELS:
        raise RuntimeError("Ordre de classes inattendu")
    return pipeline


def train_unknown_model(
    datasets: list[tuple[StaticDataset, np.ndarray]],
    negatives: np.ndarray,
    config: dict[str, object],
) -> Pipeline:
    model_config = config["model_config"]
    unknown = config["unknown"]
    train_config = dict(config)
    train_config["augmentations_per_real_frame"] = model_config[
        "augmentations_per_real_frame"
    ]
    features, labels, _ = build_training_data(datasets, train_config, model_config)
    capped = negatives
    if len(negatives) > int(unknown["max_per_session"]):
        selected = select_diverse_indices(negatives, int(unknown["max_per_session"]))
        capped = negatives[selected]
    negative_features, negative_labels = augment_training_shapes(
        capped,
        np.full(len(capped), str(unknown["label"])),
        int(unknown["augmentations"]),
        int(config["seed"]) + 900,
        str(model_config["augmentation_profile"]),
        feature_set=str(model_config["feature_set"]),
    )
    pipeline = build_pipeline(config, int(config["seed"]))
    pipeline.fit(
        np.concatenate([features, negative_features]),
        np.concatenate([labels, negative_labels]),
    )
    return pipeline


def encode_for_model(
    shapes: np.ndarray, handedness: np.ndarray, config: dict[str, object]
) -> np.ndarray:
    model_config = config["model_config"]
    adjusted, _ = variant_shapes(shapes, handedness, model_config)
    return encode_hand_shapes(adjusted, feature_set=str(model_config["feature_set"]))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--config", type=Path, default=Path("ml/configs/static_reject_v11_calibration.json")
    )
    parser.add_argument(
        "--output-dir", type=Path, default=Path("reports/static_reject_v11_calibration")
    )
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    model_config = config["model_config"]
    args.output_dir.mkdir(parents=True, exist_ok=True)
    classes = np.asarray(STATIC_LABELS)
    class_index = {label: index for index, label in enumerate(STATIC_LABELS)}

    session_ids = list(config["sessions"])
    full_sessions: dict[str, StaticDataset] = {}
    train_views: dict[str, tuple[StaticDataset, np.ndarray]] = {}
    full_handedness: dict[str, np.ndarray] = {}
    negatives: dict[str, np.ndarray] = {}
    negative_counts: dict[str, dict[str, int]] = {}
    for session_id, directory in config["sessions"].items():
        complete = load_training_dataset(Path(directory), 1_000_000, source_group=session_id)
        by_label = load_label_handedness(Path(directory))
        full_sessions[session_id] = complete
        full_handedness[session_id] = dataset_handedness(complete, by_label)
        selection = selection_for_strategy(
            model_config["frame_selection"], complete.candidate_counts
        )
        selected = load_training_dataset(Path(directory), selection, source_group=session_id)
        train_views[session_id] = (selected, dataset_handedness(selected, by_label))
        negatives[session_id], negative_counts[session_id] = load_negative_shapes(
            Path(directory), float(config["negative_motion_percentile"])
        )

    directions = {
        f"loso_holdout_{direction['evaluation_session']}": direction
        for direction in loso_directions(session_ids)
    }
    raw: dict[str, dict[str, np.ndarray]] = {}
    unknown_results: dict[str, dict[str, object]] = {}
    for scope, direction in directions.items():
        evaluation_session = str(direction["evaluation_session"])
        train_sessions = [str(name) for name in direction["train_sessions"]]
        datasets = [train_views[name] for name in train_sessions]
        held_out = full_sessions[evaluation_session]
        started = time.perf_counter()
        letters_model = train_letters_model(datasets, config)
        letter_features = encode_for_model(
            held_out.shapes, full_handedness[evaluation_session], config
        )
        # Le handedness des negatifs n'est pas conserve frame a frame ici :
        # les sessions sont main droite (7114/7115), aucun miroir n'est applique.
        negative_features = encode_hand_shapes(
            negatives[evaluation_session], feature_set=str(model_config["feature_set"])
        )
        raw[scope] = {
            "letter_probabilities": letters_model.predict_proba(letter_features),
            "letter_labels": held_out.labels,
            "negative_probabilities": letters_model.predict_proba(negative_features),
        }
        train_negatives = np.concatenate([negatives[name] for name in train_sessions])
        unknown_model = train_unknown_model(datasets, train_negatives, config)
        unknown_label = str(config["unknown"]["label"])
        unknown_letter_probs = unknown_model.predict_proba(letter_features)
        unknown_classes = unknown_model.classes_.astype(str)
        video_probs = aggregate_per_video(unknown_letter_probs, held_out.labels)
        video_predicted = unknown_classes[video_probs.argmax(axis=1)]
        frame_predicted = unknown_classes[unknown_letter_probs.argmax(axis=1)]
        negative_predicted = unknown_classes[
            unknown_model.predict_proba(negative_features).argmax(axis=1)
        ]
        unknown_results[scope] = {
            "letters_video_top1": float((video_predicted == classes).mean()),
            "letters_frame_accuracy": float(
                (frame_predicted == held_out.labels).mean()
            ),
            "letter_frames_sent_to_unknown": float(
                (frame_predicted == unknown_label).mean()
            ),
            "negative_rejection_rate": float(
                (negative_predicted == unknown_label).mean()
            ),
            "training_seconds_total": round(time.perf_counter() - started, 3),
        }
        print(json.dumps({scope: unknown_results[scope]}, ensure_ascii=False), flush=True)

    scope_names = list(directions)
    temperatures = {}
    for scope in scope_names:
        true_indices = np.asarray(
            [class_index[label] for label in raw[scope]["letter_labels"]]
        )
        temperatures[scope] = fit_temperature(
            raw[scope]["letter_probabilities"], true_indices
        )

    calibration_metrics: dict[str, dict[str, float]] = {}
    sweeps: dict[str, list[dict[str, float]]] = {}
    for scope in scope_names:
        other = next(name for name in scope_names if name != scope)
        cross_temperature = temperatures[other]
        probabilities = raw[scope]["letter_probabilities"]
        labels = raw[scope]["letter_labels"]
        true_indices = np.asarray([class_index[label] for label in labels])
        correct = classes[probabilities.argmax(axis=1)] == labels

        def scores(values: np.ndarray) -> dict[str, float]:
            picked = values[np.arange(len(true_indices)), true_indices]
            return {
                "nll": float(-np.log(np.clip(picked, 1e-12, 1.0)).mean()),
                "ece_5_bins": expected_calibration_error(values.max(axis=1), correct),
            }

        calibrated = apply_temperature(probabilities, cross_temperature)
        calibration_metrics[scope] = {
            "temperature_self": round(temperatures[scope], 4),
            "temperature_applied_cross": round(cross_temperature, 4),
            "uncalibrated": scores(probabilities),
            "cross_calibrated": scores(calibrated),
            "self_calibrated_oracle": scores(
                apply_temperature(probabilities, temperatures[scope])
            ),
        }
        sweeps[scope] = rejection_sweep(
            calibrated,
            labels,
            apply_temperature(raw[scope]["negative_probabilities"], cross_temperature),
            [float(value) for value in config["thresholds"]],
        )

    recommendation = recommend_threshold(
        sweeps,
        [float(value) for value in config["thresholds"]],
        float(config["max_negative_false_positive_rate"]),
    )

    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "protocol": "leave_one_session_out",
        "model_config": model_config,
        "negative_motion_percentile": config["negative_motion_percentile"],
        "negative_counts": negative_counts,
        "temperatures": {name: round(value, 4) for name, value in temperatures.items()},
        "recommended_temperature_for_deployment": round(
            float(np.mean(list(temperatures.values()))), 4
        ),
        "calibration": calibration_metrics,
        "rejection_sweeps": sweeps,
        "recommended_threshold": recommendation,
        "unknown_class_variant": unknown_results,
        "notes": [
            "Les negatifs sont bruites : transitions a fort mouvement et retours J/P/Z, pas des gestes hors vocabulaire varies.",
            "La temperature appliquee a chaque direction est ajustee sur l'autre direction (aucune fuite).",
            "Il n'existe pas encore de negatifs no_hand : l'absence de main est geree en amont par MediaPipe.",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    figure, axes = plt.subplots(1, len(scope_names), figsize=(13, 5.2), sharey=True)
    for axis, scope in zip(np.atleast_1d(axes), scope_names, strict=True):
        rows = sweeps[scope]
        thresholds = [row["threshold"] for row in rows]
        axis.plot(thresholds, [row["accuracy_on_accepted"] for row in rows],
                  marker="o", color="#2563eb", label="Précision (frames acceptées)")
        axis.plot(thresholds, [row["letter_coverage"] for row in rows],
                  marker="s", color="#16a34a", label="Couverture lettres")
        axis.plot(thresholds, [row["negative_acceptance"] for row in rows],
                  marker="^", color="#f97316", label="Négatifs acceptés")
        axis.axhline(float(config["max_negative_false_positive_rate"]),
                     color="#f97316", linestyle=":", alpha=0.6)
        axis.axvline(recommendation["threshold"], color="#64748b", linestyle="--", alpha=0.6)
        axis.set_title(scope.replace("loso_holdout_", "éval "))
        axis.set_xlabel("Seuil de confiance calibrée")
        axis.set_ylim(0, 1.05)
        axis.grid(alpha=0.25)
    np.atleast_1d(axes)[0].set_ylabel("Taux")
    np.atleast_1d(axes)[-1].legend(loc="lower left", fontsize=8)
    figure.suptitle("V11 — rejet par seuil sur confiance calibrée")
    figure.tight_layout()
    figure.savefig(args.output_dir / "rejection-tradeoff.png", dpi=180)
    plt.close(figure)

    print(json.dumps({
        "temperatures": result["temperatures"],
        "recommended_threshold": recommendation,
        "unknown_class_variant": unknown_results,
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
