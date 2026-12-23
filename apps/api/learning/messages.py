"""Messages montres a l'eleve, en francais ou en anglais.

Le client envoie la langue de l'interface dans `Accept-Language` et
LocaleMiddleware l'active : Django et DRF traduisent leurs propres messages. Il
reste ceux du projet, trop peu nombreux pour des fichiers gettext a compiler.
"""

from django.utils.functional import lazy
from django.utils.translation import get_language

ENGLISH = {
    "Adresse e-mail requise.": "An email address is required.",
    "Cette adresse e-mail n’est pas valide.": "This email address is not valid.",
    "Mot de passe requis.": "A password is required.",
    "Un compte existe déjà avec cette adresse.": "An account already exists with this address.",
    "Adresse ou mot de passe incorrect.": "Incorrect address or password.",
    "Leçon introuvable.": "Lesson not found.",
    "Une lettre de A à Z est attendue.": "A letter from A to Z is expected.",
    "Trop de jours.": "Too many days.",
    "La confiance doit être comprise entre 0 et 1.": "Confidence must be between 0 and 1.",
}


def _translated(text):
    return ENGLISH[text] if (get_language() or "").startswith("en") else text


# Traduit au moment de l'affichage : les serializers declarent leurs messages au
# demarrage, avant de connaitre la langue de la requete.
message = lazy(_translated, str)
