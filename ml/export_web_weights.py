"""Extrait les poids du modele ONNX pour l'executer sans moteur dans le navigateur.

Le reseau tient en trois multiplications de matrices. onnxruntime-web pesait
13,5 Mo pour les calculer ; `apps/web/src/recognition/mlp.js` le fait en une
trentaine de lignes. L'ONNX reste la reference : ce script n'en est qu'une
copie dans un format plus simple, et tests/test_web_weights.py verifie que les
deux rendent les memes probabilites.

    uv run --group ml python -m ml.export_web_weights

Format : float32 petit-boutiste, a la suite : offset et scale du centrage, puis
poids (entrees x sorties) et biais de chaque couche.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper

WEB_DIR = Path("apps/web/public/models")
ONNX_NAME = "static-alphabet.onnx"
WEIGHTS_NAME = "static-alphabet.weights.bin"
MANIFEST_NAME = "static-alphabet.manifest.json"
# Toute autre architecture demanderait d'adapter mlp.js : mieux vaut echouer.
EXPECTED_OPERATORS = ["Scaler", "Cast", "MatMul", "Add", "Relu", "MatMul", "Add", "Relu", "MatMul", "Add", "Softmax"]


def extract(model: onnx.ModelProto) -> tuple[list[int], list[np.ndarray]]:
    """Rend la taille des couches et les tableaux, dans l'ordre du fichier."""
    operators = [node.op_type for node in model.graph.node]
    if operators[: len(EXPECTED_OPERATORS)] != EXPECTED_OPERATORS:
        raise ValueError(f"Architecture inattendue: {operators}")
    tensors = {item.name: numpy_helper.to_array(item) for item in model.graph.initializer}
    scaler = {attribute.name: np.asarray(attribute.floats) for attribute in model.graph.node[0].attribute}
    arrays = [scaler["offset"], scaler["scale"]]
    layers = [len(scaler["offset"])]
    for suffix in ("", "1", "2"):
        weights, biases = tensors[f"coefficient{suffix}"], tensors[f"intercepts{suffix}"].ravel()
        if weights.shape != (layers[-1], len(biases)):
            raise ValueError(f"Couche incoherente: {weights.shape}")
        layers.append(len(biases))
        arrays += [weights, biases]
    return layers, [array.astype("<f4") for array in arrays]


def export(web_dir: Path = WEB_DIR) -> Path:
    layers, arrays = extract(onnx.load(web_dir / ONNX_NAME))
    payload = b"".join(array.tobytes() for array in arrays)
    target = web_dir / WEIGHTS_NAME
    target.write_bytes(payload)

    manifest_path = web_dir / MANIFEST_NAME
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["weights"] = {
        "file": WEIGHTS_NAME,
        "layers": layers,
        "activation": "relu",
        "output": "softmax",
        "sha256": hashlib.sha256(payload).hexdigest(),
    }
    manifest["web_input"] = {
        "stretch": 4 / 3,
        "description": (
            "Dans le navigateur, x et z sont multiplies par (largeur / hauteur) x 4/3 avant la "
            "normalisation : le modele voit la meme main quel que soit le format de la camera. "
            "Voir reports/web_inference_v15/REPORT.md."
        ),
    }
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return target


if __name__ == "__main__":
    path = export()
    print(f"{path} : {path.stat().st_size / 1024:.1f} Ko")
