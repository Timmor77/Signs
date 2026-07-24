import numpy as np
import pytest

from ml.static_dataset import (
    augment_training_shapes,
    canonicalize_right_hand,
    encode_hand_shapes,
    geometric_cosines,
    geometric_distances,
    geometric_features,
)
from ml.train_static_loso_v7 import rotate_shapes


def make_shapes(count: int = 5, seed: int = 11) -> np.ndarray:
    rng = np.random.default_rng(seed)
    return rng.normal(scale=0.5, size=(count, 21, 3)).astype(np.float32)


def test_geometric_features_shape_and_rotation_invariance():
    shapes = make_shapes()

    features = geometric_features(shapes)
    rotated = geometric_features(rotate_shapes(shapes, 33.0))

    assert features.shape == (5, 33)
    assert np.isfinite(features).all()
    assert np.allclose(features, rotated, atol=1e-4)
    with pytest.raises(ValueError, match="Forme de landmarks inattendue"):
        geometric_features(shapes[:, :20])


def test_geometric_features_fill_missing_landmarks_with_zero():
    shapes = make_shapes(2)
    shapes[0, 8] = np.nan

    features = geometric_features(shapes)

    assert np.isfinite(features).all()
    # Les distances dependant du landmark 8 manquant retombent a zero :
    # feature 0 = bout pouce-bout index, feature 18 = pouce vers landmark 8.
    for column in (0, 18):
        assert features[0, column] == 0.0
        assert features[1, column] > 0.0


def test_encode_hand_shapes_feature_sets():
    shapes = make_shapes(3)

    base = encode_hand_shapes(shapes)
    geo = encode_hand_shapes(shapes, feature_set="geo_v1")
    angles = encode_hand_shapes(shapes, feature_set="geo_angles")
    ratios = encode_hand_shapes(shapes, feature_set="geo_ratios")

    assert base.shape == (3, 84)
    assert geo.shape == (3, 117)
    assert angles.shape == (3, 98)  # base + 14 cosinus
    assert ratios.shape == (3, 117)  # base + 19 ratios + 14 cosinus
    assert np.array_equal(geo[:, :84], base)
    assert np.array_equal(angles[:, :84], base)
    # geo_angles ne contient aucune distance : ses extras égalent les cosinus.
    assert np.allclose(angles[:, 84:], geometric_cosines(shapes))
    with pytest.raises(ValueError, match="Jeu de features inconnu"):
        encode_hand_shapes(shapes, feature_set="geo_v9")


def test_geo_components_split_and_ratio_scale_invariance():
    shapes = make_shapes(4)

    distances = geometric_distances(shapes)
    cosines = geometric_cosines(shapes)
    combined = geometric_features(shapes)

    assert distances.shape == (4, 19)
    assert cosines.shape == (4, 14)
    assert np.allclose(combined, np.concatenate([distances, cosines], axis=1))
    # Les ratios de distances sont invariants à une homothétie de la main ;
    # les distances brutes, non.
    scaled = shapes * 2.5
    ratio_a = encode_hand_shapes(shapes, feature_set="geo_ratios")[:, 84:103]
    ratio_b = encode_hand_shapes(scaled, feature_set="geo_ratios")[:, 84:103]
    assert np.allclose(ratio_a, ratio_b, atol=1e-4)
    assert not np.allclose(geometric_distances(shapes), geometric_distances(scaled))


def test_canonicalize_right_hand_flips_only_left_hands():
    shapes = make_shapes(2)
    original = shapes.copy()

    canonical = canonicalize_right_hand(shapes, np.array(["Left", "Right"]))

    assert np.allclose(canonical[0, :, 0], -original[0, :, 0])
    assert np.allclose(canonical[0, :, 1:], original[0, :, 1:])
    assert np.allclose(canonical[1], original[1])
    assert np.allclose(shapes, original)
    with pytest.raises(ValueError, match="tailles differentes"):
        canonicalize_right_hand(shapes, np.array(["Left"]))


def landmark_x_means(features: np.ndarray) -> np.ndarray:
    coordinates = features[:, :63].reshape(len(features), 21, 3)
    return coordinates[:, 1:, 0].mean(axis=1)


def test_robust_v3_right_hand_never_mirrors_while_v2_does():
    shapes = np.zeros((2, 21, 3), dtype=np.float32)
    shapes[:, 1:, 0] = 1.0
    labels = np.array(["A", "B"])

    mirrored, _ = augment_training_shapes(shapes, labels, 40, seed=3, profile="robust_v2")
    canonical, _ = augment_training_shapes(
        shapes, labels, 40, seed=3, profile="robust_v3_right_hand"
    )

    assert (landmark_x_means(mirrored) < 0).any()
    assert (landmark_x_means(canonical) > 0).all()


def test_augmentation_forwards_feature_set():
    shapes = make_shapes(2)
    labels = np.array(["A", "B"])

    features, augmented_labels = augment_training_shapes(
        shapes, labels, 2, seed=5, profile="robust_v3_right_hand", feature_set="geo_v1"
    )

    assert features.shape == (6, 117)
    assert len(augmented_labels) == 6
