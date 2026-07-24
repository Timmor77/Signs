# Baselines statiques landmarks — V2 augmentée

## Synthèse technique

Trois classifieurs ont été entraînés sur une seule session personnelle et
évalués sans réutilisation d'images sur 23 captures d'une autre signante. Ce
résultat est un **sanity-check externe de 23 exemples**, pas une estimation de
généralisation. Les lettres dynamiques `J`, `P` et `Z` sont exclues.

| Modèle | Accuracy | Macro-F1 | Top-3 | Confiance moyenne |
|---|---:|---:|---:|---:|
| Prototype | 43.5% | 0.326 | 52.2% | 52.3% |
| k-NN-7 | 60.9% | 0.493 | 73.9% | 80.8% |
| MLP | 69.6% | 0.623 | 91.3% | 93.8% |

![Comparaison des modèles](model-comparison.png)

Le graphique compare les décisions top-1 et top-3 sur exactement une capture
par classe. Une seule erreur déplace fortement les pourcentages ; aucun
intervalle de confiance utile ne peut être estimé avec ce volume.

## Données et protocole

- Train : 1472 frames réelles, soit
  64 par classe, sélectionnées par diversité
  parmi 3023 frames stables candidates.
- Train augmenté : 30912 exemples ; les
  rotations, échelles, bruit et dropout ne touchent jamais l'évaluation.
- Évaluation : 23 captures externes,
  23 classes statiques et une seule signante/vidéo.
- Fuite : groupes `session_001` et `validation_external_video_001` disjoints.
- Après lecture des résultats V1, ce même jeu externe est réutilisé comme diagnostic de développement ; il ne constitue plus un test final vierge.

![Couverture du train](training-coverage.png)

Les barres représentent les frames stables disponibles. La ligne orange fixe
le budget identique de frames diverses par classe afin d'éviter qu'une vidéo
plus longue domine l'apprentissage.

## MLP : erreurs et confiance

- `G` → `K` (confiance 70.3%, top-3 `K G L`).
- `O` → `C` (confiance 76.9%, top-3 `C O E`).
- `R` → `G` (confiance 91.8%, top-3 `G U D`).
- `T` → `F` (confiance 100.0%, top-3 `F B E`).
- `V` → `U` (confiance 44.4%, top-3 `U V W`).
- `X` → `G` (confiance 99.2%, top-3 `G D X`).
- `Y` → `I` (confiance 97.9%, top-3 `I Y A`).

![Confiance par lettre](confidence-by-letter.png)

![Matrice de confusion](confusion-matrix-mlp.png)

Les scores de confiance ne sont pas calibrés : l'ECE sur 23 observations est
fourni uniquement comme diagnostic descriptif et ne doit pas définir un seuil
produit.

## Déploiement et parité

- Entrée : 84 valeurs par frame.
- ONNX : 146.98 Ko.
- Parité sklearn/ONNX : écart maximal de probabilité
  `0.00000024` ; labels identiques :
  `True`.

![Latence et taille](latency-size.png)

Les latences sont des micro-benchmarks CPU locaux sur un seul exemple. Elles
n'incluent ni MediaPipe, ni la caméra, ni le runtime navigateur.

## Limites et décision

- Le train ne contient qu'une personne, une session et un environnement.
- L'évaluation externe contient une personne et un exemple par lettre.
- Les images externes ont une licence inconnue : elles restent locales et ne
  sont utilisées ni au train ni dans le site.
- Il n'existe encore aucun exemple `unknown` ou `no_hand` ; le classifieur doit
  donc toujours choisir une lettre.
- Aucun score n'est publiable comme mesure de robustesse générale.

La suite recommandée est d'enregistrer une deuxième session personnelle tenue à
l'écart, puis des négatifs `unknown/no_hand`, avant d'intégrer un seuil de rejet
ou d'entraîner la branche temporelle.
