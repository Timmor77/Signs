# Signes

Plateforme open source d'apprentissage de la langue des signes française (LSF)
avec cours, progression et future reconnaissance en temps réel dans le
navigateur.

Le projet n'a pas vocation à devenir un produit commercial ni à prétendre
« traduire la LSF » à partir de quelques gestes. Son objectif est de proposer
un outil pédagogique agréable, rapide et techniquement transparent, puis de
publier un dataset et des benchmarks reproductibles.

## État actuel

- interface React/Vite premium, claire et responsive ;
- tableau de bord, parcours, dictionnaire, pratique caméra et profil ;
- API Django REST avec comptes, sessions, progression, tentatives et révisions ;
- PostgreSQL prévu pour le déploiement, SQLite disponible en développement ;
- douze leçons initiales ;
- reconnaissance ML encore à construire pendant la phase 3.

La caméra affiche aujourd'hui le flux de pratique. Elle ne doit pas être
considérée comme un système de reconnaissance tant qu'un modèle évalué et
exporté n'a pas été intégré.

## Vision ML

La V1 se concentre sur l'alphabet LSF :

1. extraction des mains et de leurs landmarks ;
2. classifieur spatial très léger pour les lettres statiques ;
3. petit modèle temporel pour les lettres et transitions en mouvement ;
4. branche RGB MobileNetV3 optionnelle pour les cas ambigus ;
5. calibration, rejet `unknown` et stabilisation sur plusieurs frames ;
6. export ONNX quantifié pour une exécution locale WebAssembly/WebGPU.

La cible est une expérience à 30 FPS sur un appareil courant, sans envoyer les
images de la caméra au serveur.

## Dataset mono-signant initial

La collecte V1 sera réalisée par une seule personne. C'est suffisant pour
construire le pipeline complet et un modèle personnalisé, mais insuffisant pour
revendiquer un modèle robuste pour toute la population.

Protocole prévu :

- 20 sessions sur au moins 10 jours ;
- 15 séquences par lettre et par session ;
- environ 7 800 clips pour les 26 lettres ;
- conditions, angles, distances, fonds et appareils variés ;
- exemples négatifs, transitions, absence de main et erreurs volontaires ;
- séparation train/validation/test par sessions entières ;
- test final enregistré un autre jour et gardé fermé jusqu'à la fin.

Les données publiques LSF pourront servir au préentraînement ou aux futures
étapes de vocabulaire, mais ne remplaceront pas des labels d'alphabet vérifiés.
Les datasets ASL ne seront pas utilisés comme vérité terrain LSF.

Les vidéos brutes ne seront pas suivies par Git. Les scripts, manifests,
landmarks publiables, statistiques, modèles et fiches de provenance pourront
l'être. Voir [ROAD.md](ROAD.md) pour le protocole, les difficultés et les
critères de passage entre phases.

## Installation

Prérequis : Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js et npm.

```powershell
uv sync
cd apps/web
npm install
```

## Lancement local

Backend, depuis la racine :

```powershell
uv run python apps/api/manage.py migrate
uv run python apps/api/manage.py seed_content
uv run python apps/api/manage.py runserver 127.0.0.1:8000
```

Frontend, dans un second terminal :

```powershell
cd apps/web
npm run dev -- --port 4173
```

### PostgreSQL

```powershell
docker compose up -d postgres
```

Utiliser ensuite les variables documentées dans `apps/api/.env.example`. Sans
`POSTGRES_HOST`, Django utilise SQLite pour simplifier le développement local.

## Vérifications

```powershell
uv run pytest -q
cd apps/web
npm run build
```
