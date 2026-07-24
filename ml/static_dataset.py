"""Construction reproductible du dataset landmarks pour les lettres statiques."""

from __future__ import annotations

import string
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from ml.extract_landmarks import DYNAMIC_LETTERS


STATIC_LABELS = tuple(label for label in string.ascii_uppercase if label not in DYNAMIC_LETTERS)

FEATURE_SETS = ("base", "geo_v1", "geo_angles", "geo_ratios")
FINGERTIPS = (4, 8, 12, 16, 20)
PALM_LANDMARKS = (0, 5, 9, 13, 17)
FINGER_CHAINS = ((1, 2, 3, 4), (5, 6, 7, 8), (9, 10, 11, 12), (13, 14, 15, 16), (17, 18, 19, 20))


@dataclass(frozen=True)
class StaticDataset:
    shapes: np.ndarray
    features: np.ndarray
    labels: np.ndarray
    frame_indices: np.ndarray
    source_groups: np.ndarray
    candidate_counts: dict[str, int]


def _pairwise_cosine(first: np.ndarray, second: np.ndarray) -> np.ndarray:
    numerator = np.sum(first * second, axis=1)
    denominator = np.maximum(
        np.linalg.norm(first, axis=1) * np.linalg.norm(second, axis=1), 1e-6
    )
    return numerator / denominator


def geometric_distances(shapes: np.ndarray) -> np.ndarray:
    """19 distances : 10 bout-a-bout, 5 bout-paume, 4 pouce-index.

    Ces mesures separent les paires fines type F/T mais portent aussi la
    morphologie du signataire (proportions de doigts) : le test V12 montre
    qu'elles nuisent au transfert vers une autre personne.
    """
    if shapes.ndim != 3 or shapes.shape[1:] != (21, 3):
        raise ValueError(f"Forme de landmarks inattendue: {shapes.shape}")
    values = shapes.astype(np.float32)
    parts: list[np.ndarray] = []
    tips = values[:, FINGERTIPS, :]
    for first in range(len(FINGERTIPS)):
        for second in range(first + 1, len(FINGERTIPS)):
            parts.append(np.linalg.norm(tips[:, first] - tips[:, second], axis=1))
    palm_center = np.nanmean(values[:, PALM_LANDMARKS, :], axis=1)
    for tip in range(len(FINGERTIPS)):
        parts.append(np.linalg.norm(tips[:, tip] - palm_center, axis=1))
    for index_landmark in FINGER_CHAINS[1]:
        parts.append(np.linalg.norm(values[:, 4] - values[:, index_landmark], axis=1))
    return np.stack(parts, axis=1).astype(np.float32)


def geometric_cosines(shapes: np.ndarray) -> np.ndarray:
    """14 cosinus : 10 de courbure (2 par doigt) et 4 d'ecartement adjacent.

    Les angles sont invariants a l'echelle ET largement a la morphologie :
    ils decrivent la configuration de la main sans sa taille ni ses
    proportions. Hypothese V13 : ils transferent mieux entre personnes que
    les distances absolues.
    """
    if shapes.ndim != 3 or shapes.shape[1:] != (21, 3):
        raise ValueError(f"Forme de landmarks inattendue: {shapes.shape}")
    values = shapes.astype(np.float32)
    parts: list[np.ndarray] = []
    for chain in FINGER_CHAINS:
        base, middle, distal, tip = (values[:, landmark] for landmark in chain)
        parts.append(_pairwise_cosine(base - middle, distal - middle))
        parts.append(_pairwise_cosine(middle - distal, tip - distal))
    directions = [values[:, chain[-1]] - values[:, chain[0]] for chain in FINGER_CHAINS]
    for first, second in zip(directions[:-1], directions[1:], strict=True):
        parts.append(_pairwise_cosine(first, second))
    return np.stack(parts, axis=1).astype(np.float32)


def geometric_features(shapes: np.ndarray) -> np.ndarray:
    """33 mesures invariantes en rotation : 19 distances puis 14 cosinus."""
    combined = np.concatenate(
        [geometric_distances(shapes), geometric_cosines(shapes)], axis=1
    )
    return np.nan_to_num(combined, nan=0.0).astype(np.float32)


def geometric_ratio_features(shapes: np.ndarray) -> np.ndarray:
    """33 mesures ou les 19 distances sont normalisees par leur moyenne.

    Retire un degre de liberte d'echelle globale de la main pour attenuer la
    dependance morphologique, tout en conservant le motif de proportions et
    les 14 cosinus.
    """
    distances = geometric_distances(shapes)
    scale = np.maximum(np.nanmean(distances, axis=1, keepdims=True), 1e-6)
    combined = np.concatenate([distances / scale, geometric_cosines(shapes)], axis=1)
    return np.nan_to_num(combined, nan=0.0).astype(np.float32)


def canonicalize_right_hand(shapes: np.ndarray, handedness: np.ndarray) -> np.ndarray:
    """Reflete les mains etiquetees gauches vers l'orientation droite.

    Le meme miroir doit etre applique a l'inference : la representation
    canonique supprime le besoin d'apprendre chaque classe en deux chiralites.
    """
    if shapes.ndim != 3 or shapes.shape[1:] != (21, 3):
        raise ValueError(f"Forme de landmarks inattendue: {shapes.shape}")
    if len(shapes) != len(handedness):
        raise ValueError("shapes et handedness de tailles differentes")
    canonical = shapes.astype(np.float32).copy()
    left = np.asarray(handedness) == "Left"
    canonical[left, :, 0] *= -1.0
    return canonical


def encode_hand_shapes(shapes: np.ndarray, feature_set: str = "base") -> np.ndarray:
    """Aplatit 21x3, ajoute un masque de presence et les features optionnelles."""
    if feature_set not in FEATURE_SETS:
        raise ValueError(f"Jeu de features inconnu: {feature_set}")
    if shapes.ndim != 3 or shapes.shape[1:] != (21, 3):
        raise ValueError(f"Forme de landmarks inattendue: {shapes.shape}")
    present = np.isfinite(shapes).all(axis=2)
    coordinates = np.nan_to_num(shapes, nan=0.0).reshape(len(shapes), -1)
    base = np.concatenate([coordinates, present.astype(np.float32)], axis=1).astype(np.float32)
    if feature_set == "base":
        return base
    if feature_set == "geo_angles":
        extra = np.nan_to_num(geometric_cosines(shapes), nan=0.0).astype(np.float32)
    elif feature_set == "geo_ratios":
        extra = geometric_ratio_features(shapes)
    else:
        extra = geometric_features(shapes)
    return np.concatenate([base, extra], axis=1).astype(np.float32)


def select_diverse_indices(shapes: np.ndarray, count: int) -> np.ndarray:
    """Sous-echantillonne par farthest-point sampling, sans tirage aleatoire."""
    if count <= 0:
        raise ValueError("count doit etre positif")
    if len(shapes) <= count:
        return np.arange(len(shapes), dtype=np.int32)
    vectors = shapes.reshape(len(shapes), -1).astype(np.float64)
    scale = np.std(vectors, axis=0)
    scale[scale < 1e-6] = 1.0
    vectors = (vectors - np.mean(vectors, axis=0)) / scale
    center = np.median(vectors, axis=0)
    first = int(np.argmin(np.linalg.norm(vectors - center, axis=1)))
    selected = [first]
    min_distance = np.linalg.norm(vectors - vectors[first], axis=1)
    for _ in range(1, count):
        next_index = int(np.argmax(min_distance))
        selected.append(next_index)
        distance = np.linalg.norm(vectors - vectors[next_index], axis=1)
        min_distance = np.minimum(min_distance, distance)
        min_distance[selected] = -1.0
    return np.asarray(selected, dtype=np.int32)


def load_training_dataset(
    feature_dir: Path,
    samples_per_class: int | dict[str, int] = 24,
    source_group: str = "session_001",
) -> StaticDataset:
    shapes: list[np.ndarray] = []
    labels: list[str] = []
    frame_indices: list[int] = []
    candidate_counts: dict[str, int] = {}
    for label in STATIC_LABELS:
        with np.load(feature_dir / f"{label}.npz") as data:
            stable = data["stable_mask"] & data["valid"]
            stable &= np.isfinite(data["hand_shape"]).all(axis=(1, 2))
            candidates = np.flatnonzero(stable)
            candidate_shapes = data["hand_shape"][candidates]
        candidate_counts[label] = len(candidates)
        requested = (
            int(samples_per_class[label])
            if isinstance(samples_per_class, dict)
            else int(samples_per_class)
        )
        selected_local = select_diverse_indices(candidate_shapes, requested)
        selected_frames = candidates[selected_local]
        shapes.extend(candidate_shapes[selected_local])
        labels.extend([label] * len(selected_local))
        frame_indices.extend(int(value) for value in selected_frames)

    shape_array = np.asarray(shapes, dtype=np.float32)
    label_array = np.asarray(labels)
    return StaticDataset(
        shapes=shape_array,
        features=encode_hand_shapes(shape_array),
        labels=label_array,
        frame_indices=np.asarray(frame_indices, dtype=np.int32),
        source_groups=np.full(len(label_array), source_group),
        candidate_counts=candidate_counts,
    )


def load_external_dataset(
    feature_file: Path,
    source_group: str = "validation_external_video_001",
) -> StaticDataset:
    with np.load(feature_file) as data:
        labels = data["labels"].astype(str)
        allowed = np.isin(labels, STATIC_LABELS) & data["detected"]
        shapes = data["hand_shape"][allowed].astype(np.float32)
        selected_labels = labels[allowed]
    if tuple(selected_labels) != STATIC_LABELS:
        raise ValueError(f"Labels externes inattendus: {selected_labels.tolist()}")
    return StaticDataset(
        shapes=shapes,
        features=encode_hand_shapes(shapes),
        labels=selected_labels,
        frame_indices=np.full(len(shapes), -1, dtype=np.int32),
        source_groups=np.full(len(shapes), source_group),
        candidate_counts={label: 1 for label in selected_labels},
    )


def load_generated_dataset(
    feature_file: Path,
    source_group: str = "generated_gemini_rt_v1",
) -> StaticDataset:
    """Charge des poses synthetiques autorisees uniquement pour le train."""
    with np.load(feature_file) as data:
        labels = data["labels"].astype(str)
        allowed = np.isin(labels, STATIC_LABELS) & data["detected"]
        shapes = data["hand_shape"][allowed].astype(np.float32)
        selected_labels = labels[allowed]
    if not len(shapes):
        raise ValueError("Aucune pose synthetique detectee")
    counts = {label: int(np.sum(selected_labels == label)) for label in sorted(set(selected_labels))}
    return StaticDataset(
        shapes=shapes,
        features=encode_hand_shapes(shapes),
        labels=selected_labels,
        frame_indices=np.full(len(shapes), -1, dtype=np.int32),
        source_groups=np.full(len(shapes), source_group),
        candidate_counts=counts,
    )


def assert_disjoint_sources(train: StaticDataset, external: StaticDataset) -> None:
    overlap = set(train.source_groups).intersection(external.source_groups)
    if overlap:
        raise ValueError(f"Fuite de provenance entre train et evaluation: {sorted(overlap)}")


def augment_training_shapes(
    shapes: np.ndarray,
    labels: np.ndarray,
    augmentations_per_sample: int,
    seed: int,
    profile: str = "basic",
    feature_set: str = "base",
) -> tuple[np.ndarray, np.ndarray]:
    """Ajoute des perturbations geometriques uniquement au train.

    `robust_v3_right_hand` reprend `robust_v2` sans le miroir de main : il
    suppose des poses deja canonicalisees en orientation droite.
    """
    if profile not in {"basic", "robust_v2", "robust_v3_right_hand"}:
        raise ValueError(f"Profil d'augmentation inconnu: {profile}")
    rng = np.random.default_rng(seed)
    augmented_shapes = [shapes.astype(np.float32)]
    augmented_labels = [labels.copy()]
    for _ in range(augmentations_per_sample):
        batch = shapes.copy().astype(np.float32)
        for index in range(len(batch)):
            robust = profile in {"robust_v2", "robust_v3_right_hand"}
            angle = np.deg2rad(rng.uniform(-20.0, 20.0) if robust else rng.uniform(-12.0, 12.0))
            rotation = np.array(
                [[np.cos(angle), -np.sin(angle)], [np.sin(angle), np.cos(angle)]],
                dtype=np.float32,
            )
            batch[index, :, :2] = batch[index, :, :2] @ rotation.T
            scale_xy = (0.86, 1.14) if robust else (0.92, 1.08)
            scale_z = (0.82, 1.18) if robust else (0.90, 1.10)
            batch[index, :, 0] *= rng.uniform(*scale_xy)
            batch[index, :, 1] *= rng.uniform(*scale_xy)
            batch[index, :, 2] *= rng.uniform(*scale_z)
            if robust:
                # Simule des vues legerement hors axe sans alterer le label.
                shear = rng.uniform(-0.10, 0.10, size=(3, 3)).astype(np.float32)
                np.fill_diagonal(shear, 1.0)
                batch[index] = batch[index] @ shear.T
                # L'alphabet reste valide pour une main dominante opposee ;
                # le profil canonique droite supprime ce miroir.
                if profile == "robust_v2" and rng.random() < 0.35:
                    batch[index, :, 0] *= -1.0
                # Une perturbation coherente par doigt imite les petites
                # variations d'articulation mieux qu'un bruit point par point.
                for finger in range(5):
                    start = 1 + finger * 4
                    batch[index, start : start + 4] += rng.normal(
                        0.0, 0.010, size=(1, 3)
                    ).astype(np.float32)
            noise = 0.016 if robust else 0.012
            batch[index] += rng.normal(0.0, noise, size=(21, 3)).astype(np.float32)
            batch[index, 0] = 0.0
            dropout_count = int(
                rng.choice([0, 1, 2, 3], p=[0.56, 0.27, 0.13, 0.04])
                if robust
                else rng.choice([0, 1, 2], p=[0.72, 0.22, 0.06])
            )
            if dropout_count:
                dropped = rng.choice(np.arange(1, 21), size=dropout_count, replace=False)
                batch[index, dropped] = np.nan
        augmented_shapes.append(batch)
        augmented_labels.append(labels.copy())
    combined_shapes = np.concatenate(augmented_shapes)
    return (
        encode_hand_shapes(combined_shapes, feature_set=feature_set),
        np.concatenate(augmented_labels),
    )
