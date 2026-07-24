"""Cree des planches numerotees pour revoir les bornes de J, P et Z."""

from __future__ import annotations

import argparse
from pathlib import Path

import cv2
import numpy as np

from ml.extract_landmarks import DYNAMIC_LETTERS


def build_sheet(video: Path, output: Path, every: int) -> None:
    capture = cv2.VideoCapture(str(video))
    frames: list[np.ndarray] = []
    index = 0
    while True:
        ok, frame = capture.read()
        if not ok:
            break
        if index % every == 0:
            preview = cv2.resize(frame, (180, 320), interpolation=cv2.INTER_AREA)
            cv2.rectangle(preview, (0, 0), (95, 34), (255, 255, 255), -1)
            cv2.putText(preview, f"f{index}", (7, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (20, 20, 20), 2)
            frames.append(preview)
        index += 1
    capture.release()
    if not frames:
        raise RuntimeError(f"Aucune frame lue dans {video}")
    columns = 6
    rows = int(np.ceil(len(frames) / columns))
    sheet = np.full((rows * 320, columns * 180, 3), 245, dtype=np.uint8)
    for item, frame in enumerate(frames):
        row, column = divmod(item, columns)
        sheet[row * 320:(row + 1) * 320, column * 180:(column + 1) * 180] = frame
    output.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(output), sheet, [cv2.IMWRITE_JPEG_QUALITY, 92])


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--video-dir", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--every", type=int, default=15)
    args = parser.parse_args()
    for label in sorted(DYNAMIC_LETTERS):
        build_sheet(args.video_dir / f"{label}.mp4", args.output_dir / f"{label}-frames.jpg", args.every)
        print(args.output_dir / f"{label}-frames.jpg")


if __name__ == "__main__":
    main()
