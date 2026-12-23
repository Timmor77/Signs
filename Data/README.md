# Dataset local

Ce dossier sépare les médias privés des métadonnées reproductibles.

Une sauvegarde complète existe dans un dépôt Hugging Face **privé** de l'auteur, avec
la même arborescence. Les positions GPS des vidéos iPhone y sont effacées, et les
vidéos du signataire B n'y figurent pas : son accord prévoit qu'elles restent locales.

```text
Data/
  raw/          vidéos iPhone originales, privées et ignorées par Git
  processed/    vidéos normalisées, générées et ignorées par Git
  manifests/    correspondance labels/fichiers et contrôles techniques
```

## Session 001

Les 26 vidéos ajoutées le 13 juillet 2026 sont ordonnées par leur numéro iPhone :

- `IMG_7009.MOV` correspond à `A` ;
- chaque fichier suivant correspond à la lettre suivante ;
- `IMG_7034.MOV` correspond à `Z`.

Les originaux sont renommés sous la forme `A__IMG_7009.MOV` dans
`raw/session_001`. Les versions de travail sont produites dans
`processed/session_001/A.mp4` à `Z.mp4`.

## Format normalisé

- MP4 H.264 8 bits ;
- SDR BT.709 ;
- orientation portrait physiquement appliquée ;
- 720 × 1280 ;
- 30 images/s constant ;
- pixel format `yuv420p` ;
- sans audio ni métadonnées iPhone ;
- index MP4 placé au début pour un chargement rapide.

Les métadonnées sont volontairement supprimées des fichiers traités : les MOV
iPhone contiennent notamment le modèle de téléphone et peuvent contenir une
position GPS précise.

## Reproduire la préparation

```powershell
powershell -ExecutionPolicy Bypass -File scripts/prepare_videos.ps1
```

Le script vérifie les 26 labels, transforme les vidéos puis génère
`manifests/session_001.csv` avec les durées, codecs et empreintes SHA-256.

## Extraction des landmarks

```powershell
powershell -ExecutionPolicy Bypass -File scripts/download_mediapipe_model.ps1
uv sync --group ml --cache-dir .uv-cache
uv run --group ml python -m ml.extract_landmarks
```

Hors Windows, `node apps/web/scripts/prepare-assets.mjs` télécharge le même
modèle et vérifie la même empreinte SHA-256.

Les tenseurs `.npz` privés sont écrits dans `features/session_001`. Les rapports
de qualité sont conservés dans `manifests`. Chaque frame contient les 21 points
image, les 21 points 3D, une représentation centrée sur le poignet, la
trajectoire du poignet et une mesure de mouvement.

Les lettres `J`, `P` et `Z` sont marquées `reviewed_repetitions`. Le fichier
`manifests/session_001_repetitions.csv` contient les bornes inclusives de chaque
prise confirmée : 3 pour `J`, 2 pour `P` et 2 pour `Z`. Les retours à la pose de
départ, repositionnements et sorties de cadre sont exclus du `training_mask`.

Chaque archive dynamique contient notamment :

- `repetition_bounds` et `repetition_id` pour séparer les prises ;
- `training_mask` pour interdire l'apprentissage des transitions ;
- `repetition_wrist_trajectory`, remise à zéro au début de chaque prise ;
- la séquence brute complète, conservée pour l'audit.

Les autres lettres disposent d'un masque de frames stables, mais leur séquence
brute complète reste également conservée.

Le contrôle visuel coloré peut être régénéré avec :

```powershell
uv run --group ml python -m ml.plot_dynamic_trajectories
```

Il est écrit dans `qa/dynamic-trajectories.png`. La trajectoire complète reste
en gris et les répétitions utilisées pour l'entraînement sont surlignées avec
une couleur différente par prise.

## Captures externes `Data_val`

Les 26 captures provenant d'une autre vidéo sont préparées avec :

```powershell
uv run --group ml python -m ml.prepare_validation_images
```

Les fichiers sources locaux suivent la convention `Data_val/A.png` à
`Data_val/Z.png`. Le script refuse une lettre manquante ou un PNG inattendu.

Le pipeline produit localement :

- `validation/validation_external_video_001/images` : images 768 × 768 ;
- `validation/validation_external_video_001/hand_crops` : crops 256 × 256 ;
- `features/validation_external_video_001.npz` : landmarks et métadonnées ML ;
- `qa/validation_external_video_001-contact.jpg` : contrôle des landmarks ;
- `qa/validation_external_video_001-crops.jpg` : contrôle des crops.

Le manifeste et le résumé versionnables sont dans `manifests`. Ce jeu reste un
sanity-check local : une seule signante, une seule vidéo et une seule image par
lettre. `J`, `P` et `Z` sont exclus de l'évaluation temporelle. Tant que la
licence de la vidéo n'est pas connue, aucune image n'est publiable ni autorisée
pour l'entraînement.

## Baseline statique landmarks V1

Le jeu d'entraînement statique est construit depuis `session_001` avec 24
frames stables et diverses par classe. La sélection gloutonne maximise la
distance entre poses au lieu de prendre des frames voisines. Les augmentations
(rotation, échelle, bruit et masquage de landmarks) sont appliquées uniquement
après cette sélection et ne touchent jamais le jeu externe.

```powershell
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_baselines
```

Le script vérifie que les groupes sources sont disjoints, entraîne les trois
baselines, exporte le MLP en ONNX, mesure la parité et écrit les résultats dans
`reports/static_baseline_v1`. Les artefacts exécutables sont générés sous
`models/trained` et restent ignorés par Git ; les métriques, prédictions,
configurations et graphiques sont versionnables.

Le sanity-check externe est strictement réservé à l'évaluation. Il ne sert ni
à choisir les hyperparamètres ni à entraîner le modèle. Avec une seule capture
par classe, une erreur déplace le score de 4,35 points : les résultats doivent
rester descriptifs.

### V2 et crops RGB

La V2 landmarks retient 64 frames diverses par classe et produit 20 variantes
géométriques par frame : rotations, échelles, cisaillement 3D, symétrie de main,
petites variations cohérentes par doigt, bruit et landmarks masqués. Elle se
reproduit avec :

```powershell
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_baselines `
  --config ml/configs/static_baseline_v2.json `
  --output-dir reports/static_baseline_v2 `
  --model-dir models/trained/static_baseline_v2
```

Pour la future branche RGB, 32 frames stables par classe sont découpées autour
de la main en 224 × 224. Six profils sont produits : original, faible lumière,
chaud, froid et deux variations locales de luminance/chrominance de la peau.

```powershell
uv run --group ml --cache-dir .uv-cache python -m ml.prepare_rgb_augmentations
uv run --group ml --cache-dir .uv-cache python -m ml.plot_rgb_augmentations
```

Cela crée 4 416 images locales sous `Data/augmented/static_rgb_v1` et un
manifeste versionnable `Data/manifests/static_rgb_v1.csv`. Toutes les variantes
d'une frame conservent le même `subject_id`, `session_id` et `frame_index` afin
qu'elles restent dans le même split. La couleur de peau synthétique sert à
tester une sensibilité photométrique ; elle ne remplace jamais la diversité de
vraies personnes.

## Session réelle extérieure `session_002_outdoor`

Les 26 vidéos de `Data_V2` sont associées à `A-Z` par ordre de nom, puis
normalisées sous `Data/processed/session_002_outdoor`. La provenance complète
est dans `Data/manifests/session_002_outdoor.csv` : dataset, session, sujet,
environnement, date, appareil, règle d'attribution des labels, noms sources et
hashes avant/après normalisation.

```powershell
./scripts/prepare_videos.ps1 `
  -InputDir Data_V2 `
  -OutputDir Data/processed/session_002_outdoor `
  -ManifestPath Data/manifests/session_002_outdoor.csv `
  -SessionId session_002_outdoor `
  -DatasetId real_session_002_outdoor `
  -CollectionEnvironment outdoor `
  -AssumeSortedAlphabet
```

La session contient 10 028 frames et atteint 99,49 % de détection MediaPipe.
`J`, `P` et `Z` contiennent chacune trois répétitions revues ; leurs retours
sont exclus via `session_002_outdoor_repetitions.csv`. `D`, `P` et `Z` gardent
un statut QA `review` à cause de trous de détection, sans suppression des
séquences originales.

Les 4 416 crops RGB dérivés portent tous leur `source_dataset_id` et leur
`session_id`. Après l'évaluation extérieure initiale, le propriétaire a décidé
d'intégrer cette session au train V6 : ils sont désormais `usage=train` et
`training_allowed=true`. Ils restent `evaluation_allowed=false`, car une image
augmentée ne constitue jamais une observation d'évaluation indépendante.

Pour la branche landmarks V6, la sélection retenue prend 35 % des frames
stables de chaque vidéo, avec un minimum de 64 et un plafond de 160. Ce calcul
est effectué indépendamment dans chaque session ; huit augmentations sont
ensuite produites à la volée par frame retenue.

Le registre central `Data/manifests/dataset_registry.json` décrit les datasets
réels, externes, synthétiques et dérivés, ainsi que leurs relations de source et
leur statut de split.

### Modèle mixte local V3

À la demande explicite du propriétaire du projet, les 23 captures externes
statiques peuvent aussi alimenter un modèle local non publiable :

```powershell
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_personal_mixed
```

Les 23 images deviennent alors des données d'entraînement et ne doivent plus
servir à calculer une accuracy. Elles produisent 5 911 exemples après
suréchantillonnage, combinés aux 30 912 exemples de `session_001`. La politique
d'override est explicite dans `ml/configs/static_personal_mixed_v3.json` et
conserve `publishable=false` et `evaluation_allowed=false`.

## Générations synthétiques ciblées

Les images sont rangées par lettre sous `Data_generated/<LETTRE>/` et préparées
avec :

```powershell
uv run --group ml --cache-dir .uv-cache python -m ml.prepare_generated_images
```

Le lot V2 contient 70 images : `F5`, `R16`, `T9`, `V15`, `X9` et `Y16`.
MediaPipe détecte la main dans les 70 images. Le script normalise les images,
extrait les landmarks, écrit un contact sheet et produit
`features/generated_static_v2.npz`. Médias, features et QA restent ignorés par
Git ; seuls le manifeste, le résumé et le pipeline sont versionnables.

La provenance est déterminée sans ambiguïté à partir du nom source : tout nom
contenant `chatgpt` reçoit `generator=chatgpt`, les autres
`generator=gemini`. Le manifeste conserve aussi le nom original et son SHA-256.
Le lot compte 18 images ChatGPT et 52 Gemini ; les noms normalisés incluent le
générateur, par exemple `X_chatgpt_001`.

Ces données sont marquées `synthetic`, `evaluation_allowed=false` et
`publishable=false`. Elles peuvent servir au train local, jamais à une mesure
d'évaluation. Comme certaines ont pu être générées depuis des poses de
`Data_val`, toute mesure sur une classe générée du même jeu reste un diagnostic.

La V4 équilibre leur poids après augmentation : 272 exemples `R` et 257
exemples `T`, ajoutés aux 30 912 exemples V2. Aucune image de `Data_val` n'est
directement incluse dans le train :

```powershell
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_generated_v4
```

La V5 utilise toutes les images mais équilibre leur contribution autour de 270
exemples par classe. Sa configuration est
`ml/configs/static_baseline_v5_generated_balanced.json`.
