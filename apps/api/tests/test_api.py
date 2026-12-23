import os
import re
import subprocess
import sys
from datetime import timedelta
from pathlib import Path

import pytest
from django.core.cache import cache
from django.core.management import call_command
from django.utils import timezone
from learning.messages import ENGLISH
from learning.models import Attempt, LessonProgress, LetterProgress, ReviewItem


@pytest.fixture(autouse=True)
def seeded_content(db):
    call_command("seed_content", verbosity=0)
    # Le compteur d'essais vit dans le cache : un test ne doit pas freiner l'autre.
    cache.clear()


@pytest.mark.django_db
def test_register_creates_session_profile_and_progress(client):
    response = client.post(
        "/api/auth/register/",
        {"email": "alex@example.com", "password": "UnMotDePasse!2026", "first_name": "Alex"},
        content_type="application/json",
    )
    assert response.status_code == 201
    assert response.json()["first_name"] == "Alex"

    progress = client.get("/api/progress/")
    assert progress.status_code == 200
    assert progress.json()["summary"]["total_lessons"] == 12
    assert len(progress.json()["lessons"]) == 12


@pytest.mark.django_db
def test_progress_and_attempt_are_persisted_for_current_user(client):
    client.post(
        "/api/auth/register/",
        {"email": "lea@example.com", "password": "UnMotDePasse!2026", "first_name": "Léa"},
        content_type="application/json",
    )
    lesson = client.get("/api/progress/").json()["lessons"][3]
    lesson_id = lesson["lesson"]["id"]

    updated = client.patch(
        f"/api/progress/{lesson_id}/",
        {"status": "in_progress", "current_step": 2},
        content_type="application/json",
    )
    assert updated.status_code == 200
    assert updated.json()["current_step"] == 2

    attempt = client.post(
        "/api/attempts/",
        {"lesson_id": lesson_id, "kind": "quiz", "correct": True, "confidence": 0.91, "duration_seconds": 18},
        content_type="application/json",
    )
    assert attempt.status_code == 201
    assert attempt.json()["progress"]["attempts_count"] == 1
    assert Attempt.objects.count() == 1
    assert LessonProgress.objects.get(lesson_id=lesson_id).mastery == pytest.approx(0.15)


@pytest.mark.django_db
def test_catalog_is_public_and_lists_seeded_lessons(client):
    response = client.get("/api/courses/")
    assert response.status_code == 200
    courses = response.json()["courses"]
    assert len(courses) == 1
    assert len(courses[0]["lessons"]) == 12
    assert courses[0]["lessons"][0]["title"] == "Bienvenue en LSF"


@pytest.mark.django_db
def test_streak_counts_a_same_day_attempt(client):
    client.post(
        "/api/auth/register/",
        {"email": "nora@example.com", "password": "UnMotDePasse!2026", "first_name": "Nora"},
        content_type="application/json",
    )
    lesson_id = client.get("/api/progress/").json()["lessons"][0]["lesson"]["id"]
    assert client.get("/api/progress/").json()["summary"]["streak_days"] == 0
    client.post(
        "/api/attempts/",
        {"lesson_id": lesson_id, "kind": "camera", "correct": True, "duration_seconds": 12},
        content_type="application/json",
    )
    assert client.get("/api/progress/").json()["summary"]["streak_days"] == 1


@pytest.mark.django_db
def test_anonymous_progress_is_rejected(client):
    assert client.get("/api/progress/").status_code == 403


@pytest.mark.django_db
def test_duplicate_registration_is_rejected(client):
    payload = {"email": "same@example.com", "password": "UnMotDePasse!2026", "first_name": "Sam"}
    assert client.post("/api/auth/register/", payload, content_type="application/json").status_code == 201
    assert client.post("/api/auth/register/", payload, content_type="application/json").status_code == 400



# --- Compte ---

def sign_up(client, email="mia@example.com", **extra):
    return client.post(
        "/api/auth/register/",
        {"email": email, "password": "UnMotDePasse!2026", "first_name": "Mia", **extra},
        content_type="application/json",
    )


@pytest.mark.parametrize("payload, expected", [
    ({"email": "pas-une-adresse"}, "Cette adresse e-mail n’est pas valide."),
    ({"password": ["liste"]}, None),
    ({"password": "court"}, None),
    ({"first_name": "x" * 151}, None),
    ({"email": 12}, "Cette adresse e-mail n’est pas valide."),
])
def test_invalid_registration_is_a_readable_400(client, payload, expected):
    response = sign_up(client, **payload)
    assert response.status_code == 400
    assert isinstance(response.json()["detail"], str)
    if expected:
        assert response.json()["detail"] == expected


def test_password_close_to_the_email_is_rejected(client):
    assert sign_up(client, email="marguerite@example.com", password="marguerite1").status_code == 400


def test_login_ignores_case_and_rejects_bad_passwords(client):
    sign_up(client)
    client.post("/api/auth/logout/")
    login = lambda **data: client.post("/api/auth/login/", data, content_type="application/json").status_code
    assert login(email="MIA@example.com", password="UnMotDePasse!2026") == 200
    assert login(email="mia@example.com", password="autre-chose") == 400
    assert login(email="mia@example.com") == 400


def test_login_attempts_are_throttled(client, monkeypatch):
    from learning.views import AuthThrottle

    monkeypatch.setattr(AuthThrottle, "THROTTLE_RATES", {"auth": "3/min"})
    codes = [
        client.post("/api/auth/login/", {"email": "a@b.fr", "password": "x"}, content_type="application/json").status_code
        for _ in range(4)
    ]
    assert codes == [400, 400, 400, 429]


# --- Lecons ---

def patch_lesson(client, lesson_id, **data):
    return client.patch(f"/api/progress/{lesson_id}/", data, content_type="application/json")


def test_replaying_a_finished_lesson_keeps_it_finished(client):
    sign_up(client)
    lesson_id = client.get("/api/progress/").json()["lessons"][0]["lesson"]["id"]
    patch_lesson(client, lesson_id, status="completed", score=80)
    assert patch_lesson(client, lesson_id, status="in_progress", current_step=2).json()["status"] == "completed"
    assert client.get("/api/progress/").json()["summary"]["completed_lessons"] == 1


@pytest.mark.parametrize("data", [{"score": 101}, {"score": -1}, {"mastery": 1.5}, {"status": "fini"}])
def test_out_of_range_progress_is_rejected(client, data):
    sign_up(client)
    lesson_id = client.get("/api/progress/").json()["lessons"][0]["lesson"]["id"]
    assert patch_lesson(client, lesson_id, **data).status_code == 400


def test_a_reviewed_lesson_comes_back_later_and_later(client):
    sign_up(client)
    lesson_id = client.get("/api/progress/").json()["lessons"][0]["lesson"]["id"]
    intervals = []
    for _ in range(3):
        patch_lesson(client, lesson_id, status="completed")
        review = ReviewItem.objects.get()
        intervals.append(review.interval_days)
        # Refaite en avance : l'echeance ne bouge pas.
        patch_lesson(client, lesson_id, status="completed")
        assert ReviewItem.objects.get().due_at == review.due_at
        ReviewItem.objects.update(due_at=timezone.now() - timedelta(minutes=1))
        assert client.get("/api/progress/").json()["summary"]["due_reviews"] == 1
    assert intervals == [1, 3, 7]


# --- Lettres et seances ---

def put_practice(client, **data):
    return client.put("/api/practice/", data, content_type="application/json")


def letter(box=1, due="2026-01-01", ok=1, at=1):
    return {"box": box, "due": due, "ok": ok, "at": at}


def test_practice_is_saved_and_the_latest_device_wins(client):
    sign_up(client)
    today = timezone.localdate().isoformat()
    put_practice(client, letters={"A": letter(box=4, at=50), "B": letter()}, days={today: 120})
    merged = put_practice(client, letters={"A": letter(box=1, at=10), "B": letter(box=2, at=20)}, days={today: 60}).json()
    assert merged["letters"]["A"]["box"] == 4
    assert merged["letters"]["B"]["box"] == 2
    assert merged["days"] == {today: 120}

    state = client.get("/api/progress/").json()
    assert state["letters"] == merged["letters"]
    assert state["summary"]["mastered_signs"] == 1
    assert state["summary"]["due_letters"] == 2
    assert state["summary"]["practice_seconds"] == 120
    assert state["summary"]["streak_days"] == 1


@pytest.mark.parametrize("data", [
    {"letters": {"AB": letter()}},
    {"letters": {"é": letter()}},
    {"letters": {"A": letter(box=6)}},
    {"letters": {"A": {"box": 1}}},
    {"days": {"hier": 10}},
    {"days": {"2026-01-01": -5}},
])
def test_malformed_practice_is_rejected(client, data):
    sign_up(client)
    assert put_practice(client, **data).status_code == 400
    assert not LetterProgress.objects.exists()


def test_practice_belongs_to_its_owner(client):
    sign_up(client)
    put_practice(client, letters={"A": letter()})
    client.post("/api/auth/logout/")
    assert put_practice(client, letters={"A": letter()}).status_code == 403
    sign_up(client, email="noe@example.com")
    assert client.get("/api/progress/").json()["letters"] == {}


# Phrases affichees telles quelles dans la fenetre de compte.
@pytest.mark.parametrize("path, data, french, english", [
    ("login", {"email": "x@example.com", "password": "faux"}, "Adresse ou mot de passe incorrect.", "Incorrect address or password."),
    ("register", {"email": "x"}, "Cette adresse e-mail n’est pas valide.", "This email address is not valid."),
    ("register", {}, "Adresse e-mail requise.", "An email address is required."),
    # Messages de Django et de DRF.
    ("register", {"password": "password12"}, "Ce mot de passe est trop courant.", "This password is too common."),
    ("register", {"password": ""}, "Ce champ ne peut être vide.", "This field may not be blank."),
])
def test_account_errors_follow_the_interface_language(client, path, data, french, english):
    if path == "register" and data:
        data = {"email": "lou@example.com", "password": "UnMotDePasse!2026", **data}
    for language, expected in [("fr", french), ("en", english), ("de", french), (None, french)]:
        headers = {"Accept-Language": language} if language else {}
        response = client.post(f"/api/auth/{path}/", data, content_type="application/json", headers=headers)
        assert response.status_code == 400
        assert response.json()["detail"] == expected


def test_every_project_message_has_an_english_version():
    used = {text for path in Path("apps/api/learning").glob("*.py") for text in re.findall(r'\bmessage\("([^"]+)"\)', path.read_text(encoding="utf-8"))}
    assert used == set(ENGLISH)


def test_catalog_does_not_query_once_per_lesson(client, django_assert_max_num_queries):
    with django_assert_max_num_queries(3):
        client.get("/api/courses/")


def test_production_refuses_the_public_secret_key():
    environment = {**os.environ, "DJANGO_DEBUG": "0"}
    environment.pop("DJANGO_SECRET_KEY", None)
    run = subprocess.run(
        [sys.executable, "-c", "import config.settings"], cwd="apps/api", env=environment, capture_output=True, text=True
    )
    assert run.returncode != 0
    assert "DJANGO_SECRET_KEY" in run.stderr
