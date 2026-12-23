import csv
import json
from pathlib import Path

import pytest

# Les manifestes par session decrivent des captures privees et ne sont pas
# versionnes (voir .gitignore). Sur un clone public, ces controles n'ont rien a
# lire : ils sont ignores, pas en echec.
SESSION_MANIFEST = Path("Data/manifests/session_002_outdoor.csv")
private_data = pytest.mark.skipif(not SESSION_MANIFEST.exists(), reason="manifestes prives absents de ce clone")


def test_dataset_registry_has_unique_ids_and_resolved_sources():
    registry = json.loads(Path("Data/manifests/dataset_registry.json").read_text(encoding="utf-8"))
    datasets = registry["datasets"]
    ids = [row["dataset_id"] for row in datasets]

    assert len(ids) == len(set(ids))
    assert "real_session_001" in ids
    assert "real_session_002_outdoor" in ids
    assert "generated_static_v2" in ids

    known = set(ids)
    for row in datasets:
        for source in row.get("source_dataset_ids", []):
            assert source in known


@private_data
def test_registered_manifests_exist():
    registry = json.loads(Path("Data/manifests/dataset_registry.json").read_text(encoding="utf-8"))
    for row in registry["datasets"]:
        assert Path(row["manifest"]).exists()


def test_outdoor_session_and_derivatives_are_assigned_to_training():
    registry = json.loads(Path("Data/manifests/dataset_registry.json").read_text(encoding="utf-8"))
    by_id = {row["dataset_id"]: row for row in registry["datasets"]}

    outdoor = by_id["real_session_002_outdoor"]
    derived = by_id["static_rgb_session_002_outdoor_v1"]
    assert outdoor["session_id"] == "session_002_outdoor"
    assert outdoor["split_status"] == "training_development"
    assert derived["source_dataset_ids"] == ["real_session_002_outdoor"]
    assert derived["split_status"] == "training_only"


@private_data
def test_outdoor_manifest_preserves_alphabet_order_and_provenance():
    path = Path("Data/manifests/session_002_outdoor.csv")
    with path.open(newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))

    assert "".join(row["label"] for row in rows) == "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    assert {row["dataset_id"] for row in rows} == {"real_session_002_outdoor"}
    assert {row["session_id"] for row in rows} == {"session_002_outdoor"}
    assert {row["label_assignment"] for row in rows} == {"sorted_alphabet_order"}
    assert all(len(row["source_sha256"]) == 64 for row in rows)
    assert all(len(row["processed_sha256"]) == 64 for row in rows)


@private_data
def test_outdoor_rgb_derivatives_are_train_only():
    path = Path("Data/manifests/static_rgb_session_002_outdoor_v1.csv")
    with path.open(newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))

    assert rows
    assert {row["dataset_id"] for row in rows} == {"static_rgb_session_002_outdoor_v1"}
    assert {row["session_id"] for row in rows} == {"session_002_outdoor"}
    assert {row["usage"] for row in rows} == {"train"}
    assert {row["training_allowed"] for row in rows} == {"True"}
    assert {row["evaluation_allowed"] for row in rows} == {"False"}
