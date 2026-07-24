import numpy as np
import pytest

from ml.static_dataset import STATIC_LABELS
from ml.train_static_loso_v7 import (
    aggregate_per_video,
    loso_directions,
    predict_proba_tta,
    rotate_shapes,
    variant_definitions,
)


class ConstantModel:
    def __init__(self, probabilities: np.ndarray):
        self.probabilities = probabilities
        self.received: list[np.ndarray] = []

    def predict_proba(self, features: np.ndarray) -> np.ndarray:
        self.received.append(features.copy())
        return np.tile(self.probabilities, (len(features), 1))


def test_loso_directions_hold_each_session_out_once():
    directions = loso_directions(["session_001", "session_002", "session_003"])

    assert len(directions) == 3
    held_out = [direction["evaluation_session"] for direction in directions]
    assert held_out == ["session_001", "session_002", "session_003"]
    for direction in directions:
        assert direction["evaluation_session"] not in direction["train_sessions"]
        assert len(direction["train_sessions"]) == 2


def test_loso_directions_reject_degenerate_inputs():
    with pytest.raises(ValueError, match="au moins deux sessions"):
        loso_directions(["session_001"])
    with pytest.raises(ValueError, match="uniques"):
        loso_directions(["session_001", "session_001"])


def test_rotate_shapes_identity_and_norm_preservation():
    rng = np.random.default_rng(7)
    shapes = rng.normal(size=(4, 21, 3)).astype(np.float32)

    identity = rotate_shapes(shapes, 0.0)
    rotated = rotate_shapes(shapes, 90.0)

    assert np.allclose(identity, shapes, atol=1e-6)
    assert np.allclose(rotated[:, :, 2], shapes[:, :, 2])
    assert np.allclose(
        np.linalg.norm(rotated[:, :, :2], axis=2),
        np.linalg.norm(shapes[:, :, :2], axis=2),
        atol=1e-5,
    )
    assert np.allclose(rotated[:, :, 0], -shapes[:, :, 1], atol=1e-5)
    with pytest.raises(ValueError, match="Forme de landmarks inattendue"):
        rotate_shapes(shapes[:, :20], 5.0)


def test_predict_proba_tta_averages_models_and_feeds_rotated_inputs():
    shapes = np.zeros((2, 21, 3), dtype=np.float32)
    shapes[:, 8, 0] = 1.0
    first = ConstantModel(np.array([1.0, 0.0]))
    second = ConstantModel(np.array([0.0, 1.0]))

    averaged = predict_proba_tta([first, second], shapes, [0.0, 90.0])

    assert averaged.shape == (2, 2)
    assert np.allclose(averaged, 0.5)
    assert len(first.received) == 2
    assert not np.allclose(first.received[0], first.received[1])
    with pytest.raises(ValueError, match="Au moins un modele"):
        predict_proba_tta([], shapes, [0.0])


def test_aggregate_per_video_means_probabilities_in_label_order():
    labels = np.repeat(np.asarray(STATIC_LABELS), 2)
    probabilities = np.zeros((len(labels), 23))
    for index, label in enumerate(STATIC_LABELS):
        probabilities[2 * index, index] = 0.4
        probabilities[2 * index + 1, index] = 0.8

    aggregated = aggregate_per_video(probabilities, labels)

    assert aggregated.shape == (23, 23)
    assert np.allclose(np.diag(aggregated), 0.6)
    with pytest.raises(ValueError, match="Aucune frame evaluable"):
        aggregate_per_video(probabilities[:2], labels[:2])


def test_variant_definitions_cover_single_and_ensemble_paths():
    config = {"tta_angles_degrees": [-5.0, 0.0, 5.0], "ensemble_seeds": 5}

    variants = variant_definitions(config)

    assert list(variants) == ["single", "single_tta", "ensemble5", "ensemble5_tta"]
    assert variants["single"] == {"models": 1, "angles": [0.0]}
    assert variants["ensemble5_tta"] == {"models": 5, "angles": [-5.0, 0.0, 5.0]}
