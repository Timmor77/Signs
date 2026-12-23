from django.urls import path
from . import views


urlpatterns = [
    path("auth/csrf/", views.csrf),
    path("auth/register/", views.register),
    path("auth/login/", views.login_view),
    path("auth/logout/", views.logout_view),
    path("auth/me/", views.me),
    path("courses/", views.catalog),
    path("progress/", views.progress),
    path("progress/<int:lesson_id>/", views.update_progress),
    path("practice/", views.practice),
    path("attempts/", views.create_attempt),
]

