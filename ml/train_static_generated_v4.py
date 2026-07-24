"""Mesure l'apport d'images synthetiques sans entrainer sur Data_val."""

from __future__ import annotations

import argparse
import csv
import json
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
    assert_disjoint_sources,
    augment_training_shapes,
    load_external_dataset,
    load_generated_dataset,
    load_training_dataset,
)
from ml.train_static_baselines import (
    evaluate_probabilities,
    fit_knn,
    fit_prototype,
    measure_latency,
    save_confidence_by_letter,
    save_confusion_matrix,
    save_model_comparison,
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path("ml/configs/static_baseline_v4_generated_rt.json"))
    parser.add_argument("--train-dir", type=Path, default=Path("Data/features/session_001"))
    parser.add_argument("--external", type=Path, default=Path("Data/features/validation_external_video_001.npz"))
    parser.add_argument("--output-dir", type=Path, default=Path("reports/static_baseline_v4_generated_rt"))
    parser.add_argument("--model-dir", type=Path, default=Path("models/trained/static_baseline_v4_generated_rt"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_dir.mkdir(parents=True, exist_ok=True)

    train = load_training_dataset(args.train_dir, int(config["samples_per_class"]))
    external = load_external_dataset(args.external)
    generated = load_generated_dataset(Path(config["generated_feature_file"]))
    with np.load(Path(config["generated_feature_file"])) as generated_archive:
        generators = generated_archive["generators"].astype(str)
    generated_by_generator = {
        generator: int(np.sum(generators == generator))
        for generator in sorted(set(generators))
    }
    assert_disjoint_sources(train, external)
    assert_disjoint_sources(generated, external)
    session_x, session_y = augment_training_shapes(
        train.shapes,
        train.labels,
        int(config["augmentations_per_sample"]),
        int(config["seed"]),
        str(config["augmentation_profile"]),
    )
    generated_parts_x: list[np.ndarray] = []
    generated_parts_y: list[np.ndarray] = []
    generated_summary: dict[str, dict[str, int]] = {}
    for offset, label in enumerate(sorted(set(generated.labels))):
        included = generated.labels == label
        augmentations = int(config["generated_augmentations_by_label"][label])
        part_x, part_y = augment_training_shapes(
            generated.shapes[included],
            generated.labels[included],
            augmentations,
            int(config["seed"]) + 100 + offset,
            str(config["augmentation_profile"]),
        )
        generated_parts_x.append(part_x)
        generated_parts_y.append(part_y)
        generated_summary[label] = {
            "real": int(included.sum()),
            "augmentations_per_image": augmentations,
            "training_examples": len(part_y),
        }
    features = np.concatenate([session_x, *generated_parts_x])
    labels = np.concatenate([session_y, *generated_parts_y])
    real_features = np.concatenate([train.features, generated.features])
    real_labels = np.concatenate([train.labels, generated.labels])

    prototype = fit_prototype(real_features, real_labels)
    knn = fit_knn(real_features, real_labels, int(config["knn_k"]))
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
    pipeline.fit(features, labels)
    if tuple(pipeline.classes_) != STATIC_LABELS:
        raise RuntimeError("Ordre de classes inattendu")

    models = [
        ("Prototype", prototype.predict_proba, prototype.classes),
        (f"k-NN-{config['knn_k']}", knn.predict_proba, knn.classes),
        ("MLP", pipeline.predict_proba, pipeline.classes_),
    ]
    full_metrics: list[dict[str, object]] = []
    clean_metrics: list[dict[str, object]] = []
    prediction_rows: list[dict[str, object]] = []
    contaminated = set(config["possibly_contaminated_evaluation_labels"])
    clean_mask = np.asarray([label not in contaminated for label in external.labels])
    clean_classes = np.asarray([label for label in STATIC_LABELS if label not in contaminated])
    for name, predict_proba, classes in models:
        probabilities = predict_proba(external.features)
        metrics, predictions = evaluate_probabilities(name, probabilities, external.labels, classes)
        full_metrics.append(metrics)
        prediction_rows.extend(predictions)
        clean, _ = evaluate_probabilities(
            name,
            probabilities[clean_mask],
            external.labels[clean_mask],
            classes,
        )
        clean["evaluated_true_classes"] = len(clean_classes)
        clean["excluded_true_labels"] = sorted(contaminated)
        clean_metrics.append(clean)

    joblib.dump(pipeline, args.model_dir / "mlp.joblib")
    onnx_model = to_onnx(
        pipeline,
        features[:1].astype(np.float32),
        target_opset=18,
        options={id(mlp): {"zipmap": False}},
    )
    onnx_path = args.model_dir / "mlp.onnx"
    onnx_path.write_bytes(onnx_model.SerializeToString())
    runtime = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = runtime.get_inputs()[0].name
    outputs = runtime.run(None, {input_name: external.features.astype(np.float32)})
    sklearn_probabilities = pipeline.predict_proba(external.features)
    probability_error = float(np.max(np.abs(np.asarray(outputs[1]) - sklearn_probabilities)))
    labels_equal = bool(np.array_equal(np.asarray(outputs[0]).astype(str), pipeline.predict(external.features)))
    if probability_error > 1e-4 or not labels_equal:
        raise RuntimeError("Parite ONNX invalide")
    latency = measure_latency(
        lambda values: runtime.run(None, {input_name: values.astype(np.float32)}),
        external.features[:1],
    )

    with (args.output_dir / "predictions.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(prediction_rows[0]))
        writer.writeheader()
        writer.writerows(prediction_rows)
    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "dataset": {
            "session_real_samples": len(train.labels),
            "session_augmented_samples": len(session_y),
            "generated": generated_summary,
            "generated_by_generator": generated_by_generator,
            "combined_training_samples": len(labels),
            "external_evaluation_samples": len(external.labels),
            "clean_evaluation_samples": int(clean_mask.sum()),
            "direct_validation_images_in_train": 0,
        },
        "full_diagnostic_models": full_metrics,
        "clean_subset_models": clean_metrics,
        "evaluation_policy": {
            "full_23": "diagnostic only because generated references may derive from validation poses",
            f"clean_{int(clean_mask.sum())}": "primary comparison excluding every generated true label",
        },
        "export": {
            "onnx_size_kb": onnx_path.stat().st_size / 1024,
            "onnx_max_probability_error": probability_error,
            "onnx_labels_equal": labels_equal,
            "latency_p50_ms": latency["p50_ms"],
            "latency_p95_ms": latency["p95_ms"],
        },
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    mlp_predictions = [row for row in prediction_rows if row["model"] == "MLP"]
    save_model_comparison(full_metrics, args.output_dir / "model-comparison-full.png")
    save_confusion_matrix(mlp_predictions, np.asarray(STATIC_LABELS), args.output_dir / "confusion-matrix-mlp.png")
    save_confidence_by_letter(mlp_predictions, args.output_dir / "confidence-by-letter.png")

    v2 = json.loads(Path("reports/static_baseline_v2/metrics.json").read_text(encoding="utf-8"))
    v2_mlp = next(row for row in v2["models"] if row["model"] == "MLP")
    v4_full = next(row for row in full_metrics if row["model"] == "MLP")
    v4_clean = next(row for row in clean_metrics if row["model"] == "MLP")
    # Recalcule le meme sous-ensemble propre pour V2 depuis ses predictions.
    with Path("reports/static_baseline_v2/predictions.csv").open(encoding="utf-8") as handle:
        v2_rows = [row for row in csv.DictReader(handle) if row["model"] == "MLP"]
    v2_clean_accuracy = np.mean([
        row["correct"].lower() == "true" for row in v2_rows if row["true_label"] not in contaminated
    ])
    version = str(config.get("version_label", "V4"))
    clean_count = int(clean_mask.sum())
    names = ["V2 complet", f"{version} complet*", f"V2 propre {clean_count}", f"{version} propre {clean_count}"]
    values = [float(v2_mlp["accuracy"]), float(v4_full["accuracy"]), float(v2_clean_accuracy), float(v4_clean["accuracy"])]
    colors = ["#93b4ff", "#f97316", "#93b4ff", "#2563eb"]
    figure, axis = plt.subplots(figsize=(10, 5.5))
    bars = axis.bar(names, values, color=colors)
    for bar, value in zip(bars, values, strict=True):
        axis.text(bar.get_x() + bar.get_width() / 2, value + 0.02, f"{value:.1%}", ha="center")
    axis.set_ylim(0, 1.05)
    axis.set_ylabel("Accuracy top-1")
    axis.set_title("Effet des images synthétiques ciblées")
    axis.grid(axis="y", color="#d8dde6", alpha=0.7)
    axis.text(0.99, 0.02, "* classes générées potentiellement contaminées", transform=axis.transAxes, ha="right")
    figure.tight_layout()
    figure.savefig(args.output_dir / "v2-current-comparison.png", dpi=180)
    plt.close(figure)

    mlp_full = v4_full
    mlp_clean = v4_clean
    contaminated_rows = [row for row in mlp_predictions if row["true_label"] in contaminated]
    contaminated_text = "\n".join(
        f"- `{row['true_label']}` → `{row['predicted_label']}`, confiance {float(row['confidence']):.1%}, rang vrai {row['rank_of_true']}."
        for row in contaminated_rows
    )
    generated_composition = "\n".join(
        f"- `{label}` synthétique : {summary['real']} images, {summary['training_examples']} exemples ;"
        for label, summary in generated_summary.items()
    )
    generator_text = ", ".join(
        f"{generator}: {count}" for generator, count in generated_by_generator.items()
    )
    contaminated_labels = ", ".join(f"`{label}`" for label in sorted(contaminated))
    (args.output_dir / "REPORT.md").write_text(
        f"""# {config['report_title']}

Cette expérience reprend la V2 et ajoute les images synthétiques tracées dans
le manifeste. Aucune image de `Data_val` n'est directement utilisée au train.

## Composition

- session réelle : {len(train.labels)} frames, {len(session_y)} exemples augmentés ;
{generated_composition}
- générateurs : {generator_text} ;
- total : {len(labels)} exemples d'entraînement.

## Résultats

| Mesure MLP | V2 | {version} |
|---|---:|---:|
| Top-1 complet 23 | {float(v2_mlp['accuracy']):.1%} | {float(mlp_full['accuracy']):.1%} |
| Top-3 complet 23 | {float(v2_mlp['top3_accuracy']):.1%} | {float(mlp_full['top3_accuracy']):.1%} |
| Top-1 propre hors classes générées ({clean_count}) | {float(v2_clean_accuracy):.1%} | {float(mlp_clean['accuracy']):.1%} |

![Comparaison V2/{version}](v2-current-comparison.png)

Les résultats {contaminated_labels} sont affichés uniquement comme diagnostic,
car les générations ont pu être créées depuis des captures de validation :

{contaminated_text}

Le score principal est donc le sous-ensemble de {clean_count} lettres n'ayant
reçu aucune donnée synthétique. Le gain sur les classes générées devra être
confirmé avec une nouvelle vidéo indépendante.

## Déploiement

- ONNX : {onnx_path.stat().st_size / 1024:.2f} Ko ;
- parité : écart maximal {probability_error:.2e}, labels identiques `{labels_equal}` ;
- latence CPU locale p95 : {latency['p95_ms']:.3f} ms.
""",
        encoding="utf-8",
    )
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
