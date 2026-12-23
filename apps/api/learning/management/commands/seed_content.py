from django.core.management.base import BaseCommand
from learning.models import Course, Lesson


LESSONS = [
    ("bienvenue-lsf", "Bienvenue en LSF", "La langue et son histoire", 4),
    ("premiers-gestes", "Premiers gestes", "Se placer et bien cadrer sa main", 3),
    ("formes-base", "Formes de base", "Le poing, la main à plat, la main arrondie", 5),
    ("alphabet-lsf", "Alphabet LSF", "Vue d’ensemble des 26 lettres", 5),
    ("lettres-a-f", "Lettres A à F", "Dont deux lettres de profil", 8),
    ("lettres-g-l", "Lettres G à L", "Dont le H, propre à la LSF", 8),
    ("lettres-m-r", "Lettres M à R", "Changer l’orientation de la main", 8),
    ("lettres-s-z", "Lettres S à Z", "Les plus faciles à confondre", 10),
    ("nombres", "Compter jusqu’à neuf", "Le pouce d’abord", 5),
    ("se-presenter", "Se présenter", "Épeler son prénom", 6),
    ("vocabulaire", "Épeler des mots", "Enchaîner les lettres sans s’arrêter", 8),
    ("revision", "Révision guidée", "Les lettres qui se ressemblent", 8),
]


class Command(BaseCommand):
    help = "Crée le parcours débutant initial"

    def handle(self, *args, **options):
        course, _ = Course.objects.update_or_create(slug="fondations-lsf", defaults={"title": "Fondations de la LSF", "description": "Le parcours essentiel pour bien commencer.", "order": 1})
        for order, (slug, title, subtitle, duration) in enumerate(LESSONS, start=1):
            Lesson.objects.update_or_create(course=course, slug=slug, defaults={"title": title, "subtitle": subtitle, "duration_minutes": duration, "order": order})
        self.stdout.write(self.style.SUCCESS(f"{len(LESSONS)} leçons disponibles"))

