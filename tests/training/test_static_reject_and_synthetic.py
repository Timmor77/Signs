import numpy as np
import pytest

from ml.static_dataset import STATIC_LABELS, StaticDataset, encode_hand_shapes
from ml.train_static_reject_v11 import (
    apply_temperature,
    fit_temperature,
    load_negative_shapes,
    recommend_threshold,
    rejection_sweep,
)
from ml.train_static_synthetic_v10 import filter_generated, nearest_real_class


def make_generated(shapes: np.ndarray, labels: np.ndarray) -> StaticDataset:
    return StaticDataset(
        shapes=shapes,
        features=encode_hand_shapes(shapes),
        labels=labels,
        frame_indices=np.full(len(labels), -1, dtype=np.int32),
        source_groups=np.full(len(labels), "generated_static_v2"),
        candidate_counts={},
    )


def test_nearest_real_class_and_filter():
    real = {
        "A": np.zeros((3, 21, 3), dtype=np.float32),
        "B": np.ones((2, 21, 3), dtype=np.float32),
    }
    shapes = np.stack(
        [
            np.full((21, 3), 0.1, dtype=np.float32),
            np.full((21, 3), 0.9, dtype=np.float32),
        ]
    )
    generated = make_generated(shapes, np.array(["A", "A"]))

    nearest = nearest_real_class(shapes, real)
    keep = filter_generated(generated, real)

    assert nearest.tolist() == ["A", "B"]
    assert keep.tolist() == [True, False]


def test_apply_temperature_softens_and_preserves_ranking():
    probabilities = np.array([[0.9, 0.08, 0.02]])

    softened = apply_temperature(probabilities, 2.0)
    sharpened = apply_temperature(probabilities, 0.5)

    assert np.allclose(softened.sum(axis=1), 1.0)
    assert softened[0, 0] < probabilities[0, 0]
    assert sharpened[0, 0] > probabilities[0, 0]
    assert softened[0].argmax() == 0
    with pytest.raises(ValueError, match="strictement positive"):
        apply_temperature(probabilities, 0.0)


def test_fit_temperature_softens_overconfident_errors():
    rng = np.random.default_rng(5)
    # Predictions tres confiantes mais fausses une fois sur deux : la NLL
    # optimale exige une temperature nettement superieure a 1.
    probabilities = np.full((40, 3), 0.005)
    winners = rng.integers(0, 3, size=40)
    probabilities[np.arange(40), winners] = 0.99
    true_indices = winners.copy()
    true_indices[::2] = (winners[::2] + 1) % 3

    temperature = fit_temperature(probabilities, true_indices)
    calibrated = apply_temperature(probabilities, temperature)
    picked_before = probabilities[np.arange(40), true_indices]
    picked_after = calibrated[np.arange(40), true_indices]

    assert temperature > 1.5
    assert -np.log(picked_after).mean() < -np.log(picked_before).mean()


def test_rejection_sweep_and_recommendation():
    letter_probabilities = np.array([[0.95, 0.05], [0.60, 0.40], [0.52, 0.48]])
    letter_labels = np.array([STATIC_LABELS[0], STATIC_LABELS[0], STATIC_LABELS[1]])
    negative_probabilities = np.array([[0.55, 0.45], [0.97, 0.03]])

    sweep = rejection_sweep(
        letter_probabilities, letter_labels, negative_probabilities, [0.5, 0.9]
    )

    assert sweep[0]["letter_coverage"] == 1.0
    assert sweep[0]["accuracy_on_accepted"] == pytest.approx(2 / 3)
    assert sweep[0]["negative_acceptance"] == 1.0
    assert sweep[1]["letter_coverage"] == pytest.approx(1 / 3)
    assert sweep[1]["negative_acceptance"] == 0.5

    recommendation = recommend_threshold(
        {"a": sweep, "b": sweep}, [0.5, 0.9], max_false_positive_rate=0.6
    )
    assert recommendation["threshold"] == 0.9
    assert recommendation["meets_target"] is True
    missed = recommend_threshold({"a": sweep}, [0.5, 0.9], max_false_positive_rate=0.1)
    assert missed["meets_target"] is False


def test_load_negative_shapes_uses_transitions_and_dynamic_returns(tmp_path):
    frames = 12
    base = {
        "valid": np.ones(frames, dtype=bool),
        "sequence_mask": np.ones(frames, dtype=bool),
        "training_mask": np.ones(frames, dtype=bool),
        "hand_shape": np.random.default_rng(3).normal(size=(frames, 21, 3)).astype(np.float32),
        "motion": np.linspace(0.0, 1.0, frames),
    }
    for label in "ABCDEFGHIKLMNOQRSTUVWXY":
        np.savez_compressed(
            tmp_path / f"{label}.npz", stable_mask=np.ones(frames, dtype=bool), **base
        )
    # A : 6 frames de transition, les 3 plus mobiles sont retenues (p50).
    stable = np.ones(frames, dtype=bool)
    stable[6:] = False
    np.savez_compressed(tmp_path / "A.npz", stable_mask=stable, **base)
    # J/P/Z : 4 frames hors training_mask sont retenues telles quelles.
    dynamic = dict(base)
    dynamic["training_mask"] = np.r_[np.ones(frames - 4, dtype=bool), np.zeros(4, dtype=bool)]
    for label in "JPZ":
        np.savez_compressed(tmp_path / f"{label}.npz", stable_mask=np.ones(frames, dtype=bool), **dynamic)

    shapes, counts = load_negative_shapes(tmp_path, motion_percentile=50.0)

    assert counts["A"] == 3
    assert counts["J"] == 4
    assert counts["B"] == 0
    assert len(shapes) == 3 + 3 * 4
    assert shapes.shape[1:] == (21, 3)
