"""Entraine et evalue les baselines landmarks sur les 23 lettres statiques."""

from __future__ import annotations

import argparse
import csv
import json
import math
import time
from dataclasses import dataclass
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import onnxruntime as ort
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from skl2onnx import to_onnx

from ml.static_dataset import (
    STATIC_LABELS,
    assert_disjoint_sources,
    augment_training_shapes,
    load_external_dataset,
    load_training_dataset,
)


BLUE = "#2563eb"
ORANGE = "#f97316"
INK = "#20242b"
GRID = "#d8dde6"


@dataclass
class PrototypeClassifier:
    classes: np.ndarray
    scaler: StandardScaler
    prototypes: np.ndarray
    temperature: float

    def predict_proba(self, features: np.ndarray) -> np.ndarray:
        scaled = self.scaler.transform(features)
        distances = ((scaled[:, None, :] - self.prototypes[None, :, :]) ** 2).mean(axis=2)
        logits = -distances / self.temperature
        logits -= logits.max(axis=1, keepdims=True)
        probabilities = np.exp(logits)
        return probabilities / probabilities.sum(axis=1, keepdims=True)


@dataclass
class KNNClassifier:
    classes: np.ndarray
    scaler: StandardScaler
    training_features: np.ndarray
    training_targets: np.ndarray
    k: int = 5

    def predict_proba(self, features: np.ndarray) -> np.ndarray:
        scaled = self.scaler.transform(features)
        distances = ((scaled[:, None, :] - self.training_features[None, :, :]) ** 2).mean(axis=2)
        nearest = np.argpartition(distances, kth=self.k - 1, axis=1)[:, : self.k]
        probabilities = np.zeros((len(features), len(self.classes)), dtype=np.float64)
        for row, neighbor_indices in enumerate(nearest):
            neighbor_distances = distances[row, neighbor_indices]
            weights = 1.0 / np.maximum(neighbor_distances, 1e-6)
            for target, weight in zip(self.training_targets[neighbor_indices], weights, strict=True):
                probabilities[row, target] += weight
        return probabilities / probabilities.sum(axis=1, keepdims=True)


def fit_prototype(features: np.ndarray, labels: np.ndarray) -> PrototypeClassifier:
    classes = np.asarray(STATIC_LABELS)
    scaler = StandardScaler().fit(features)
    scaled = scaler.transform(features)
    prototypes = np.stack([scaled[labels == label].mean(axis=0) for label in classes])
    within = np.concatenate(
        [((scaled[labels == label] - prototypes[index]) ** 2).mean(axis=1) for index, label in enumerate(classes)]
    )
    temperature = max(float(np.median(within)), 0.03)
    return PrototypeClassifier(classes, scaler, prototypes, temperature)


def fit_knn(features: np.ndarray, labels: np.ndarray, k: int = 5) -> KNNClassifier:
    classes = np.asarray(STATIC_LABELS)
    scaler = StandardScaler().fit(features)
    target_lookup = {label: index for index, label in enumerate(classes)}
    targets = np.asarray([target_lookup[label] for label in labels], dtype=np.int32)
    return KNNClassifier(classes, scaler, scaler.transform(features), targets, k=k)


def expected_calibration_error(confidence: np.ndarray, correct: np.ndarray, bins: int = 5) -> float:
    error = 0.0
    edges = np.linspace(0.0, 1.0, bins + 1)
    for lower, upper in zip(edges[:-1], edges[1:], strict=True):
        included = (confidence > lower) & (confidence <= upper)
        if included.any():
            error += included.mean() * abs(correct[included].mean() - confidence[included].mean())
    return float(error)


def evaluate_probabilities(
    name: str,
    probabilities: np.ndarray,
    true_labels: np.ndarray,
    classes: np.ndarray,
) -> tuple[dict[str, float | int | str], list[dict[str, object]]]:
    predicted_indices = probabilities.argmax(axis=1)
    predicted = classes[predicted_indices]
    confidence = probabilities.max(axis=1)
    correct = predicted == true_labels
    true_indices = np.asarray([int(np.flatnonzero(classes == label)[0]) for label in true_labels])
    top3 = np.argsort(probabilities, axis=1)[:, -3:]
    one_hot = np.eye(len(classes), dtype=np.float64)[true_indices]
    metrics: dict[str, float | int | str] = {
        "model": name,
        "samples": len(true_labels),
        "classes": len(classes),
        "accuracy": float(accuracy_score(true_labels, predicted)),
        "macro_f1": float(f1_score(true_labels, predicted, labels=classes, average="macro", zero_division=0)),
        "top3_accuracy": float(np.mean([target in row for target, row in zip(true_indices, top3, strict=True)])),
        "mean_confidence": float(confidence.mean()),
        "negative_log_likelihood": float(-np.log(np.clip(probabilities[np.arange(len(true_labels)), true_indices], 1e-9, 1)).mean()),
        "multiclass_brier": float(np.square(probabilities - one_hot).sum(axis=1).mean()),
        "ece_5_bins": expected_calibration_error(confidence, correct),
    }
    predictions = []
    for index, label in enumerate(true_labels):
        ordered = np.argsort(probabilities[index])[::-1]
        predictions.append(
            {
                "model": name,
                "true_label": str(label),
                "predicted_label": str(predicted[index]),
                "correct": bool(correct[index]),
                "confidence": float(confidence[index]),
                "rank_of_true": int(np.flatnonzero(ordered == true_indices[index])[0] + 1),
                "top3": " ".join(classes[ordered[:3]].tolist()),
            }
        )
    return metrics, predictions


def measure_latency(predict, sample: np.ndarray, runs: int = 500) -> dict[str, float]:
    for _ in range(25):
        predict(sample)
    timings = []
    for _ in range(runs):
        start = time.perf_counter_ns()
        predict(sample)
        timings.append((time.perf_counter_ns() - start) / 1_000_000)
    return {
        "p50_ms": float(np.quantile(timings, 0.50)),
        "p95_ms": float(np.quantile(timings, 0.95)),
        "runs": runs,
    }


def save_model_comparison(metrics: list[dict[str, object]], path: Path) -> None:
    names = [str(row["model"]) for row in metrics]
    accuracy = [float(row["accuracy"]) for row in metrics]
    top3 = [float(row["top3_accuracy"]) for row in metrics]
    positions = np.arange(len(names))
    figure, axis = plt.subplots(figsize=(9, 5.5))
    width = 0.34
    axis.bar(positions - width / 2, accuracy, width, color=BLUE, label="Accuracy top-1")
    axis.bar(positions + width / 2, top3, width, color="#93b4ff", edgecolor=BLUE, label="Accuracy top-3")
    for x, value in zip(positions - width / 2, accuracy, strict=True):
        axis.text(x, value + 0.025, f"{value:.0%}", ha="center", color=INK, fontweight="bold")
    for x, value in zip(positions + width / 2, top3, strict=True):
        axis.text(x, value + 0.025, f"{value:.0%}", ha="center", color=INK)
    axis.set_xticks(positions, names)
    axis.set_ylim(0, 1.12)
    axis.set_ylabel("Taux sur 23 captures externes")
    axis.set_title("Comparaison des baselines statiques")
    axis.grid(axis="y", color=GRID, alpha=0.7)
    axis.legend(loc="upper left")
    figure.tight_layout()
    figure.savefig(path, dpi=180)
    plt.close(figure)


def save_confusion_matrix(
    predictions: list[dict[str, object]], classes: np.ndarray, path: Path
) -> None:
    true = [str(row["true_label"]) for row in predictions]
    predicted = [str(row["predicted_label"]) for row in predictions]
    matrix = confusion_matrix(true, predicted, labels=classes)
    figure, axis = plt.subplots(figsize=(11, 9))
    image = axis.imshow(matrix, cmap="Blues", vmin=0, vmax=1)
    axis.set_xticks(np.arange(len(classes)), classes)
    axis.set_yticks(np.arange(len(classes)), classes)
    axis.set_xlabel("Lettre predite")
    axis.set_ylabel("Lettre reelle")
    axis.set_title("Matrice de confusion — MLP landmarks")
    for row, column in np.argwhere(matrix > 0):
        axis.text(column, row, str(matrix[row, column]), ha="center", va="center", color=INK, fontsize=8)
    figure.colorbar(image, ax=axis, fraction=0.025, pad=0.02)
    figure.tight_layout()
    figure.savefig(path, dpi=180)
    plt.close(figure)


def save_confidence_by_letter(predictions: list[dict[str, object]], path: Path) -> None:
    labels = [str(row["true_label"]) for row in predictions]
    confidence = [float(row["confidence"]) for row in predictions]
    correct = [bool(row["correct"]) for row in predictions]
    predicted = [str(row["predicted_label"]) for row in predictions]
    colors = [BLUE if value else ORANGE for value in correct]
    figure, axis = plt.subplots(figsize=(13, 5.5))
    bars = axis.bar(labels, confidence, color=colors)
    for bar, prediction, is_correct in zip(bars, predicted, correct, strict=True):
        if not is_correct:
            axis.text(
                bar.get_x() + bar.get_width() / 2,
                bar.get_height() + 0.025,
                f"→ {prediction}",
                ha="center",
                color=ORANGE,
                fontsize=9,
                fontweight="bold",
            )
    axis.set_ylim(0, 1.12)
    axis.set_ylabel("Confiance maximale")
    axis.set_title("Confiance du MLP par lettre externe")
    axis.grid(axis="y", color=GRID, alpha=0.7)
    axis.text(0.99, 0.98, "bleu = correct · orange = erreur", transform=axis.transAxes, ha="right", va="top")
    figure.tight_layout()
    figure.savefig(path, dpi=180)
    plt.close(figure)


def save_training_coverage(candidate_counts: dict[str, int], selected: int, path: Path) -> None:
    labels = list(STATIC_LABELS)
    candidates = [candidate_counts[label] for label in labels]
    figure, axis = plt.subplots(figsize=(13, 5.5))
    axis.bar(labels, candidates, color="#c7d5f7", edgecolor=BLUE, label="Frames stables candidates")
    axis.plot(labels, [selected] * len(labels), color=ORANGE, marker="o", linewidth=2, label="Frames diverses retenues")
    axis.set_ylabel("Nombre de frames")
    axis.set_title("Couverture du train mono-session par lettre")
    axis.grid(axis="y", color=GRID, alpha=0.7)
    axis.legend()
    figure.tight_layout()
    figure.savefig(path, dpi=180)
    plt.close(figure)


def save_latency_size(rows: list[dict[str, object]], path: Path) -> None:
    names = [str(row["model"]) for row in rows]
    latency = [float(row["p95_ms"]) for row in rows]
    size = [float(row["size_kb"]) for row in rows]
    figure, axes = plt.subplots(1, 2, figsize=(11, 4.8), constrained_layout=True)
    axes[0].bar(names, latency, color=BLUE)
    axes[0].set_title("Latence CPU p95")
    axes[0].set_ylabel("ms / exemple")
    axes[1].bar(names, size, color=ORANGE)
    axes[1].set_title("Taille du modele")
    axes[1].set_ylabel("Ko")
    for axis, values in zip(axes, (latency, size), strict=True):
        axis.grid(axis="y", color=GRID, alpha=0.7)
        for patch, value in zip(axis.patches, values, strict=True):
            axis.text(patch.get_x() + patch.get_width() / 2, value * 1.03, f"{value:.2f}", ha="center", color=INK)
    figure.savefig(path, dpi=180)
    plt.close(figure)


def write_markdown_report(
    path: Path,
    report_title: str,
    evaluation_note: str,
    metrics: list[dict[str, object]],
    predictions: list[dict[str, object]],
    dataset_summary: dict[str, object],
    export_summary: dict[str, object],
) -> None:
    metric_rows = "\n".join(
        f"| {row['model']} | {float(row['accuracy']):.1%} | {float(row['macro_f1']):.3f} | "
        f"{float(row['top3_accuracy']):.1%} | {float(row['mean_confidence']):.1%} |"
        for row in metrics
    )
    mlp_errors = [row for row in predictions if row["model"] == "MLP" and not row["correct"]]
    error_lines = "\n".join(
        f"- `{row['true_label']}` → `{row['predicted_label']}` "
        f"(confiance {float(row['confidence']):.1%}, top-3 `{row['top3']}`)."
        for row in mlp_errors
    ) or "- Aucune erreur sur ce sanity-check."
    path.write_text(
        f"""# {report_title}

## Synthèse technique

Trois classifieurs ont été entraînés sur une seule session personnelle et
évalués sans réutilisation d'images sur 23 captures d'une autre signante. Ce
résultat est un **sanity-check externe de 23 exemples**, pas une estimation de
généralisation. Les lettres dynamiques `J`, `P` et `Z` sont exclues.

| Modèle | Accuracy | Macro-F1 | Top-3 | Confiance moyenne |
|---|---:|---:|---:|---:|
{metric_rows}

![Comparaison des modèles](model-comparison.png)

Le graphique compare les décisions top-1 et top-3 sur exactement une capture
par classe. Une seule erreur déplace fortement les pourcentages ; aucun
intervalle de confiance utile ne peut être estimé avec ce volume.

## Données et protocole

- Train : {dataset_summary['real_train_samples']} frames réelles, soit
  {dataset_summary['samples_per_class']} par classe, sélectionnées par diversité
  parmi {dataset_summary['stable_candidates']} frames stables candidates.
- Train augmenté : {dataset_summary['augmented_train_samples']} exemples ; les
  rotations, échelles, bruit et dropout ne touchent jamais l'évaluation.
- Évaluation : {dataset_summary['external_samples']} captures externes,
  23 classes statiques et une seule signante/vidéo.
- Fuite : groupes `session_001` et `validation_external_video_001` disjoints.
- {evaluation_note}

![Couverture du train](training-coverage.png)

Les barres représentent les frames stables disponibles. La ligne orange fixe
le budget identique de frames diverses par classe afin d'éviter qu'une vidéo
plus longue domine l'apprentissage.

## MLP : erreurs et confiance

{error_lines}

![Confiance par lettre](confidence-by-letter.png)

![Matrice de confusion](confusion-matrix-mlp.png)

Les scores de confiance ne sont pas calibrés : l'ECE sur 23 observations est
fourni uniquement comme diagnostic descriptif et ne doit pas définir un seuil
produit.

## Déploiement et parité

- Entrée : {dataset_summary['feature_dimensions']} valeurs par frame.
- ONNX : {export_summary['onnx_size_kb']:.2f} Ko.
- Parité sklearn/ONNX : écart maximal de probabilité
  `{export_summary['onnx_max_probability_error']:.8f}` ; labels identiques :
  `{export_summary['onnx_labels_equal']}`.

![Latence et taille](latency-size.png)

Les latences sont des micro-benchmarks CPU locaux sur un seul exemple. Elles
n'incluent ni MediaPipe, ni la caméra, ni le runtime navigateur.

## Limites et décision

- Le train ne contient qu'une personne, une session et un environnement.
- L'évaluation externe contient une personne et un exemple par lettre.
- Les images externes ont une licence inconnue : elles restent locales et ne
  sont utilisées ni au train ni dans le site.
- Il n'existe encore aucun exemple `unknown` ou `no_hand` ; le classifieur doit
  donc toujours choisir une lettre.
- Aucun score n'est publiable comme mesure de robustesse générale.

La suite recommandée est d'enregistrer une deuxième session personnelle tenue à
l'écart, puis des négatifs `unknown/no_hand`, avant d'intégrer un seuil de rejet
ou d'entraîner la branche temporelle.
""",
        encoding="utf-8",
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path("ml/configs/static_baseline_v1.json"))
    parser.add_argument("--train-dir", type=Path, default=Path("Data/features/session_001"))
    parser.add_argument(
        "--external", type=Path, default=Path("Data/features/validation_external_video_001.npz")
    )
    parser.add_argument("--output-dir", type=Path, default=Path("reports/static_baseline_v1"))
    parser.add_argument("--model-dir", type=Path, default=Path("models/trained/static_baseline_v1"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    np.random.seed(int(config["seed"]))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_dir.mkdir(parents=True, exist_ok=True)

    train = load_training_dataset(
        args.train_dir, samples_per_class=int(config["samples_per_class"])
    )
    external = load_external_dataset(args.external)
    assert_disjoint_sources(train, external)
    augmented_features, augmented_labels = augment_training_shapes(
        train.shapes,
        train.labels,
        augmentations_per_sample=int(config["augmentations_per_sample"]),
        seed=int(config["seed"]),
        profile=str(config.get("augmentation_profile", "basic")),
    )

    prototype = fit_prototype(train.features, train.labels)
    knn = fit_knn(train.features, train.labels, k=int(config["knn_k"]))
    mlp = MLPClassifier(
        hidden_layer_sizes=tuple(config["mlp_hidden_layers"]),
        activation="relu",
        solver="adam",
        alpha=float(config["mlp_alpha"]),
        batch_size=int(config["mlp_batch_size"]),
        learning_rate_init=float(config["mlp_learning_rate"]),
        max_iter=int(config["mlp_max_iter"]),
        tol=float(config["mlp_tolerance"]),
        early_stopping=False,
        random_state=int(config["seed"]),
    )
    pipeline = Pipeline([("scaler", StandardScaler()), ("mlp", mlp)])
    pipeline.fit(augmented_features, augmented_labels)
    if tuple(pipeline.classes_) != STATIC_LABELS:
        raise RuntimeError("Ordre de classes inattendu dans le MLP")

    evaluated: list[dict[str, object]] = []
    prediction_rows: list[dict[str, object]] = []
    knn_name = f"k-NN-{int(config['knn_k'])}"
    for name, probabilities, classes in (
        ("Prototype", prototype.predict_proba(external.features), prototype.classes),
        (knn_name, knn.predict_proba(external.features), knn.classes),
        ("MLP", pipeline.predict_proba(external.features), pipeline.classes_),
    ):
        metrics, predictions = evaluate_probabilities(name, probabilities, external.labels, classes)
        evaluated.append(metrics)
        prediction_rows.extend(predictions)

    prototype_path = args.model_dir / "prototype.npz"
    np.savez_compressed(
        prototype_path,
        classes=prototype.classes,
        scaler_mean=prototype.scaler.mean_,
        scaler_scale=prototype.scaler.scale_,
        prototypes=prototype.prototypes,
        temperature=np.array(prototype.temperature),
    )
    knn_path = args.model_dir / "knn5.npz"
    np.savez_compressed(
        knn_path,
        classes=knn.classes,
        scaler_mean=knn.scaler.mean_,
        scaler_scale=knn.scaler.scale_,
        training_features=knn.training_features,
        training_targets=knn.training_targets,
        k=np.array(knn.k),
    )
    sklearn_path = args.model_dir / "mlp.joblib"
    joblib.dump(pipeline, sklearn_path)
    onnx_path = args.model_dir / "mlp.onnx"
    onnx_model = to_onnx(
        pipeline,
        augmented_features[:1].astype(np.float32),
        target_opset=18,
        options={id(mlp): {"zipmap": False}},
    )
    onnx_path.write_bytes(onnx_model.SerializeToString())
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name
    onnx_outputs = session.run(None, {input_name: external.features.astype(np.float32)})
    onnx_labels = np.asarray(onnx_outputs[0]).astype(str)
    onnx_probabilities = np.asarray(onnx_outputs[1], dtype=np.float64)
    sklearn_probabilities = pipeline.predict_proba(external.features)
    sklearn_labels = pipeline.predict(external.features)
    parity = {
        "onnx_size_kb": onnx_path.stat().st_size / 1024,
        "onnx_max_probability_error": float(np.max(np.abs(onnx_probabilities - sklearn_probabilities))),
        "onnx_labels_equal": bool(np.array_equal(onnx_labels, sklearn_labels)),
    }
    if not parity["onnx_labels_equal"] or parity["onnx_max_probability_error"] > 1e-4:
        raise RuntimeError(f"Parite ONNX invalide: {parity}")

    sample = external.features[:1]
    latency_rows = []
    for name, predict, model_path in (
        ("Prototype", prototype.predict_proba, prototype_path),
        (knn_name, knn.predict_proba, knn_path),
        ("MLP ONNX", lambda values: session.run(None, {input_name: values.astype(np.float32)}), onnx_path),
    ):
        latency = measure_latency(predict, sample)
        latency_rows.append(
            {
                "model": name,
                **latency,
                "size_kb": model_path.stat().st_size / 1024,
            }
        )

    prediction_path = args.output_dir / "predictions.csv"
    with prediction_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(prediction_rows[0].keys()))
        writer.writeheader()
        writer.writerows(prediction_rows)
    coverage_path = args.output_dir / "training-coverage.csv"
    with coverage_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=["label", "stable_candidates", "selected"])
        writer.writeheader()
        writer.writerows(
            {
                "label": label,
                "stable_candidates": train.candidate_counts[label],
                "selected": int(config["samples_per_class"]),
            }
            for label in STATIC_LABELS
        )

    dataset_summary = {
        "classes": len(STATIC_LABELS),
        "real_train_samples": len(train.labels),
        "augmented_train_samples": len(augmented_labels),
        "external_samples": len(external.labels),
        "samples_per_class": int(config["samples_per_class"]),
        "stable_candidates": int(sum(train.candidate_counts.values())),
        "feature_dimensions": int(train.features.shape[1]),
        "train_groups": sorted(set(train.source_groups)),
        "evaluation_groups": sorted(set(external.source_groups)),
        "dynamic_excluded": ["J", "P", "Z"],
    }
    result = {
        "schema_version": "1.0",
        "experiment": str(config.get("experiment", "static_baseline_v1")),
        "seed": int(config["seed"]),
        "dataset": dataset_summary,
        "models": evaluated,
        "latency": latency_rows,
        "export": parity,
        "mlp_iterations": int(mlp.n_iter_),
        "limitations": [
            "single training signer and session",
            "one external screenshot per static class",
            "external source license unknown",
            "no unknown or no_hand negatives",
            "confidence metrics descriptive only",
        ],
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    (args.output_dir / "latency.csv").write_text(
        "model,p50_ms,p95_ms,runs,size_kb\n"
        + "\n".join(
            f"{row['model']},{row['p50_ms']:.8f},{row['p95_ms']:.8f},{row['runs']},{row['size_kb']:.4f}"
            for row in latency_rows
        )
        + "\n",
        encoding="utf-8",
    )

    save_model_comparison(evaluated, args.output_dir / "model-comparison.png")
    mlp_predictions = [row for row in prediction_rows if row["model"] == "MLP"]
    save_confusion_matrix(mlp_predictions, np.asarray(STATIC_LABELS), args.output_dir / "confusion-matrix-mlp.png")
    save_confidence_by_letter(mlp_predictions, args.output_dir / "confidence-by-letter.png")
    save_training_coverage(
        train.candidate_counts,
        int(config["samples_per_class"]),
        args.output_dir / "training-coverage.png",
    )
    save_latency_size(latency_rows, args.output_dir / "latency-size.png")
    write_markdown_report(
        args.output_dir / "REPORT.md",
        str(config.get("report_title", "Baselines statiques landmarks — V1")),
        str(config.get("evaluation_note", "Aucun réglage n'a utilisé les captures externes.")),
        evaluated,
        prediction_rows,
        dataset_summary,
        parity,
    )
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
