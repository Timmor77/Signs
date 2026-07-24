import numpy as np

from ml.static_dataset import STATIC_LABELS
from ml.evaluate_signer_independent_v12 import calibration_report


def test_calibration_report_softens_overconfidence():
    # Une prédiction par lettre, forte confiance mais une partie fausse.
    probabilities = np.full((len(STATIC_LABELS), len(STATIC_LABELS)), 0.001)
    for index in range(len(STATIC_LABELS)):
        probabilities[index, index] = 0.9 - 0.001 * (len(STATIC_LABELS) - 1)
    # Rend une lettre sur trois fausse en déplaçant le pic.
    for index in range(0, len(STATIC_LABELS), 3):
        wrong = (index + 1) % len(STATIC_LABELS)
        probabilities[index, index], probabilities[index, wrong] = (
            probabilities[index, wrong],
            probabilities[index, index],
        )

    report = calibration_report(probabilities, temperature=3.4428)

    assert report["temperature"] == 3.4428
    assert report["calibrated"]["mean_confidence"] < report["uncalibrated"]["mean_confidence"]
    assert 0.0 <= report["calibrated"]["ece_5_bins"] <= 1.0
    assert report["calibrated"]["nll"] > 0.0
