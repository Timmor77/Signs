from pathlib import Path

import numpy as np

from ml.prepare_validation_images import letterbox_square, ordered_source_files


def test_validation_sources_follow_natural_a_to_z_order(tmp_path: Path):
    names = [f"{chr(65 + index)}.png" for index in range(26)]
    for name in names:
        (tmp_path / name).touch()

    files = ordered_source_files(tmp_path)

    assert len(files) == 26
    assert files[0].name == "A.png"
    assert files[1].name == "B.png"
    assert files[-1].name == "Z.png"


def test_letterbox_preserves_aspect_ratio_and_target_shape():
    image = np.zeros((100, 200, 3), dtype=np.uint8)
    prepared = letterbox_square(image, size=400, background=245)

    assert prepared.shape == (400, 400, 3)
    assert np.all(prepared[:100] == 245)
    assert np.all(prepared[100:300] == 0)
    assert np.all(prepared[300:] == 245)
