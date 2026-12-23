from datetime import timedelta

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.db.models import Prefetch, Sum
from django.middleware.csrf import get_token
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .messages import message
from .models import Attempt, Course, Lesson, LessonProgress, LetterProgress, PracticeDay, Profile, ReviewItem
from .serializers import (
    AttemptCreateSerializer,
    CourseSerializer,
    LoginSerializer,
    PracticeSerializer,
    ProfileUpdateSerializer,
    ProgressSerializer,
    RegisterSerializer,
    UserSerializer,
)


class AuthThrottle(AnonRateThrottle):
    """Freine les essais de mots de passe en serie."""

    scope = "auth"


def first_message(errors):
    """Le client affiche une phrase : on lui donne la premiere, pas un arbre."""
    while isinstance(errors, (dict, list)):
        errors = next(iter(errors.values() if isinstance(errors, dict) else errors))
    return str(errors)


@api_view(["GET"])
@permission_classes([AllowAny])
def csrf(request):
    return Response({"csrfToken": get_token(request)})


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog(request):
    lessons = Lesson.objects.filter(published=True).select_related("course")
    courses = Course.objects.filter(published=True).prefetch_related(
        Prefetch("lessons", queryset=lessons, to_attr="published_lessons")
    )
    return Response({"courses": CourseSerializer(courses, many=True).data})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"detail": first_message(serializer.errors)}, status=status.HTTP_400_BAD_REQUEST)
    data = serializer.validated_data
    try:
        with transaction.atomic():
            user = User.objects.create_user(
                username=data["email"], email=data["email"], password=data["password"], first_name=data["first_name"]
            )
            Profile.objects.create(user=user)
    except IntegrityError:
        # Deux inscriptions simultanees avec la meme adresse.
        return Response({"detail": message("Un compte existe déjà avec cette adresse.")}, status=status.HTTP_400_BAD_REQUEST)
    login(request, user)
    return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def login_view(request):
    serializer = LoginSerializer(data=request.data)
    user = None
    if serializer.is_valid():
        data = serializer.validated_data
        user = authenticate(request, username=data["email"].strip().lower(), password=data["password"])
    if not user:
        return Response({"detail": message("Adresse ou mot de passe incorrect.")}, status=status.HTTP_400_BAD_REQUEST)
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
    """Une ligne par lecon publiee, sans toucher a celles qui existent deja."""
    lessons = Lesson.objects.filter(published=True, course__published=True).exclude(progress_entries__user=user)
    LessonProgress.objects.bulk_create(
        [LessonProgress(user=user, lesson=lesson) for lesson in lessons], ignore_conflicts=True
    )


def practice_streak(user):
    """Jours consecutifs, jusqu'a aujourd'hui ou hier, avec au moins une seance."""
    days = {
        timezone.localtime(moment).date()
        for moment in Attempt.objects.filter(user=user).values_list("created_at", flat=True)
    }
    days.update(PracticeDay.objects.filter(user=user).values_list("day", flat=True))
    cursor = timezone.localdate()
    if cursor not in days:
        cursor -= timedelta(days=1)
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def practice_state(user):
    letters = LetterProgress.objects.filter(user=user)
    return {
        "letters": {
            entry.letter: {"box": entry.box, "due": entry.due_on.isoformat(), "ok": entry.successes, "at": entry.practiced_at}
            for entry in letters
        },
        "days": {entry.day.isoformat(): entry.seconds for entry in PracticeDay.objects.filter(user=user)},
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def progress(request):
    user = request.user
    ensure_progress(user)
    entries = list(
        LessonProgress.objects.filter(user=user, lesson__published=True)
        .select_related("lesson", "lesson__course")
        .order_by("lesson__course__order", "lesson__order")
    )
    completed = sum(entry.status == LessonProgress.Status.COMPLETED for entry in entries)
    letters = LetterProgress.objects.filter(user=user)
    attempts = Attempt.objects.filter(user=user).aggregate(total=Sum("duration_seconds"))["total"] or 0
    practiced = PracticeDay.objects.filter(user=user).aggregate(total=Sum("seconds"))["total"] or 0
    return Response({
        "summary": {
            "completed_lessons": completed,
            "total_lessons": len(entries),
            "completion_percent": round(completed / len(entries) * 100) if entries else 0,
            "mastered_signs": letters.filter(box__gte=LetterProgress.KNOWN_BOX).count(),
            "practice_seconds": attempts + practiced,
            "due_reviews": ReviewItem.objects.filter(user=user, due_at__lte=timezone.now()).count(),
            "due_letters": letters.filter(box__gt=0, due_on__lte=timezone.localdate()).count(),
            "streak_days": practice_streak(user),
        },
        "lessons": ProgressSerializer(entries, many=True).data,
        **practice_state(user),
    })


@api_view(["PUT"])
@permission_classes([IsAuthenticated])
def practice(request):
    """Fusionne l'etat d'un appareil. Le passage le plus recent l'emporte."""
    serializer = PracticeSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = request.user
    with transaction.atomic():
        known = {entry.letter: entry for entry in LetterProgress.objects.select_for_update().filter(user=user)}
        for letter, value in serializer.validated_data["letters"].items():
            entry = known.get(letter)
            if entry and entry.practiced_at > value["at"]:
                continue
            LetterProgress.objects.update_or_create(
                user=user, letter=letter,
                defaults={"box": value["box"], "due_on": value["due"], "successes": value["ok"], "practiced_at": value["at"]},
            )
        saved = {entry.day: entry for entry in PracticeDay.objects.select_for_update().filter(user=user)}
        for day, seconds in serializer.validated_data["days"].items():
            if day not in saved or saved[day].seconds < seconds:
                PracticeDay.objects.update_or_create(user=user, day=day, defaults={"seconds": seconds})
    return Response(practice_state(user))


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_progress(request, lesson_id):
    ensure_progress(request.user)
    with transaction.atomic():
        entry = LessonProgress.objects.select_for_update().filter(user=request.user, lesson_id=lesson_id).first()
        if not entry:
            return Response({"detail": message("Leçon introuvable.")}, status=status.HTTP_404_NOT_FOUND)
        allowed = {key: value for key, value in request.data.items() if key in {"status", "current_step", "score", "mastery"}}
        serializer = ProgressSerializer(entry, data=allowed, partial=True)
        serializer.is_valid(raise_exception=True)
        entry = serializer.save()
        now = timezone.now()
        if entry.status != LessonProgress.Status.NOT_STARTED and not entry.started_at:
            entry.started_at = now
        if allowed.get("status") == LessonProgress.Status.COMPLETED:
            entry.completed_at = entry.completed_at or now
            review, created = ReviewItem.objects.get_or_create(user=request.user, lesson=entry.lesson, defaults={"due_at": now})
            # Une lecon refaite avant son echeance ne repousse pas la revision.
            if created or review.due_at <= now:
                review.schedule_next(now)
                review.save()
        entry.save()
    return Response(ProgressSerializer(entry).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_attempt(request):
    serializer = AttemptCreateSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
        attempt = serializer.save(user=request.user)
        LessonProgress.objects.get_or_create(user=request.user, lesson=attempt.lesson)
        entry = LessonProgress.objects.select_for_update().get(user=request.user, lesson=attempt.lesson)
        entry.attempts_count += 1
        if attempt.correct:
            entry.mastery = min(1, entry.mastery + 0.15)
            entry.score = min(100, entry.score + 10)
        else:
            entry.mastery = max(0, entry.mastery - 0.05)
        entry.save()
    return Response({"id": attempt.id, "progress": ProgressSerializer(entry).data}, status=status.HTTP_201_CREATED)
