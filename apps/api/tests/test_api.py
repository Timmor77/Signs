import pytest
from django.core.management import call_command
from django.urls import reverse
from learning.models import Attempt, LessonProgress


@pytest.fixture(autouse=True)
def seeded_content(db):
    call_command("seed_content", verbosity=0)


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

