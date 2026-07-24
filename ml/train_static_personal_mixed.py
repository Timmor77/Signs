"""Entraine un modele local avec session personnelle et captures externes.

Ce modele ne produit volontairement aucune accuracy externe : les captures
externes font partie du train et leur licence reste inconnue.
"""

from __future__ import annotations

import argparse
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
    augment_training_shapes,
    load_external_dataset,
    load_training_dataset,
)
from ml.train_static_baselines import measure_latency


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path("ml/configs/static_personal_mixed_v3.json"))
    parser.add_argument("--session", type=Path, default=Path("Data/features/session_001"))
    parser.add_argument("--external", type=Path, default=Path("Data/features/validation_external_video_001.npz"))
    parser.add_argument("--output-dir", type=Path, default=Path("reports/static_personal_mixed_v3"))
    parser.add_argument("--model-dir", type=Path, default=Path("models/trained/static_personal_mixed_v3"))
    args = parser.parse_args()
    config = json.loads(args.config.read_text(encoding="utf-8"))
    override = config.get("local_training_override", {})
    if override.get("publishable") is not False or override.get("evaluation_allowed") is not False:
        raise ValueError("L'override local doit interdire publication et evaluation externe")

    session_data = load_training_dataset(
        args.session, samples_per_class=int(config["session_samples_per_class"])
    )
    external_data = load_external_dataset(args.external)
    session_x, session_y = augment_training_shapes(
        session_data.shapes,
        session_data.labels,
        int(config["session_augmentations_per_sample"]),
        int(config["seed"]),
        str(config["augmentation_profile"]),
    )
    external_x, external_y = augment_training_shapes(
        external_data.shapes,
        external_data.labels,
        int(config["external_augmentations_per_sample"]),
        int(config["seed"]) + 1,
        str(config["augmentation_profile"]),
    )
    features = np.concatenate([session_x, external_x])
    labels = np.concatenate([session_y, external_y])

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

    args.output_dir.mkdir(parents=True, exist_ok=True)
    args.model_dir.mkdir(parents=True, exist_ok=True)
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
    outputs = runtime.run(None, {input_name: external_data.features.astype(np.float32)})
    sklearn_probabilities = pipeline.predict_proba(external_data.features)
    probability_error = float(np.max(np.abs(np.asarray(outputs[1]) - sklearn_probabilities)))
    labels_equal = bool(np.array_equal(np.asarray(outputs[0]).astype(str), pipeline.predict(external_data.features)))
    if probability_error > 1e-4 or not labels_equal:
        raise RuntimeError("Parite ONNX invalide")

    latency = measure_latency(
        lambda values: runtime.run(None, {input_name: values.astype(np.float32)}),
        external_data.features[:1],
    )
    reconstruction = float(np.mean(pipeline.predict(external_data.features) == external_data.labels))
    result = {
        "schema_version": "1.0",
        "experiment": config["experiment"],
        "status": "local_non_publishable",
        "dataset": {
            "classes": len(STATIC_LABELS),
            "session_real_samples": len(session_data.labels),
            "session_augmented_samples": len(session_y),
            "external_real_samples": len(external_data.labels),
            "external_augmented_samples": len(external_y),
            "combined_training_samples": len(labels),
            "dynamic_excluded": ["J", "P", "Z"],
        },
        "diagnostics": {
            "external_training_reconstruction": reconstruction,
            "warning": "training reconstruction, not evaluation accuracy",
            "onnx_size_kb": onnx_path.stat().st_size / 1024,
            "onnx_max_probability_error": probability_error,
            "onnx_labels_equal": labels_equal,
            "latency_p50_ms": latency["p50_ms"],
            "latency_p95_ms": latency["p95_ms"],
        },
        "policy": override,
    }
    (args.output_dir / "metrics.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    figure, axis = plt.subplots(figsize=(8.5, 5.2))
    names = ["Session 001", "Captures externes"]
    real = [len(session_data.labels), len(external_data.labels)]
    augmented = [len(session_y), len(external_y)]
    x = np.arange(2)
    width = 0.34
    axis.bar(x - width / 2, real, width, label="Exemples réels", color="#93b4ff")
    axis.bar(x + width / 2, augmented, width, label="Après augmentation", color="#2563eb")
    axis.set_yscale("log")
    axis.set_xticks(x, names)
    axis.set_ylabel("Nombre d'exemples — échelle logarithmique")
    axis.set_title("Composition du train mixte local")
    axis.grid(axis="y", color="#d8dde6", alpha=0.7)
    axis.legend()
    figure.tight_layout()
    figure.savefig(args.output_dir / "training-source-balance.png", dpi=180)
    plt.close(figure)

    (args.output_dir / "REPORT.md").write_text(
        f"""# Modèle statique mixte local — V3

Ce modèle inclut les 23 captures externes statiques dans son entraînement, à la
demande explicite de l'utilisateur. `J`, `P` et `Z` restent exclus car une image
ne contient pas leur mouvement.

- session personnelle : {len(session_data.labels)} exemples réels,
  {len(session_y)} après augmentation ;
- captures externes : {len(external_data.labels)} exemples réels,
  {len(external_y)} après suréchantillonnage et augmentation ;
- total : {len(labels)} exemples d'entraînement ;
- ONNX : {onnx_path.stat().st_size / 1024:.2f} Ko ;
- latence CPU locale p95 : {latency['p95_ms']:.3f} ms.

![Composition du train](training-source-balance.png)

La reconstruction des 23 captures externes vaut {reconstruction:.1%}, mais ce
n'est **pas une accuracy d'évaluation** : ces mêmes exemples sont dans le train.
Le modèle et les images restent locaux et non publiables tant que la licence de
la vidéo externe n'est pas clarifiée. Une nouvelle vidéo indépendante est
obligatoire pour mesurer un score utile.
""",
        encoding="utf-8",
    )
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
