"""Produit une visualisation de controle des repetitions de J, P et Z."""

import argparse
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from ml.extract_landmarks import DYNAMIC_LETTERS


COLORS = ("#2563eb", "#f97316", "#16a34a", "#9333ea")
TRACKED_LANDMARK = {"J": 20, "P": 8, "Z": 8}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--feature-dir", type=Path, default=Path("Data/features/session_001"))
    parser.add_argument("--output", type=Path, default=Path("Data/qa/dynamic-trajectories.png"))
    parser.add_argument("--session-id", default="session_001")
    args = parser.parse_args()
    feature_dir = args.feature_dir
    output = args.output
    output.parent.mkdir(parents=True, exist_ok=True)
    figure, axes = plt.subplots(2, 3, figsize=(18, 10), constrained_layout=True)

    for column, label in enumerate(sorted(DYNAMIC_LETTERS)):
        trajectory_axis = axes[0, column]
        motion_axis = axes[1, column]
        with np.load(feature_dir / f"{label}.npz") as data:
            all_landmarks = data["image_landmarks_filled"]
            bounds = data["repetition_bounds"]
            sequence_mask = data["sequence_mask"]
            motion = data["motion"].copy()

            tracked = TRACKED_LANDMARK[label]
            full_path = all_landmarks[:, tracked, :2].copy()
            full_path[~sequence_mask] = np.nan
            trajectory_axis.plot(
                full_path[:, 0], full_path[:, 1],
                color="#b5b5b5", linewidth=1.2, label="video complete",
            )

            frames = np.arange(len(motion))
            motion[~np.isfinite(motion)] = 0.0
            smooth_motion = np.convolve(motion, np.ones(7) / 7, mode="same")
            motion_axis.plot(frames, smooth_motion, color="#777777", linewidth=1.2)

            for repetition, (start, end) in enumerate(bounds, start=1):
                start, end = int(start), int(end)
                color = COLORS[(repetition - 1) % len(COLORS)]
                landmarks = all_landmarks[start:end + 1, tracked, :2]
                trajectory_axis.plot(
                    landmarks[:, 0], landmarks[:, 1],
                    color=color, label=f"prise {repetition}", linewidth=2.8,
                )
                trajectory_axis.scatter(
                    landmarks[0, 0], landmarks[0, 1],
                    color=color, marker="o", s=42, zorder=3,
                )
                trajectory_axis.scatter(
                    landmarks[-1, 0], landmarks[-1, 1],
                    color=color, marker="x", s=55, linewidth=2.2, zorder=3,
                )
                motion_axis.axvspan(start, end, color=color, alpha=0.22)
                motion_axis.text(
                    (start + end) / 2,
                    max(float(smooth_motion.max()), 1e-6) * 0.94,
                    f"prise {repetition}",
                    color=color,
                    ha="center",
                    va="top",
                    fontsize=9,
                    fontweight="bold",
                )

        trajectory_axis.set_title(f"{label} — {len(bounds)} repetitions")
        trajectory_axis.set_aspect("equal", adjustable="box")
        trajectory_axis.invert_yaxis()
        trajectory_axis.grid(alpha=0.2)
        trajectory_axis.legend(fontsize=9)
        trajectory_axis.set_xlabel("x image")
        trajectory_axis.set_ylabel("y image")

        motion_axis.set_title(f"{label} — mouvement par frame")
        motion_axis.set_xlabel("frame")
        motion_axis.set_ylabel("mouvement lisse")
        motion_axis.grid(alpha=0.2)

    figure.suptitle(
        f"Repetitions dynamiques {args.session_id} — gris = video, couleurs = training_mask",
        fontsize=16,
        fontweight="bold",
    )
    figure.savefig(output, dpi=170)
    print(output)


if __name__ == "__main__":
    main()
