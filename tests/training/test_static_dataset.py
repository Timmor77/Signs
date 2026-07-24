import numpy as np
import pytest

from ml.static_dataset import (
    STATIC_LABELS,
    StaticDataset,
    assert_disjoint_sources,
    augment_training_shapes,
    encode_hand_shapes,
    load_generated_dataset,
    select_diverse_indices,
)
from ml.train_static_multisession_sweep import selection_for_strategy


def make_dataset(group: str) -> StaticDataset:
    shapes = np.zeros((1, 21, 3), dtype=np.float32)
    return StaticDataset(
        shapes=shapes,
        features=encode_hand_shapes(shapes),
        labels=np.array(["A"]),
        frame_indices=np.array([0], dtype=np.int32),
        source_groups=np.array([group]),
        candidate_counts={"A": 1},
    )


def test_static_labels_exclude_every_dynamic_letter():
    assert len(STATIC_LABELS) == 23
    assert all(label not in STATIC_LABELS for label in "JPZ")


def test_encoding_exposes_missing_landmark_mask():
    shapes = np.zeros((1, 21, 3), dtype=np.float32)
    shapes[0, 7] = np.nan
    features = encode_hand_shapes(shapes)

    assert features.shape == (1, 84)
    assert np.all(features[0, 21 * 3:] == np.r_[np.ones(7), 0, np.ones(13)])
    assert np.all(features[0, 7 * 3:8 * 3] == 0)


def test_diverse_selection_is_deterministic_and_unique():
    shapes = np.arange(12 * 21 * 3, dtype=np.float32).reshape(12, 21, 3)
    first = select_diverse_indices(shapes, 5)
    second = select_diverse_indices(shapes, 5)

    assert np.array_equal(first, second)
    assert len(np.unique(first)) == 5


def test_augmentation_is_deterministic_and_keeps_labels_balanced():
    shapes = np.zeros((2, 21, 3), dtype=np.float32)
    shapes[:, 9, 1] = 1.0
    labels = np.array(["A", "B"])
    first_features, first_labels = augment_training_shapes(shapes, labels, 3, seed=42)
    second_features, second_labels = augment_training_shapes(shapes, labels, 3, seed=42)

    assert first_features.shape == (8, 84)
    assert np.array_equal(first_labels, np.tile(labels, 4))
    assert np.array_equal(first_labels, second_labels)
    assert np.array_equal(first_features, second_features)


def test_robust_augmentation_is_deterministic_and_rejects_unknown_profile():
    shapes = np.zeros((2, 21, 3), dtype=np.float32)
    shapes[:, 5:9, 1] = np.linspace(0.2, 1.0, 4)
    labels = np.array(["A", "B"])
    first, _ = augment_training_shapes(shapes, labels, 2, seed=7, profile="robust_v2")
    second, _ = augment_training_shapes(shapes, labels, 2, seed=7, profile="robust_v2")

    assert first.shape == (6, 84)
    assert np.array_equal(first, second)
    assert not np.array_equal(first[2:], np.tile(first[:2], (2, 1)))
    with pytest.raises(ValueError, match="Profil d'augmentation inconnu"):
        augment_training_shapes(shapes, labels, 1, seed=7, profile="unknown")


def test_source_overlap_is_rejected():
    with pytest.raises(ValueError, match="Fuite de provenance"):
        assert_disjoint_sources(make_dataset("same"), make_dataset("same"))

    assert_disjoint_sources(make_dataset("train"), make_dataset("external"))


def test_generated_dataset_keeps_only_detected_static_letters(tmp_path):
    feature_file = tmp_path / "generated.npz"
    shapes = np.zeros((4, 21, 3), dtype=np.float32)
    np.savez_compressed(
        feature_file,
        labels=np.array(["R", "T", "J", "R"]),
        detected=np.array([True, True, True, False]),
        hand_shape=shapes,
    )

    dataset = load_generated_dataset(feature_file)

    assert dataset.features.shape == (2, 84)
    assert dataset.labels.tolist() == ["R", "T"]
    assert dataset.candidate_counts == {"R": 1, "T": 1}
    assert set(dataset.source_groups) == {"generated_gemini_rt_v1"}


def test_generated_dataset_rejects_an_empty_detection_set(tmp_path):
    feature_file = tmp_path / "generated-empty.npz"
    np.savez_compressed(
        feature_file,
        labels=np.array(["R"]),
        detected=np.array([False]),
        hand_shape=np.zeros((1, 21, 3), dtype=np.float32),
    )

    with pytest.raises(ValueError, match="Aucune pose synthetique detectee"):
        load_generated_dataset(feature_file)


def test_frame_budget_strategies_are_capped_by_available_frames():
    candidates = {label: 100 for label in STATIC_LABELS}
    candidates["A"] = 50
    fixed = selection_for_strategy({"mode": "fixed", "frames": 96}, candidates)
    adaptive = selection_for_strategy(
        {"mode": "adaptive", "fraction": 0.5, "minimum": 64, "maximum": 160},
        candidates,
    )

    assert fixed["A"] == 50
    assert fixed["B"] == 96
    assert adaptive["A"] == 50
    assert adaptive["B"] == 64
