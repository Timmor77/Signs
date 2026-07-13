from django.core.management.base import BaseCommand
from learning.models import Course, Lesson


LESSONS = [
    ("bienvenue-lsf", "Bienvenue en LSF", "Comprendre la langue et sa culture", 8),
    ("premiers-gestes", "Premiers gestes", "Posture, regard et espace", 10),
    ("formes-base", "Formes de base", "Préparer sa main avec précision", 10),
    ("alphabet-lsf", "Alphabet LSF", "Les formes de main essentielles", 12),
    ("lettres-a-f", "Lettres A à F", "Observer puis reproduire", 12),
    ("lettres-g-l", "Lettres G à L", "Gagner en fluidité", 12),
    ("lettres-m-r", "Lettres M à R", "Affiner les positions", 12),
    ("lettres-s-z", "Lettres S à Z", "Maîtriser l’alphabet", 14),
    ("nombres", "Nombres essentiels", "Compter et quantifier", 12),
    ("se-presenter", "Se présenter", "Nom, âge et informations simples", 15),
    ("vocabulaire", "Vocabulaire quotidien", "Les signes les plus utiles", 18),
    ("revision", "Révision guidée", "Consolider les acquis", 10),
]


class Command(BaseCommand):
    help = "Crée le parcours débutant initial"

    def handle(self, *args, **options):
        course, _ = Course.objects.update_or_create(slug="fondations-lsf", defaults={"title": "Fondations de la LSF", "description": "Le parcours essentiel pour bien commencer.", "order": 1})
        for order, (slug, title, subtitle, duration) in enumerate(LESSONS, start=1):
            Lesson.objects.update_or_create(course=course, slug=slug, defaults={"title": title, "subtitle": subtitle, "duration_minutes": duration, "order": order})
        self.stdout.write(self.style.SUCCESS(f"{len(LESSONS)} leçons disponibles"))

