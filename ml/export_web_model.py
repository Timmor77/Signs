"""Exporte le modele statique retenu vers l'application web.

Le modele deploye est la variante `base` (63 coordonnees + masque), retenue
apres le test signer-independent V12 : c'est exactement le meilleur pipeline
V6 (`adaptive_35pct`, deux sessions reelles, sans synthetique). Le script
verifie la parite joblib/ONNX au moment de l'export, copie l'ONNX dans
`apps/web/public/models/` et ecrit :

- `static-alphabet.manifest.json` : labels, contrat d'entree, normalisation a
  repliquer dans le navigateur et scores de reference ;
- `static-alphabet.parity.json` : vecteurs d'entree encodes et probabilites
  attendues, pour verifier l'inference navigateur au chiffre pres.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import joblib
import numpy as np
import onnxruntime as ort

from ml.static_dataset import STATIC_LABELS, load_external_dataset


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--model-dir", type=Path, default=Path("models/trained/static_multisession_v6")
    )
    parser.add_argument(
        "--web-dir", type=Path, default=Path("apps/web/public/models")
    )
    parser.add_argument("--parity-samples", type=int, default=8)
    args = parser.parse_args()
    args.web_dir.mkdir(parents=True, exist_ok=True)

    pipeline = joblib.load(args.model_dir / "mlp.joblib")
    if tuple(pipeline.classes_) != STATIC_LABELS:
        raise RuntimeError("Classes du pipeline inattendues")

    external = load_external_dataset(Path("Data/features/validation_external_video_001.npz"))
    features = external.features.astype(np.float32)
    expected = pipeline.predict_proba(features)

    onnx_bytes = (args.model_dir / "mlp.onnx").read_bytes()
    runtime = ort.InferenceSession(onnx_bytes, providers=["CPUExecutionProvider"])
    input_name = runtime.get_inputs()[0].name
    outputs = runtime.run(None, {input_name: features})
    parity_error = float(np.max(np.abs(np.asarray(outputs[1]) - expected)))
    labels_equal = bool(
        np.array_equal(np.asarray(outputs[0]).astype(str), pipeline.predict(features))
    )
    if parity_error > 1e-4 or not labels_equal:
        raise RuntimeError(f"Parite ONNX invalide a l'export: {parity_error}")

    onnx_path = args.web_dir / "static-alphabet.onnx"
    onnx_path.write_bytes(onnx_bytes)

    manifest = {
        "schema_version": "1.0",
        "model_id": "static_alphabet_base_v6",
        "source_experiment": "static_multisession_v6_sweep/adaptive_35pct",
        "decision_record": "reports/signer_independent_v12/REPORT.md",
        "labels": list(STATIC_LABELS),
        "dynamic_letters_excluded": ["J", "P", "Z"],
        "input": {
            "name": input_name,
            "shape": [1, 84],
            "dtype": "float32",
            "layout": "63 coordonnees hand_shape aplaties (21x3) puis 21 indicateurs de presence",
        },
        "normalization": {
            "description": (
                "hand = landmarks image MediaPipe (x,y normalises, z relatif). "
                "centered = hand - hand[0]. palm_scale = norme 2D de (hand[9].xy - hand[0].xy). "
                "hand_shape = centered / palm_scale. Rejeter la frame si palm_scale < 1e-6."
            ),
            "presence_mask": "1.0 pour chaque landmark fini, 0.0 sinon (coordonnees mises a 0)",
        },
        "onnx_sha256": hashlib.sha256(onnx_bytes).hexdigest(),
        "onnx_size_bytes": len(onnx_bytes),
        "export_parity_max_error": parity_error,
        "reference_scores": {
            "data_val_dev_top1": 0.957,
            "loso_cross_condition_top1": [0.870, 0.826],
            "signer_independent_v12_top1": 0.957,
            "note": (
                "Scores mono-signant + un signataire semi-independant. "
                "Pas une preuve de robustesse multi-population."
            ),
        },
    }
    (args.web_dir / "static-alphabet.manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    sample_indices = np.linspace(0, len(features) - 1, args.parity_samples).astype(int)
    parity = {
        "note": "Verification navigateur : probabilites attendues du pipeline sklearn.",
        "tolerance": 1e-4,
        "labels": list(STATIC_LABELS),
        "samples": [
            {
                "true_label": str(external.labels[index]),
                "features": [float(v) for v in features[index]],
                "expected_probabilities": [float(v) for v in expected[index]],
            }
            for index in sample_indices
        ],
    }
    (args.web_dir / "static-alphabet.parity.json").write_text(
        json.dumps(parity, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(json.dumps({
        "onnx": str(onnx_path),
        "size_kb": round(len(onnx_bytes) / 1024, 2),
        "parity_max_error": parity_error,
        "samples": len(sample_indices),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
