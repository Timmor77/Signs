from datetime import timedelta

from django.conf import settings
from django.db import models


class Profile(models.Model):
    class Level(models.TextChoices):
        BEGINNER = "beginner", "Débutant"
        INTERMEDIATE = "intermediate", "Intermédiaire"
        ADVANCED = "advanced", "Avancé"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="learning_profile")
    level = models.CharField(max_length=20, choices=Level.choices, default=Level.BEGINNER)
    daily_goal_minutes = models.PositiveSmallIntegerField(default=10)
    reduced_motion = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class Course(models.Model):
    slug = models.SlugField(unique=True)
    title = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    level = models.CharField(max_length=20, choices=Profile.Level.choices, default=Profile.Level.BEGINNER)
    order = models.PositiveSmallIntegerField(default=0)
    published = models.BooleanField(default=True)

    class Meta:
        ordering = ["order", "id"]


class Lesson(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="lessons")
    slug = models.SlugField()
    title = models.CharField(max_length=140)
    subtitle = models.CharField(max_length=180, blank=True)
    order = models.PositiveSmallIntegerField(default=0)
    duration_minutes = models.PositiveSmallIntegerField(default=10)
    published = models.BooleanField(default=True)

    class Meta:
        ordering = ["order", "id"]
        constraints = [models.UniqueConstraint(fields=["course", "slug"], name="unique_course_lesson_slug")]


class LessonProgress(models.Model):
    class Status(models.TextChoices):
        NOT_STARTED = "not_started", "Non commencée"
        IN_PROGRESS = "in_progress", "En cours"
        COMPLETED = "completed", "Terminée"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="lesson_progress")
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="progress_entries")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NOT_STARTED)
    current_step = models.PositiveSmallIntegerField(default=0)
    score = models.PositiveSmallIntegerField(default=0)
    mastery = models.FloatField(default=0)
    attempts_count = models.PositiveIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "lesson"], name="unique_user_lesson_progress")]


class Attempt(models.Model):
    class Kind(models.TextChoices):
        LESSON = "lesson", "Leçon"
        QUIZ = "quiz", "Quiz"
        CAMERA = "camera", "Caméra"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="attempts")
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="attempts")
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.LESSON)
    correct = models.BooleanField()
    confidence = models.FloatField(null=True, blank=True)
    duration_seconds = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)


class LetterProgress(models.Model):
    """Boite de Leitner d'une lettre. Les regles sont cote client (progress.js) ;
    le serveur conserve l'etat pour le retrouver sur un autre appareil."""

    MAX_BOX = 5
    KNOWN_BOX = 3

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="letter_progress")
    letter = models.CharField(max_length=1)
    box = models.PositiveSmallIntegerField(default=0)
    due_on = models.DateField()
    successes = models.PositiveIntegerField(default=0)
    # Horloge de l'appareil, en millisecondes : departage deux appareils.
    practiced_at = models.BigIntegerField(default=0)

    class Meta:
        ordering = ["letter"]
        constraints = [models.UniqueConstraint(fields=["user", "letter"], name="unique_user_letter")]


class PracticeDay(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="practice_days")
    day = models.DateField()
    seconds = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["day"]
        constraints = [models.UniqueConstraint(fields=["user", "day"], name="unique_user_practice_day")]


class ReviewItem(models.Model):
    INTERVALS = (1, 3, 7, 14, 30)

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="review_items")
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="review_items")
    due_at = models.DateTimeField()
    interval_days = models.PositiveSmallIntegerField(default=1)
    ease = models.FloatField(default=2.5)
    repetitions = models.PositiveSmallIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "lesson"], name="unique_user_lesson_review")]

    def schedule_next(self, now):
        """Chaque passage reussi eloigne le suivant, comme pour les lettres."""
        self.interval_days = self.INTERVALS[min(self.repetitions, len(self.INTERVALS) - 1)]
        self.repetitions += 1
        self.due_at = now + timedelta(days=self.interval_days)

