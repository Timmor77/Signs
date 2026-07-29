"""Le catalogue de secours du client doit rester identique a celui du serveur.

La demo statique publiee sur GitHub Pages n'a pas de backend : le parcours y
est servi par apps/web/src/content/catalog.js. Cette liste duplique
necessairement celle de seed_content.py, qui reste la source de verite pour la
base de donnees. Ce test est ce qui rend la duplication acceptable — toute
derive entre les deux fait echouer la suite.

Les deux fichiers sont lus comme du texte : le test n'a besoin ni de Django ni
du groupe de dependances ml.
"""

import ast
import re
from pathlib import Path


SEED = Path("apps/api/learning/management/commands/seed_content.py")
FALLBACK = Path("apps/web/src/content/catalog.js")

FIELD = re.compile(
    r"\bid:\s*(?P<id>\d+).*?"
    r'\bslug:\s*"(?P<slug>[^"]*)".*?'
    r'\btitle:\s*"(?P<title>[^"]*)".*?'
    r'\bsubtitle:\s*"(?P<subtitle>[^"]*)".*?'
    r"\bduration_minutes:\s*(?P<duration>\d+).*?"
    r"\border:\s*(?P<order>\d+)"
)


def read_seed_lessons():
    """(slug, titre, sous-titre, duree) tels que declares cote Django."""
    tree = ast.parse(SEED.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(t, ast.Name) and t.id == "LESSONS" for t in node.targets
        ):
            return ast.literal_eval(node.value)
    raise AssertionError(f"LESSONS introuvable dans {SEED}")


def read_fallback_lessons():
    """Le meme parcours, tel qu'embarque dans le bundle web."""
    source = FALLBACK.read_text(encoding="utf-8")
    body = source[source.index("FALLBACK_LESSONS") :]
    return [m.groupdict() for m in FIELD.finditer(body)]


def test_fallback_catalog_matches_the_django_seed():
    seed = read_seed_lessons()
    fallback = read_fallback_lessons()

    assert len(fallback) == len(seed), (
        f"{len(fallback)} lecons cote client contre {len(seed)} cote serveur"
    )
    for position, ((slug, title, subtitle, duration), entry) in enumerate(
        zip(seed, fallback), start=1
    ):
        assert entry["slug"] == slug
        assert entry["title"] == title
        assert entry["subtitle"] == subtitle
        assert int(entry["duration"]) == duration
        # seed_content numerote avec enumerate(..., start=1) : l'ordre du
        # fichier fait foi des deux cotes.
        assert int(entry["order"]) == position


def test_fallback_ids_follow_the_seed_order():
    """Un `seed_content` sur base vierge attribue les ids dans l'ordre.

    C'est ce qui permet a une lecon terminee hors compte d'etre remontee au
    serveur telle quelle a la connexion : les identifiants locaux doivent
    designer les memes lecons cote base.
    """
    fallback = read_fallback_lessons()
    assert [int(entry["id"]) for entry in fallback] == list(
        range(1, len(fallback) + 1)
    )
