"""Compare les experiences statiques versionnees sans recalculer leurs scores."""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np


def main() -> None:
    roots = [Path("reports/static_baseline_v1"), Path("reports/static_baseline_v2")]
    runs = [json.loads((root / "metrics.json").read_text(encoding="utf-8")) for root in roots]
    mlp = [next(model for model in run["models"] if model["model"] == "MLP") for run in runs]
    metrics = ["accuracy", "macro_f1", "top3_accuracy"]
    labels = ["Top-1", "Macro-F1", "Top-3"]
    x = np.arange(len(metrics))
    width = 0.34
    figure, axis = plt.subplots(figsize=(9, 5.5))
    for index, (name, color) in enumerate((("V1", "#93b4ff"), ("V2 augmentée", "#2563eb"))):
        values = [float(mlp[index][metric]) for metric in metrics]
        bars = axis.bar(x + (index - 0.5) * width, values, width, label=name, color=color)
        for bar, value in zip(bars, values, strict=True):
            axis.text(bar.get_x() + bar.get_width() / 2, value + 0.018, f"{value:.1%}", ha="center")
    axis.set_xticks(x, labels)
    axis.set_ylim(0, 1.04)
    axis.set_ylabel("Score sur 23 captures externes")
    axis.set_title("Effet des frames et augmentations supplémentaires — MLP")
    axis.grid(axis="y", color="#d8dde6", alpha=0.7)
    axis.legend()
    figure.tight_layout()
    output = Path("reports/static-baseline-v1-v2.png")
    figure.savefig(output, dpi=180)
    plt.close(figure)
    print(output)


if __name__ == "__main__":
    main()
