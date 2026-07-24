from datetime import timedelta

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.middleware.csrf import get_token
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .models import Attempt, Course, LessonProgress, Profile, ReviewItem
from .serializers import (
    AttemptCreateSerializer,
    CourseSerializer,
    ProfileUpdateSerializer,
    ProgressSerializer,
    UserSerializer,
)


@api_view(["GET"])
@permission_classes([AllowAny])
def csrf(request):
    return Response({"csrfToken": get_token(request)})


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog(request):
    courses = Course.objects.filter(published=True).prefetch_related("lessons")
    return Response({"courses": CourseSerializer(courses, many=True).data})


@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    email = request.data.get("email", "").strip().lower()
    password = request.data.get("password", "")
    first_name = request.data.get("first_name", "").strip()
    if not email or not password:
        return Response({"detail": "Adresse email et mot de passe requis."}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(username=email).exists():
        return Response({"detail": "Un compte existe déjà avec cette adresse."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        validate_password(password)
    except ValidationError as exc:
        return Response({"detail": list(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)
    with transaction.atomic():
        user = User.objects.create_user(username=email, email=email, password=password, first_name=first_name)
        Profile.objects.create(user=user)
    login(request, user)
    return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    email = request.data.get("email", "").strip().lower()
    user = authenticate(request, username=email, password=request.data.get("password", ""))
    if not user:
        return Response({"detail": "Identifiants incorrects."}, status=status.HTTP_400_BAD_REQUEST)
    Profile.objects.get_or_create(user=user)
    login(request, user)
    return Response(UserSerializer(user).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def me(request):
    profile, _ = Profile.objects.get_or_create(user=request.user)
    if request.method == "PATCH":
        serializer = ProfileUpdateSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
    return Response(UserSerializer(request.user).data)


def ensure_progress(user):
    for course in Course.objects.filter(published=True).prefetch_related("lessons"):
        for lesson in course.lessons.filter(published=True):
            LessonProgress.objects.get_or_create(user=user, lesson=lesson)


def practice_streak(user):
    """Nombre de jours consécutifs (jusqu'à aujourd'hui) avec au moins une tentative."""
    days = {
        timezone.localtime(moment).date()
        for moment in Attempt.objects.filter(user=user).values_list("created_at", flat=True)
    }
    if not days:
        return 0
    cursor = timezone.localdate()
    if cursor not in days:
        cursor -= timedelta(days=1)
        if cursor not in days:
            return 0
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def progress(request):
    ensure_progress(request.user)
    entries = LessonProgress.objects.filter(user=request.user).select_related("lesson", "lesson__course")
    completed = entries.filter(status=LessonProgress.Status.COMPLETED).count()
    total = entries.count()
    attempts = Attempt.objects.filter(user=request.user)
    due_reviews = ReviewItem.objects.filter(user=request.user, due_at__lte=timezone.now()).count()
    return Response({
        "summary": {
            "completed_lessons": completed,
            "total_lessons": total,
            "completion_percent": round(completed / total * 100) if total else 0,
            "mastered_signs": entries.filter(mastery__gte=0.8).count(),
            "practice_seconds": sum(attempts.values_list("duration_seconds", flat=True)),
            "due_reviews": due_reviews,
            "streak_days": practice_streak(request.user),
        },
        "lessons": ProgressSerializer(entries, many=True).data,
    })


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_progress(request, lesson_id):
    ensure_progress(request.user)
    entry = LessonProgress.objects.filter(user=request.user, lesson_id=lesson_id).first()
    if not entry:
        return Response({"detail": "Leçon introuvable."}, status=status.HTTP_404_NOT_FOUND)
    allowed = {key: value for key, value in request.data.items() if key in {"status", "current_step", "score", "mastery"}}
    serializer = ProgressSerializer(entry, data=allowed, partial=True)
    serializer.is_valid(raise_exception=True)
    entry = serializer.save()
    if entry.status == LessonProgress.Status.IN_PROGRESS and not entry.started_at:
        entry.started_at = timezone.now()
    if entry.status == LessonProgress.Status.COMPLETED and not entry.completed_at:
        entry.completed_at = timezone.now()
        ReviewItem.objects.update_or_create(user=request.user, lesson=entry.lesson, defaults={"due_at": timezone.now() + timedelta(days=1)})
    entry.save()
    return Response(ProgressSerializer(entry).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_attempt(request):
    serializer = AttemptCreateSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    attempt = serializer.save(user=request.user)
    progress_entry, _ = LessonProgress.objects.get_or_create(user=request.user, lesson=attempt.lesson)
    progress_entry.attempts_count += 1
    if attempt.correct:
        progress_entry.mastery = min(1, progress_entry.mastery + 0.15)
        progress_entry.score = min(100, progress_entry.score + 10)
    else:
        progress_entry.mastery = max(0, progress_entry.mastery - 0.05)
    progress_entry.save()
    return Response({"id": attempt.id, "progress": ProgressSerializer(progress_entry).data}, status=status.HTTP_201_CREATED)

