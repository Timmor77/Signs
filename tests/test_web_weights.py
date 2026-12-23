"""Les poids lus par le navigateur doivent reproduire le modele ONNX."""

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

ort = pytest.importorskip("onnxruntime")

WEB_DIR = Path("apps/web/public/models")


def forward(layers, values, features):
    """Le meme calcul que mlp.js, ecrit avec NumPy."""
    cursor = 0

    def take(*shape):
        nonlocal cursor
        size = int(np.prod(shape))
        cursor += size
        return values[cursor - size : cursor].reshape(shape)

    state = (features - take(layers[0])) * take(layers[0])
    for index, (inputs, outputs) in enumerate(zip(layers[:-1], layers[1:], strict=True)):
        state = state @ take(inputs, outputs) + take(outputs)
        if index < len(layers) - 2:
            state = np.maximum(state, 0)
    assert cursor == len(values)
    exponent = np.exp(state - state.max(axis=1, keepdims=True))
    return exponent / exponent.sum(axis=1, keepdims=True)


def test_web_weights_match_the_onnx_model():
    manifest = json.loads((WEB_DIR / "static-alphabet.manifest.json").read_text(encoding="utf-8"))
    payload = (WEB_DIR / manifest["weights"]["file"]).read_bytes()
    assert hashlib.sha256(payload).hexdigest() == manifest["weights"]["sha256"]
    assert hashlib.sha256((WEB_DIR / "static-alphabet.onnx").read_bytes()).hexdigest() == manifest["onnx_sha256"]

    features = np.random.default_rng(3).normal(0, 1, size=(200, 84)).astype(np.float32)
    session = ort.InferenceSession(str(WEB_DIR / "static-alphabet.onnx"), providers=["CPUExecutionProvider"])
    expected = np.asarray(session.run(None, {session.get_inputs()[0].name: features})[1])
    # En double precision, notre calcul donne le meme resultat sur tous les
    # processeurs. ONNX Runtime arrondit en simple precision : l'ecart vaut
    # quelques 1e-6 et change selon la machine. Des poids en demi-precision
    # donneraient deja 8e-3.
    values = np.frombuffer(payload, dtype="<f4").astype(np.float64)
    actual = forward(manifest["weights"]["layers"], values, features.astype(np.float64))
    np.testing.assert_allclose(actual, expected, atol=2e-5)
