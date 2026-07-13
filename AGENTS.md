# Signes — instructions du projet

Ce dépôt porte une plateforme open source d'apprentissage de la langue des
signes française (LSF). Le produit vise d'abord l'apprentissage, la pratique et
un retour pédagogique en temps réel. Il ne doit pas être présenté comme un
traducteur universel de la LSF.

## Direction durable

- Rester centré sur la LSF, même si les ressources ASL sont plus nombreuses.
- Construire la reconnaissance par étapes : alphabet, vocabulaire isolé, puis
  courtes séquences. Ne pas promettre la traduction continue avant d'avoir des
  données et une évaluation adaptées.
- Optimiser l'inférence pour le navigateur : landmarks en chemin principal,
  petit modèle temporel pour les mouvements, branche RGB légère uniquement en
  cas d'ambiguïté, export ONNX quantifié et WebAssembly/WebGPU.
- Garder les images caméra locales par défaut. Toute collecte doit être
  volontaire, documentée et révocable.
- Publier des résultats reproductibles, y compris les échecs, les matrices de
  confusion, la latence et les limites du dataset.

## Limite actuelle du dataset

La première collecte sera réalisée par une seule personne. Elle permet de
valider le pipeline, l'interface, les augmentations et un modèle personnalisé,
mais elle ne prouve pas une généralisation à d'autres signants.

En conséquence :

- parler de `prototype mono-signant` ou de `modèle personnalisé` ;
- séparer entraînement, validation et test par session et par jour, jamais par
  frames tirées aléatoirement d'une même vidéo ;
- conserver un test final enregistré après l'entraînement et jamais consulté
  pendant les réglages ;
- ne jamais prétendre que l'augmentation synthétique remplace la diversité de
  vraies personnes ;
- ajouter une évaluation multi-signants avant toute affirmation de robustesse
  générale.

## Protocole de collecte V1

- Filmer de courtes séquences plutôt que des JPEG isolés, y compris pour les
  lettres statiques.
- Réaliser 20 sessions réparties sur au moins 10 jours.
- Enregistrer 15 prises par lettre et par session, soit environ 7 800 clips pour
  26 lettres.
- Ajouter des exemples `unknown`, `no_hand`, transitions entre lettres et
  gestes volontairement imparfaits.
- Faire varier à chaque session la lumière, la distance, l'angle, le fond, les
  vêtements et au moins deux caméras si possible.
- Inclure explicitement les mouvements complets des lettres dynamiques.
- Stocker les métadonnées minimales : `subject_id`, `session_id`, date,
  appareil, main dominante, lettre, qualité et consentement/licence.
- Ne pas versionner les vidéos brutes dans Git. Versionner les manifests, les
  scripts, les landmarks dérivés autorisés et les statistiques.

Le schéma, les objectifs et les critères d'arrêt détaillés sont dans
`ROAD.md`.

## Qualité et évaluation ML

- Toujours fournir une baseline landmarks et une baseline RGB avant la fusion.
- Mesurer macro-F1, rappel par classe, matrice de confusion, calibration,
  taux de faux positifs sur `unknown`, taille du modèle et latences p50/p95.
- Pour le prototype mono-signant, publier les scores par session tenue à
  l'écart et les nommer comme tels.
- Quand d'autres signants deviennent disponibles, créer un test strictement
  `signer-independent` sans réutiliser leurs prises à l'entraînement.
- Fixer les graines, versionner les configurations et produire un manifeste de
  provenance pour chaque modèle.

## Architecture du dépôt

- `apps/web` : interface React/Vite et inférence navigateur.
- `apps/api` : API Django, comptes, progression, contenu et métadonnées.
- `data/` : futur schéma/manifests locaux ; les médias bruts doivent rester
  ignorés par Git.
- `ml/` : futur pipeline d'extraction, entraînement, évaluation et export.
- `Old versions/` : archives locales historiques, entièrement ignorées par Git
  et absentes de l'historique publié.

## Vérifications attendues

Après une modification applicative, exécuter au minimum :

```powershell
uv run pytest -q
cd apps/web
npm run build
```

Pour le ML, ajouter des tests sur le schéma de données, l'absence de fuite entre
sessions, les dimensions des tenseurs et la parité entre PyTorch/TensorFlow et
ONNX avant d'intégrer un modèle au site.
