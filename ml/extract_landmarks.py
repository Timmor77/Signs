"""Extrait les landmarks MediaPipe des videos normalisees de l'alphabet LSF."""

from __future__ import annotations

import argparse
import csv
import json
from dataclasses import asdict, dataclass
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np


DYNAMIC_LETTERS = frozenset({"J", "P", "Z"})
HAND_CONNECTIONS = (
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (17, 18), (18, 19), (19, 20), (0, 17),
)


@dataclass(frozen=True)
class QualityRecord:
    session_id: str
    label: str
    temporal_mode: str
    total_frames: int
    detected_frames: int
    fallback_frames: int
    interpolated_frames: int
    detection_rate: float
    core_detection_rate: float
    sequence_start_frame: int
    sequence_end_frame: int
    trimmed_leading_frames: int
    trimmed_trailing_frames: int
    longest_missing_run: int
    stable_frames: int
    repetitions: int
    training_frames: int
    handedness: str
    handedness_score_mean: float
    motion_mean: float
    motion_p95: float
    quality_status: str
    feature_file: str


def interpolate_short_gaps(
    values: np.ndarray, detected: np.ndarray, max_gap: int = 3
) -> tuple[np.ndarray, np.ndarray]:
    """Interpole uniquement les trous encadres de longueur <= max_gap."""
    result = values.copy()
    interpolated = np.zeros(len(detected), dtype=bool)
    index = 0
    while index < len(detected):
        if detected[index]:
            index += 1
            continue
        start = index
        while index < len(detected) and not detected[index]:
            index += 1
        stop = index
        gap = stop - start
        if start == 0 or stop == len(detected) or gap > max_gap:
            continue
        left = result[start - 1]
        right = result[stop]
        for offset, frame_index in enumerate(range(start, stop), start=1):
            alpha = offset / (gap + 1)
            result[frame_index] = (1.0 - alpha) * left + alpha * right
            interpolated[frame_index] = True
    return result, interpolated


def normalize_hand_shape(landmarks: np.ndarray, valid: np.ndarray) -> np.ndarray:
    """Centre au poignet et normalise par la taille de la paume, frame par frame."""
    normalized = np.full_like(landmarks, np.nan, dtype=np.float32)
    for frame_index in np.flatnonzero(valid):
        hand = landmarks[frame_index]
        centered = hand - hand[0]
        palm_scale = np.linalg.norm(hand[9, :2] - hand[0, :2])
        if palm_scale < 1e-6:
            continue
        normalized[frame_index] = centered / palm_scale
    return normalized


def compute_motion(landmarks: np.ndarray, valid: np.ndarray) -> np.ndarray:
    """Retourne la vitesse moyenne des 21 points entre frames consecutives."""
    motion = np.full(len(valid), np.nan, dtype=np.float32)
    for frame_index in range(1, len(valid)):
        if valid[frame_index] and valid[frame_index - 1]:
            delta = landmarks[frame_index, :, :2] - landmarks[frame_index - 1, :, :2]
            motion[frame_index] = np.linalg.norm(delta, axis=1).mean()
    return motion


def longest_false_run(mask: np.ndarray) -> int:
    longest = current = 0
    for value in mask:
        if value:
            current = 0
        else:
            current += 1
            longest = max(longest, current)
    return longest


def stable_frame_mask(motion: np.ndarray, valid: np.ndarray) -> np.ndarray:
    """Selectionne les frames les moins mobiles pour les lettres statiques."""
    candidates = motion[np.isfinite(motion)]
    stable = np.zeros(len(valid), dtype=bool)
    if not len(candidates):
        return stable
    threshold = float(np.quantile(candidates, 0.45))
    stable = valid & np.isfinite(motion) & (motion <= threshold)
    return stable


def build_repetition_masks(
    frame_count: int, bounds: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """Construit un identifiant par frame sans inclure les retours entre prises."""
    repetition_id = np.full(frame_count, -1, dtype=np.int16)
    training_mask = np.zeros(frame_count, dtype=bool)
    previous_end = -1
    for index, (start, end) in enumerate(bounds, start=1):
        start, end = int(start), int(end)
        if start < 0 or end < start or end >= frame_count:
            raise ValueError(f"Bornes de repetition invalides: {start}-{end}")
        if start <= previous_end:
            raise ValueError("Les repetitions doivent etre triees et disjointes")
        repetition_id[start:end + 1] = index
        training_mask[start:end + 1] = True
        previous_end = end
    return repetition_id, training_mask


def compute_repetition_wrist_trajectory(
    landmarks: np.ndarray,
    valid: np.ndarray,
    bounds: np.ndarray,
) -> np.ndarray:
    """Recentre la trajectoire au debut de chaque repetition independante."""
    trajectory = np.full((len(valid), 3), np.nan, dtype=np.float32)
    for start, end in bounds:
        indices = np.flatnonzero(valid[int(start):int(end) + 1]) + int(start)
        if len(indices):
            trajectory[indices] = landmarks[indices, 0] - landmarks[indices[0], 0]
    return trajectory


def validate_feature_archive(path: Path) -> None:
    """Valide le contrat de tenseurs d'une archive generee."""
    with np.load(path) as data:
        required = {
            "timestamp_ms", "detected", "fallback_detected", "interpolated",
            "valid", "sequence_mask", "stable_mask", "image_landmarks",
            "image_landmarks_filled", "world_landmarks",
            "world_landmarks_filled", "hand_shape", "wrist_trajectory",
            "motion", "handedness", "handedness_score", "training_mask",
            "repetition_id", "repetition_bounds", "repetition_count",
            "repetition_wrist_trajectory",
        }
        missing = required.difference(data.files)
        if missing:
            raise ValueError(f"Champs absents dans {path}: {sorted(missing)}")
        frames = len(data["timestamp_ms"])
        for key in (
            "detected", "fallback_detected", "interpolated", "valid",
            "sequence_mask", "stable_mask", "motion", "handedness",
            "handedness_score", "training_mask", "repetition_id",
        ):
            if data[key].shape != (frames,):
                raise ValueError(f"Forme invalide pour {key}: {data[key].shape}")
        for key in (
            "image_landmarks", "image_landmarks_filled", "world_landmarks",
            "world_landmarks_filled", "hand_shape",
        ):
            if data[key].shape != (frames, 21, 3):
                raise ValueError(f"Forme invalide pour {key}: {data[key].shape}")
        if data["wrist_trajectory"].shape != (frames, 3):
            raise ValueError("Forme invalide pour wrist_trajectory")
        if data["repetition_wrist_trajectory"].shape != (frames, 3):
            raise ValueError("Forme invalide pour repetition_wrist_trajectory")
        bounds = data["repetition_bounds"]
        if bounds.ndim != 2 or bounds.shape[1:] != (2,):
            raise ValueError("Forme invalide pour repetition_bounds")
        if int(data["repetition_count"]) != len(bounds):
            raise ValueError("repetition_count incoherent")
        if frames > 1 and not np.all(np.diff(data["timestamp_ms"]) > 0):
            raise ValueError("Les timestamps ne sont pas strictement croissants")
        if np.any(data["sequence_mask"] & ~data["valid"]):
            raise ValueError("sequence_mask contient des frames invalides")
        label = str(data["label"])
        expected_dynamic = label in DYNAMIC_LETTERS
        if bool(data["dynamic_letter"]) != expected_dynamic:
            raise ValueError(f"Politique dynamique incoherente pour {label}")
        if expected_dynamic:
            expected_ids, expected_training = build_repetition_masks(frames, bounds)
            if not np.array_equal(data["repetition_id"], expected_ids):
                raise ValueError("repetition_id incoherent avec les bornes")
            if not np.array_equal(data["training_mask"], expected_training & data["valid"]):
                raise ValueError("training_mask inclut une transition ou une frame invalide")
        elif len(bounds) or np.any(data["repetition_id"] >= 0):
            raise ValueError("Une lettre statique ne doit pas avoir de repetitions dynamiques")


def draw_landmarks(frame: np.ndarray, landmarks: np.ndarray, label: str) -> np.ndarray:
    canvas = frame.copy()
    height, width = canvas.shape[:2]
    points = [
        (int(np.clip(point[0], 0, 1) * width), int(np.clip(point[1], 0, 1) * height))
        for point in landmarks
    ]
    for start, end in HAND_CONNECTIONS:
        cv2.line(canvas, points[start], points[end], (255, 180, 40), 3, cv2.LINE_AA)
    for point in points:
        cv2.circle(canvas, point, 5, (20, 70, 240), -1, cv2.LINE_AA)
    cv2.putText(canvas, label, (24, 72), cv2.FONT_HERSHEY_SIMPLEX, 2, (255, 255, 255), 8)
    cv2.putText(canvas, label, (24, 72), cv2.FONT_HERSHEY_SIMPLEX, 2, (20, 20, 20), 3)
    return canvas


def extract_video(
    video_path: Path,
    label: str,
    output_path: Path,
    qa_path: Path,
    landmarker: object,
    fallback_landmarker: object,
    session_id: str,
    repetition_bounds: np.ndarray,
) -> QualityRecord:
    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        raise RuntimeError(f"Impossible d'ouvrir {video_path}")

    fps = float(capture.get(cv2.CAP_PROP_FPS))
    expected_frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    image_landmarks: list[np.ndarray] = []
    world_landmarks: list[np.ndarray] = []
    detected: list[bool] = []
    fallback_detected: list[bool] = []
    handedness: list[str] = []
    handedness_scores: list[float] = []
    timestamps: list[int] = []
    frames_for_qa: list[np.ndarray] = []
    frame_index = 0

    while True:
        ok, frame = capture.read()
        if not ok:
            break
        timestamp_ms = int(round(frame_index * 1000.0 / fps))
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = landmarker.detect_for_video(mp_image, timestamp_ms)
        used_fallback = False
        if not result.hand_landmarks:
            fallback_result = fallback_landmarker.detect(mp_image)
            if fallback_result.hand_landmarks:
                result = fallback_result
                used_fallback = True

        if result.hand_landmarks:
            hand = np.array(
                [[point.x, point.y, point.z] for point in result.hand_landmarks[0]],
                dtype=np.float32,
            )
            world = np.array(
                [[point.x, point.y, point.z] for point in result.hand_world_landmarks[0]],
                dtype=np.float32,
            )
            category = result.handedness[0][0]
            image_landmarks.append(hand)
            world_landmarks.append(world)
            detected.append(True)
            fallback_detected.append(used_fallback)
            handedness.append(category.category_name)
            handedness_scores.append(float(category.score))
            if frame_index in {expected_frames // 4, expected_frames // 2, 3 * expected_frames // 4}:
                frames_for_qa.append(draw_landmarks(frame, hand, label))
        else:
            image_landmarks.append(np.full((21, 3), np.nan, dtype=np.float32))
            world_landmarks.append(np.full((21, 3), np.nan, dtype=np.float32))
            detected.append(False)
            fallback_detected.append(False)
            handedness.append("")
            handedness_scores.append(np.nan)
        timestamps.append(timestamp_ms)
        frame_index += 1

    capture.release()
    if not frame_index:
        raise RuntimeError(f"Aucune frame lue dans {video_path}")

    image_array = np.stack(image_landmarks)
    world_array = np.stack(world_landmarks)
    detected_array = np.asarray(detected, dtype=bool)
    fallback_array = np.asarray(fallback_detected, dtype=bool)
    image_filled, interpolated = interpolate_short_gaps(image_array, detected_array)
    world_filled, world_interpolated = interpolate_short_gaps(world_array, detected_array)
    valid = detected_array | interpolated | world_interpolated
    hand_shape = normalize_hand_shape(image_filled, valid)
    motion = compute_motion(image_filled, valid)
    stable = stable_frame_mask(motion, valid)

    first_valid = int(np.flatnonzero(valid)[0]) if valid.any() else 0
    last_valid = int(np.flatnonzero(valid)[-1]) if valid.any() else -1
    sequence_mask = np.zeros(frame_index, dtype=bool)
    if last_valid >= first_valid:
        sequence_mask[first_valid:last_valid + 1] = valid[first_valid:last_valid + 1]
    wrist_trajectory = np.full((frame_index, 3), np.nan, dtype=np.float32)
    if valid.any():
        wrist_trajectory[valid] = image_filled[valid, 0] - image_filled[first_valid, 0]
    repetition_id, repetition_mask = build_repetition_masks(frame_index, repetition_bounds)
    training_mask = (repetition_mask & valid) if label in DYNAMIC_LETTERS else stable
    repetition_wrist_trajectory = compute_repetition_wrist_trajectory(
        image_filled, valid, repetition_bounds
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        output_path,
        schema_version=np.array("1.1"),
        session_id=np.array(session_id),
        label=np.array(label),
        dynamic_letter=np.array(label in DYNAMIC_LETTERS),
        temporal_mode=np.array("reviewed_repetitions" if label in DYNAMIC_LETTERS else "stable_frames"),
        fps=np.array(fps, dtype=np.float32),
        timestamp_ms=np.asarray(timestamps, dtype=np.int32),
        detected=detected_array,
        fallback_detected=fallback_array,
        interpolated=interpolated,
        valid=valid,
        sequence_mask=sequence_mask,
        stable_mask=stable,
        training_mask=training_mask,
        repetition_id=repetition_id,
        repetition_bounds=repetition_bounds.astype(np.int32),
        repetition_count=np.array(len(repetition_bounds), dtype=np.int16),
        image_landmarks=image_array,
        image_landmarks_filled=image_filled,
        world_landmarks=world_array,
        world_landmarks_filled=world_filled,
        hand_shape=hand_shape,
        wrist_trajectory=wrist_trajectory,
        repetition_wrist_trajectory=repetition_wrist_trajectory,
        motion=motion,
        handedness=np.asarray(handedness),
        handedness_score=np.asarray(handedness_scores, dtype=np.float32),
    )
    validate_feature_archive(output_path)

    if frames_for_qa:
        qa_path.parent.mkdir(parents=True, exist_ok=True)
        preview = np.concatenate(
            [cv2.resize(frame, (180, 320)) for frame in frames_for_qa], axis=1
        )
        cv2.imwrite(str(qa_path), preview)

    finite_motion = motion[np.isfinite(motion)]
    detected_scores = np.asarray(handedness_scores, dtype=np.float32)
    detected_scores = detected_scores[np.isfinite(detected_scores)]
    detected_hands = [name for name in handedness if name]
    majority_hand = max(set(detected_hands), key=detected_hands.count) if detected_hands else ""
    detection_rate = float(detected_array.mean())
    leading_trim = first_valid if valid.any() else frame_index
    trailing_trim = frame_index - last_valid - 1 if valid.any() else 0
    core_detected = detected_array[first_valid:last_valid + 1] if valid.any() else detected_array
    core_detection_rate = float(core_detected.mean()) if len(core_detected) else 0.0
    longest_missing = longest_false_run(core_detected)
    core_passes = core_detection_rate >= 0.98 and longest_missing <= 3
    if core_passes and (leading_trim or trailing_trim):
        status = "pass_trimmed"
    elif core_passes:
        status = "pass"
    else:
        status = "review"

    return QualityRecord(
        session_id=session_id,
        label=label,
        temporal_mode="reviewed_repetitions" if label in DYNAMIC_LETTERS else "stable_frames",
        total_frames=frame_index,
        detected_frames=int(detected_array.sum()),
        fallback_frames=int(fallback_array.sum()),
        interpolated_frames=int(interpolated.sum()),
        detection_rate=round(detection_rate, 6),
        core_detection_rate=round(core_detection_rate, 6),
        sequence_start_frame=first_valid,
        sequence_end_frame=last_valid,
        trimmed_leading_frames=leading_trim,
        trimmed_trailing_frames=trailing_trim,
        longest_missing_run=longest_missing,
        stable_frames=int(stable.sum()),
        repetitions=len(repetition_bounds),
        training_frames=int(training_mask.sum()),
        handedness=majority_hand,
        handedness_score_mean=round(float(detected_scores.mean()), 6) if len(detected_scores) else 0.0,
        motion_mean=round(float(finite_motion.mean()), 8) if len(finite_motion) else 0.0,
        motion_p95=round(float(np.quantile(finite_motion, 0.95)), 8) if len(finite_motion) else 0.0,
        quality_status=status,
        feature_file=output_path.name,
    )


def build_contact_sheet(qa_dir: Path, output_path: Path) -> None:
    images = []
    for label in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        image = cv2.imread(str(qa_dir / f"{label}.jpg"))
        if image is not None:
            images.append(image)
    if not images:
        return
    cell_width, cell_height = 540, 320
    sheet = np.full((6 * cell_height, 5 * cell_width, 3), 255, dtype=np.uint8)
    for index, image in enumerate(images):
        row, column = divmod(index, 5)
        sheet[
            row * cell_height:(row + 1) * cell_height,
            column * cell_width:(column + 1) * cell_width,
        ] = cv2.resize(image, (cell_width, cell_height))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(output_path), sheet)


def load_repetition_bounds(path: Path) -> dict[str, np.ndarray]:
    """Charge les bornes inclusives validees manuellement pour J, P et Z."""
    with path.open(newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    grouped: dict[str, list[tuple[int, int, int]]] = {}
    for row in rows:
        label = row["label"]
        grouped.setdefault(label, []).append(
            (int(row["repetition_id"]), int(row["start_frame"]), int(row["end_frame"]))
        )
    if set(grouped) != DYNAMIC_LETTERS:
        raise ValueError(f"Lettres dynamiques du manifeste inattendues: {sorted(grouped)}")
    result: dict[str, np.ndarray] = {}
    for label, repetitions in grouped.items():
        repetitions.sort()
        expected_ids = list(range(1, len(repetitions) + 1))
        if [item[0] for item in repetitions] != expected_ids:
            raise ValueError(f"Identifiants de repetition non continus pour {label}")
        result[label] = np.asarray(
            [(start, end) for _, start, end in repetitions], dtype=np.int32
        ).reshape(-1, 2)
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=Path("Data/manifests/session_001.csv"))
    parser.add_argument("--video-dir", type=Path, default=Path("Data/processed/session_001"))
    parser.add_argument("--output-dir", type=Path, default=Path("Data/features/session_001"))
    parser.add_argument("--report", type=Path, default=Path("Data/manifests/session_001_landmarks.csv"))
    parser.add_argument("--summary", type=Path, default=Path("Data/manifests/session_001_landmarks.json"))
    parser.add_argument("--qa-dir", type=Path, default=Path("Data/qa/landmarks/session_001"))
    parser.add_argument("--model", type=Path, default=Path("models/mediapipe/hand_landmarker.task"))
    parser.add_argument(
        "--repetitions",
        type=Path,
        default=Path("Data/manifests/session_001_repetitions.csv"),
    )
    parser.add_argument(
        "--static-only",
        action="store_true",
        help=(
            "Ignore J/P/Z et n'exige aucun manifeste de repetitions revise. "
            "Reserve aux sessions destinees au seul modele statique, par exemple "
            "un test signer-independent dont les prises dynamiques ne sont pas revisees."
        ),
    )
    args = parser.parse_args()

    if not args.model.exists():
        raise FileNotFoundError(f"Modele MediaPipe absent: {args.model}")

    with args.manifest.open(newline="", encoding="utf-8-sig") as handle:
        manifest = list(csv.DictReader(handle))
    labels = "".join(row["label"] for row in manifest)
    if labels != "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        raise ValueError(f"Labels inattendus dans le manifeste: {labels}")
    if args.static_only:
        manifest = [row for row in manifest if row["label"] not in DYNAMIC_LETTERS]
        repetition_bounds: dict[str, np.ndarray] = {}
    else:
        repetition_bounds = load_repetition_bounds(args.repetitions)

    options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(args.model)),
        running_mode=mp.tasks.vision.RunningMode.VIDEO,
        num_hands=1,
        min_hand_detection_confidence=0.5,
        min_hand_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    fallback_options = mp.tasks.vision.HandLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(args.model)),
        running_mode=mp.tasks.vision.RunningMode.IMAGE,
        num_hands=1,
        min_hand_detection_confidence=0.25,
        min_hand_presence_confidence=0.25,
    )

    records: list[QualityRecord] = []
    for index, row in enumerate(manifest, start=1):
        label = row["label"]
        print(f"[{index}/26] Extraction {label}", flush=True)
        # Chaque fichier possede sa propre chronologie a partir de zero.
        # Reinitialiser le landmarker evite aussi de partager son etat de suivi
        # entre deux lettres distinctes.
        with (
            mp.tasks.vision.HandLandmarker.create_from_options(options) as landmarker,
            mp.tasks.vision.HandLandmarker.create_from_options(fallback_options) as fallback_landmarker,
        ):
            records.append(
                extract_video(
                    video_path=args.video_dir / row["processed_file"],
                    label=label,
                    output_path=args.output_dir / f"{label}.npz",
                    qa_path=args.qa_dir / f"{label}.jpg",
                    landmarker=landmarker,
                    fallback_landmarker=fallback_landmarker,
                    session_id=row["session_id"],
                    repetition_bounds=repetition_bounds.get(
                        label, np.empty((0, 2), dtype=np.int32)
                    ),
                )
            )

    args.report.parent.mkdir(parents=True, exist_ok=True)
    with args.report.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(asdict(records[0]).keys()))
        writer.writeheader()
        writer.writerows(asdict(record) for record in records)

    summary = {
        "schema_version": "1.1",
        "session_id": records[0].session_id,
        "letters": len(records),
        "dynamic_letters": sorted(DYNAMIC_LETTERS),
        "total_frames": sum(record.total_frames for record in records),
        "detected_frames": sum(record.detected_frames for record in records),
        "fallback_frames": sum(record.fallback_frames for record in records),
        "dynamic_repetitions": {
            record.label: record.repetitions
            for record in records
            if record.label in DYNAMIC_LETTERS
        },
        "global_detection_rate": round(
            sum(record.detected_frames for record in records)
            / sum(record.total_frames for record in records),
            6,
        ),
        "review_labels": [
            record.label for record in records if not record.quality_status.startswith("pass")
        ],
        "model_sha256": __import__("hashlib").sha256(args.model.read_bytes()).hexdigest(),
        "temporal_policy": {
            "static": "stable frames plus complete raw sequence retained",
            "dynamic": "reviewed repetitions only; returns and transitions excluded",
        },
    }
    args.summary.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    build_contact_sheet(
        args.qa_dir,
        args.qa_dir.parent / f"{records[0].session_id}-contact.jpg",
    )
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
