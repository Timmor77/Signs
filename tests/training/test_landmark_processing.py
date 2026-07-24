import numpy as np

from ml.extract_landmarks import (
    DYNAMIC_LETTERS,
    build_repetition_masks,
    compute_repetition_wrist_trajectory,
    interpolate_short_gaps,
    normalize_hand_shape,
    validate_feature_archive,
)


def test_dynamic_letters_keep_user_defined_temporal_classes():
    assert DYNAMIC_LETTERS == {"J", "P", "Z"}


def test_short_gap_interpolation_does_not_fill_long_or_edge_gaps():
    values = np.full((9, 21, 3), np.nan, dtype=np.float32)
    detected = np.array([False, True, True, False, False, True, False, False, False])
    values[1] = 1.0
    values[2] = 2.0
    values[5] = 5.0

    filled, interpolated = interpolate_short_gaps(values, detected, max_gap=2)

    assert interpolated.tolist() == [False, False, False, True, True, False, False, False, False]
    assert np.allclose(filled[3], 3.0)
    assert np.allclose(filled[4], 4.0)
    assert np.isnan(filled[0]).all()
    assert np.isnan(filled[6:]).all()


def test_hand_shape_is_wrist_centered_and_scale_normalized():
    landmarks = np.zeros((1, 21, 3), dtype=np.float32)
    landmarks[0, 0] = [0.2, 0.3, 0.0]
    landmarks[0, 9] = [0.2, 0.5, 0.0]
    landmarks[0, 8] = [0.4, 0.3, 0.0]

    normalized = normalize_hand_shape(landmarks, np.array([True]))

    assert np.allclose(normalized[0, 0], 0.0)
    assert np.isclose(np.linalg.norm(normalized[0, 9, :2]), 1.0)
    assert np.allclose(normalized[0, 8, :2], [1.0, 0.0])


def test_repetition_masks_exclude_transitions_and_reset_trajectory():
    bounds = np.array([[1, 2], [5, 7]], dtype=np.int32)
    repetition_id, training_mask = build_repetition_masks(9, bounds)
    landmarks = np.zeros((9, 21, 3), dtype=np.float32)
    landmarks[:, 0, 0] = np.arange(9)
    trajectory = compute_repetition_wrist_trajectory(
        landmarks, np.ones(9, dtype=bool), bounds
    )

    assert repetition_id.tolist() == [-1, 1, 1, -1, -1, 2, 2, 2, -1]
    assert training_mask.tolist() == [False, True, True, False, False, True, True, True, False]
    assert trajectory[1, 0] == 0.0
    assert trajectory[2, 0] == 1.0
    assert trajectory[5, 0] == 0.0
    assert np.isnan(trajectory[4]).all()


def test_feature_archive_schema_and_temporal_policy(tmp_path):
    frames = 4
    path = tmp_path / "J.npz"
    vectors = np.zeros((frames, 21, 3), dtype=np.float32)
    masks = np.ones(frames, dtype=bool)
    repetition_bounds = np.array([[0, 1], [3, 3]], dtype=np.int32)
    repetition_id, training_mask = build_repetition_masks(frames, repetition_bounds)
    np.savez_compressed(
        path,
        label=np.array("J"),
        dynamic_letter=np.array(True),
        timestamp_ms=np.arange(frames, dtype=np.int32) * 33,
        detected=masks,
        fallback_detected=np.zeros(frames, dtype=bool),
        interpolated=np.zeros(frames, dtype=bool),
        valid=masks,
        sequence_mask=masks,
        stable_mask=masks,
        training_mask=training_mask,
        repetition_id=repetition_id,
        repetition_bounds=repetition_bounds,
        repetition_count=np.array(2, dtype=np.int16),
        image_landmarks=vectors,
        image_landmarks_filled=vectors,
        world_landmarks=vectors,
        world_landmarks_filled=vectors,
        hand_shape=vectors,
        wrist_trajectory=np.zeros((frames, 3), dtype=np.float32),
        repetition_wrist_trajectory=np.zeros((frames, 3), dtype=np.float32),
        motion=np.zeros(frames, dtype=np.float32),
        handedness=np.array(["Right"] * frames),
        handedness_score=np.ones(frames, dtype=np.float32),
    )

    validate_feature_archive(path)
