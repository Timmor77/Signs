import numpy as np

from ml.prepare_rgb_augmentations import PROFILES, apply_profile, crop_square, hand_mask


def test_rgb_profiles_preserve_shape_and_change_pixels():
    image = np.full((96, 96, 3), (120, 150, 190), dtype=np.uint8)
    points = np.array([[20, 20], [75, 20], [75, 75], [20, 75]], dtype=np.float32)
    mask = hand_mask(image.shape[:2], points)

    outputs = [apply_profile(image, mask, profile) for profile in PROFILES]

    assert all(output.shape == image.shape for output in outputs)
    assert np.array_equal(outputs[0], image)
    assert all(np.any(output != image) for output in outputs[1:])


def test_square_crop_uses_normalized_landmarks():
    frame = np.zeros((100, 200, 3), dtype=np.uint8)
    landmarks = np.zeros((21, 3), dtype=np.float32)
    landmarks[:, 0] = np.linspace(0.3, 0.6, 21)
    landmarks[:, 1] = np.linspace(0.2, 0.8, 21)

    crop, local = crop_square(frame, landmarks)

    assert crop.size > 0
    assert local.shape == (21, 2)
    assert np.all(local.min(axis=0) >= 0)
