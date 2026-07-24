from django.contrib.auth.models import User
from rest_framework import serializers
from .models import Attempt, Course, Lesson, LessonProgress, Profile


class UserSerializer(serializers.ModelSerializer):
    level = serializers.CharField(source="learning_profile.level", read_only=True)
    daily_goal_minutes = serializers.IntegerField(source="learning_profile.daily_goal_minutes", read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "level", "daily_goal_minutes"]


class LessonSerializer(serializers.ModelSerializer):
    course_slug = serializers.CharField(source="course.slug", read_only=True)

    class Meta:
        model = Lesson
        fields = ["id", "slug", "title", "subtitle", "order", "duration_minutes", "course_slug"]


class CourseSerializer(serializers.ModelSerializer):
    lessons = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = ["id", "slug", "title", "description", "level", "order", "lessons"]

    def get_lessons(self, obj):
        return LessonSerializer(obj.lessons.filter(published=True), many=True).data


class ProgressSerializer(serializers.ModelSerializer):
    lesson = LessonSerializer(read_only=True)

    class Meta:
        model = LessonProgress
        fields = ["id", "lesson", "status", "current_step", "score", "mastery", "attempts_count", "updated_at"]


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
            raise serializers.ValidationError("La confiance doit être comprise entre 0 et 1.")
        return value

