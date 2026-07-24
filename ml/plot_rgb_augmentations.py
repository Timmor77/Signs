"""Construit une planche de controle des augmentations RGB locales."""

from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np

from ml.prepare_rgb_augmentations import PROFILES


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path("Data/augmented/static_rgb_v1"))
    parser.add_argument("--output", type=Path, default=Path("Data/qa/static-rgb-augmentations.jpg"))
    args = parser.parse_args()
    root = args.root
    labels = ("A", "F", "M", "T", "Y")
    cell = 224
    header = 42
    canvas = np.full((header + len(labels) * cell, len(PROFILES) * cell, 3), 248, np.uint8)
    for column, profile in enumerate(PROFILES):
        cv2.putText(canvas, profile, (column * cell + 12, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (35, 35, 35), 1, cv2.LINE_AA)
    for row, label in enumerate(labels):
        originals = sorted((root / label).glob("*__original.jpg"))
        if not originals:
            raise FileNotFoundError(label)
        stem = originals[len(originals) // 2].name.removesuffix("__original.jpg")
        for column, profile in enumerate(PROFILES):
            image = cv2.imread(str(root / label / f"{stem}__{profile}.jpg"))
            if image is None:
                raise FileNotFoundError(f"{label}/{stem}__{profile}.jpg")
            y0 = header + row * cell
            x0 = column * cell
            canvas[y0 : y0 + cell, x0 : x0 + cell] = image
        cv2.putText(canvas, label, (8, header + row * cell + 28), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2, cv2.LINE_AA)
    output = args.output
    output.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(output), canvas, [cv2.IMWRITE_JPEG_QUALITY, 92])
    print(output)


if __name__ == "__main__":
    main()
