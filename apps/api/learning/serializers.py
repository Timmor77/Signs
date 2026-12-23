from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as PasswordError
from rest_framework import serializers

from .messages import message
from .models import Attempt, Course, Lesson, LessonProgress, LetterProgress, Profile


class UserSerializer(serializers.ModelSerializer):
    level = serializers.CharField(source="learning_profile.level", read_only=True)
    daily_goal_minutes = serializers.IntegerField(source="learning_profile.daily_goal_minutes", read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "level", "daily_goal_minutes"]


class RegisterSerializer(serializers.Serializer):
    # 150 : le compte est identifie par l'adresse, et `username` s'arrete la.
    email = serializers.EmailField(max_length=150, error_messages={"required": message("Adresse e-mail requise."), "invalid": message("Cette adresse e-mail n’est pas valide.")})
    password = serializers.CharField(trim_whitespace=False, max_length=128, error_messages={"required": message("Mot de passe requis.")})
    first_name = serializers.CharField(required=False, allow_blank=True, default="", max_length=150)

    def validate_email(self, value):
        email = value.lower()
        if User.objects.filter(username=email).exists():
            raise serializers.ValidationError(message("Un compte existe déjà avec cette adresse."))
        return email

    def validate(self, attrs):
        user = User(username=attrs["email"], email=attrs["email"], first_name=attrs["first_name"])
        try:
            validate_password(attrs["password"], user=user)
        except PasswordError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        return attrs


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(max_length=254)
    password = serializers.CharField(trim_whitespace=False, max_length=128)


class LessonSerializer(serializers.ModelSerializer):
    course_slug = serializers.CharField(source="course.slug", read_only=True)

    class Meta:
        model = Lesson
        fields = ["id", "slug", "title", "subtitle", "order", "duration_minutes", "course_slug"]


class CourseSerializer(serializers.ModelSerializer):
    # `published_lessons` est precharge par la vue : une requete, pas une par cours.
    lessons = LessonSerializer(source="published_lessons", many=True, read_only=True)

    class Meta:
        model = Course
        fields = ["id", "slug", "title", "description", "level", "order", "lessons"]


class ProgressSerializer(serializers.ModelSerializer):
    lesson = LessonSerializer(read_only=True)
    score = serializers.IntegerField(min_value=0, max_value=100, required=False)
    mastery = serializers.FloatField(min_value=0, max_value=1, required=False)

    class Meta:
        model = LessonProgress
        fields = ["id", "lesson", "status", "current_step", "score", "mastery", "attempts_count", "updated_at"]
        read_only_fields = ["attempts_count"]

    def validate_status(self, value):
        # Rejouer une lecon terminee ne la fait pas redevenir « en cours ».
        if self.instance and self.instance.status == LessonProgress.Status.COMPLETED:
            return LessonProgress.Status.COMPLETED
        return value


class LetterSerializer(serializers.Serializer):
    box = serializers.IntegerField(min_value=0, max_value=LetterProgress.MAX_BOX)
    due = serializers.DateField()
    ok = serializers.IntegerField(min_value=0, max_value=1_000_000)
    at = serializers.IntegerField(min_value=0, max_value=2**53)


class PracticeSerializer(serializers.Serializer):
    """Etat envoye par le client : {letters: {A: {...}}, days: {"2026-12-23": 420}}."""

    letters = serializers.DictField(child=LetterSerializer(), required=False, default=dict)
    days = serializers.DictField(child=serializers.IntegerField(min_value=0, max_value=86_400), required=False, default=dict)

    def validate_letters(self, value):
        if any(len(letter) != 1 or not "A" <= letter <= "Z" for letter in value):
            raise serializers.ValidationError(message("Une lettre de A à Z est attendue."))
        return value

    def validate_days(self, value):
        if len(value) > 3660:
            raise serializers.ValidationError(message("Trop de jours."))
        field = serializers.DateField()
        return {field.to_internal_value(day): seconds for day, seconds in value.items()}


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["level", "daily_goal_minutes", "reduced_motion"]


class AttemptCreateSerializer(serializers.ModelSerializer):
    lesson_id = serializers.PrimaryKeyRelatedField(source="lesson", queryset=Lesson.objects.filter(published=True))

    class Meta:
        model = Attempt
        fields = ["lesson_id", "kind", "correct", "confidence", "duration_seconds"]

    def validate_confidence(self, value):
        if value is not None and not 0 <= value <= 1:
            raise serializers.ValidationError(message("La confiance doit être comprise entre 0 et 1."))
        return value
