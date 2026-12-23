from django.contrib import admin
from .models import Attempt, Course, Lesson, LessonProgress, LetterProgress, PracticeDay, Profile, ReviewItem


admin.site.register([Profile, Course, Lesson, LessonProgress, Attempt, ReviewItem, LetterProgress, PracticeDay])

