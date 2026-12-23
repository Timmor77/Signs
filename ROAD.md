# Feuille de route — reconnaissance LSF

Ce document est à la fois une roadmap et un journal des difficultés attendues.
Il doit évoluer avec les expériences : décisions, résultats négatifs, métriques
et changements de protocole doivent y être consignés.

## Objectif

Construire une plateforme pédagogique LSF à code ouvert avec une reconnaissance
locale, rapide et honnêtement évaluée. La première livraison ML sera un
prototype mono-signant de l'alphabet, pas un traducteur généraliste.

## Ce que le projet doit démontrer

- conception et versionnage d'un dataset vidéo ;
- prévention des fuites de données ;
- comparaison de plusieurs représentations et modèles ;
- optimisation et déploiement temps réel dans un navigateur ;
- intégration du modèle dans une expérience pédagogique complète ;
- compréhension des limites linguistiques et statistiques du système.

## Phase 3A — studio de collecte

### Livrables

- écran de consentement et choix d'un identifiant anonyme ;
- démonstration de référence et consignes pour chaque lettre ;
- compte à rebours, enregistrement automatique et possibilité de refaire ;
- contrôle de présence, cadrage et netteté de la main ;
- manifeste versionné et stockage local des vidéos hors Git ;
- extraction reproductible des landmarks ;
- tableau de couverture par lettre, session et condition.

### Plan mono-signant

Une session doit rester courte, idéalement 15 à 25 minutes. Les 26 lettres
peuvent être réparties en deux blocs pour limiter la fatigue.

| Élément | Cible V1 |
| --- | ---: |
| Personnes | 1 |
| Jours distincts | 10 minimum |
| Sessions | 20 |
| Prises par lettre/session | 15 |
| Clips de lettres | environ 7 800 |
| Négatifs et transitions | au moins 20 % supplémentaires |
| Appareils | 2 si possible |

Chaque session reçoit une combinaison planifiée de lumière, fond, distance,
angle, vêtements et appareil. Ces variations doivent être enregistrées dans le
manifeste, pas seulement laissées au hasard.

### Structure logique d'un exemple

```text
sample_id
subject_id
session_id
recorded_at
label
is_dynamic
camera_id
handedness
environment_tags
quality_status
consent_version
video_path
landmarks_path
```

### Difficultés

- **Fatigue et dérive du geste** : sessions courtes, pauses et ordre des lettres
  mélangé.
- **Validation linguistique** : les références historiques du projet ne
  suffisent pas nécessairement. Faire vérifier le protocole par une personne
  compétente en LSF dès que possible.
- **Fausse diversité** : changer le fond ne crée pas une nouvelle morphologie de
  main. L'augmentation aide à la robustesse visuelle, pas à la généralisation
  humaine.
- **Déséquilibre** : surveiller automatiquement le nombre de clips acceptés par
  classe plutôt que le nombre simplement enregistrés.
- **Vie privée et volume** : conserver les vidéos brutes hors Git, définir une
  politique de sauvegarde et ne publier que ce qui est explicitement autorisé.

### Critère de sortie

Le pipeline doit pouvoir enregistrer, rejouer, valider et extraire les
landmarks de toutes les classes sans opération manuelle fragile. Le manifeste
doit détecter les doublons, fichiers absents et métadonnées invalides.

## Phase 3B — baselines

### Expériences minimales

1. règles ou k-NN sur landmarks normalisés ;
2. MLP sur une frame ou une fenêtre courte ;
3. TCN/GRU sur séquences de landmarks ;
4. MobileNetV3-Small sur crops RGB ;
5. fusion landmarks + RGB uniquement si elle apporte un gain mesuré.

Les lettres en mouvement doivent être évaluées sur leur séquence complète. Une
image extraite au milieu du mouvement n'est pas un label suffisant.

### Découpage des données

- entraînement : 14 sessions ;
- validation : 3 sessions distinctes ;
- test interne : 2 sessions distinctes ;
- test final fermé : 1 nouvelle session enregistrée après les choix de modèle.

Aucune frame, rafale ou prise voisine d'une session de test ne doit apparaître
à l'entraînement. Un hash des fichiers et un test automatisé contrôleront cette
contrainte.

### Métriques

- macro-F1 et balanced accuracy ;
- précision/rappel par lettre ;
- matrice de confusion ;
- faux positifs sur `unknown` et `no_hand` ;
- calibration des probabilités ;
- stabilité de la prédiction pendant une prise ;
- taille, temps de chargement et latences p50/p95.

### Critères de sortie

- macro-F1 d'au moins 0,90 sur les sessions mono-signantes tenues à l'écart ;
- rappel d'au moins 0,80 pour chaque lettre ;
- faux positifs `unknown` sous 5 % dans le protocole défini ;
- rapport reproductible comparant toutes les baselines.

Ces seuils valident uniquement le prototype personnalisé.

## Phase 3C — intégration navigateur

### Livrables

- export ONNX et vérification de parité avec le modèle source ;
- quantification après mesure de la perte de qualité ;
- chargement dans un Web Worker ;
- WebGPU lorsque disponible, WebAssembly en repli ;
- lissage temporel, seuil d'inconnu et messages pédagogiques ;
- benchmark sur ordinateur et téléphone d'entrée/milieu de gamme.

### Budgets

| Mesure | Cible |
| --- | ---: |
| Flux interactif | 30 FPS |
| Latence p95 landmarks | moins de 15 ms |
| Latence p95 branche RGB | moins de 35 ms |
| Poids total V1 | moins de 5 Mo |
| Données caméra envoyées au serveur | 0 par défaut |

### Difficultés

- disponibilité différente de WebGPU selon les navigateurs ;
- coût du détecteur de mains parfois supérieur à celui du classifieur ;
- mouvements rapides, flou et main partiellement hors cadre ;
- prédictions instables entre deux lettres ;
- écarts numériques après conversion et quantification.

## Phase 3D — première généralisation

Le projet ne pourra parler de modèle LSF général qu'après une collecte avec de
nouvelles personnes.

### Première cible réaliste

- 5 signants externes pour révéler les échecs majeurs ;
- puis 20 signants ou plus pour une première baseline publique ;
- test entièrement signer-independent ;
- diversité documentée sans collecter plus de données personnelles que
  nécessaire.

Le modèle mono-signant pourra servir de préentraînement. Les résultats avant et
après adaptation à une nouvelle personne devront être rapportés séparément.

## Phase 4 — vocabulaire isolé

Après l'alphabet : sélectionner 50, puis 100 à 200 signes pédagogiques avec une
validation LSF. Les corpus publics peuvent aider au préentraînement, mais leurs
licences, variantes linguistiques, annotations et conditions de redistribution
doivent être auditées avant utilisation.

La reconnaissance de mots nécessite souvent les deux mains, le visage, la
posture et le mouvement. L'architecture alphabet ne sera donc pas simplement
réutilisée sans étude.

## Phase 5 — courtes séquences

Cette phase couvre la segmentation temporelle et quelques exercices guidés. La
traduction libre de conversation reste hors périmètre tant que le dataset ne
contient pas les informations grammaticales et non manuelles nécessaires.

## Registre initial des risques

| Risque | Conséquence | Réponse |
| --- | --- | --- |
| Un seul signant | Surapprentissage personnel | Résultats explicitement mono-signants, test par sessions |
| Labels incorrects | Modèle pédagogiquement nuisible | Validation LSF avant publication |
| Fuite entre frames | Scores artificiellement élevés | Split par session et tests automatiques |
| Dataset trop propre | Échec avec une webcam réelle | Négatifs et variations planifiées |
| Modèle trop lourd | Mauvaise expérience | Landmarks-first, budgets stricts, quantification |
| Confiance excessive | Mauvais feedback | Calibration et classe `unknown` |
| Droits insuffisants | Publication impossible | Consentement et licence versionnés |
| Ambition trop large | Projet jamais terminé | Jalons alphabet puis vocabulaire puis séquences |

## Journal de décisions

### 2026-07-13 — première session vidéo

- Une première session mono-signante complète `A–Z` a été filmée avec un
  iPhone 16 Pro, une vidéo déjà découpée par lettre.
- Les MOV sources sont en HEVC HDR 10 bits, 1080p et fréquence variable proche
  de 30 FPS. Ils sont conservés intacts et ignorés par Git.
- Les copies de travail sont normalisées en H.264 SDR BT.709, 720 × 1280,
  30 FPS constant, sans audio ni métadonnées Apple/GPS.
- L'ordre source `IMG_7009.MOV` à `IMG_7034.MOV` est fixé comme `A` à `Z` dans
  un manifeste comprenant les empreintes SHA-256.
- Le cadrage et l'orientation ont été contrôlés visuellement sur les 26 lettres.
  Cette vérification technique ne remplace pas une validation linguistique.

### 2026-07-13 — politique temporelle des landmarks

- MediaPipe Hand Landmarker est exécuté en mode `VIDEO` à 30 FPS afin de
  bénéficier du suivi temporel et de timestamps strictement croissants.
- Une instance de suivi distincte est créée pour chaque fichier : les timestamps
  peuvent ainsi repartir de zéro et aucun état de tracking ne fuit d'une lettre
  vers la suivante.
- Chaque frame conserve les 21 coordonnées image et les 21 coordonnées 3D.
- Une représentation centrée sur le poignet et normalisée par la paume est
  ajoutée pour apprendre la configuration de la main.
- Les coordonnées image non recentrées et une trajectoire du poignet sont
  conservées pour ne pas supprimer le déplacement global.
- Les trous de détection de trois frames maximum sont interpolés seulement
  lorsqu'ils sont encadrés par deux détections. Les trous plus longs restent
  manquants et sont signalés.
- Lorsqu'une frame échappe au suivi vidéo principal, un détecteur `IMAGE`
  indépendant et plus permissif tente uniquement cette frame. Les récupérations
  sont enregistrées dans `fallback_detected` et comptées dans le rapport ; elles
  ne sont donc jamais confondues avec le suivi principal.
- Les marges avant la première détection et après la dernière détection sont
  exclues via `sequence_mask`, sans modifier la vidéo ni interpoler une main
  absente. La qualité est mesurée séparément sur l'ensemble du fichier et sur
  son intervalle utile (`core_detection_rate`).
- Les lettres statiques utilisent un masque des frames les moins mobiles, tout
  en conservant la vidéo temporelle complète.
- **`J`, `P` et `Z` sont traitées comme lettres dynamiques** : chaque répétition
  confirmée constitue une séquence indépendante, sans remplacement par une
  image centrale ni réduction à la seule configuration normalisée.
- Les bornes des répétitions sont versionnées dans un manifeste révisable. Un
  `training_mask` exclut les retours à la pose de départ, les repositionnements
  et les sorties de cadre. La trajectoire du poignet est remise à zéro au début
  de chaque prise afin d'éviter de relier deux répétitions.
- Un fichier de features compressé est produit par lettre. Il contient les
  masques `detected`, `interpolated`, `valid` et `stable_mask`, les landmarks,
  la trajectoire, le mouvement et le handedness observé.
- Un contrôle qualité passe automatiquement si au moins 98 % des frames sont
  détectées dans l'intervalle utile et si aucun trou brut interne ne dépasse
  trois frames. Une marge sans main donne `pass_trimmed`; un défaut au milieu du
  signe place la lettre en revue manuelle sans la supprimer silencieusement.

### 2026-07-13 — résultat du premier traitement

- 26 archives de features ont été produites, pour 7 428 frames au total et
  environ 8,3 Mo de tenseurs compressés.
- 7 406 frames sont détectées après contrôle, soit 99,70 % sur les vidéos
  complètes. Deux frames de `P` ont été récupérées par le fallback indépendant.
- `J` : 209/209 frames détectées, 3 répétitions confirmées et séparées, statut
  `pass`.
- `P` : 252/252 frames, dont deux fallback, 2 répétitions confirmées et
  séparées, statut `pass`.
- `Z` : les 208 premières frames forment une séquence continue détectée à
  100 %. Les 22 dernières montrent la main sortant du cadre après le signe ;
  elles sont exclues par `sequence_mask`, sans interpolation. Statut
  `pass_trimmed`.
- `Z` contient 2 répétitions confirmées. La préparation initiale, le retour
  intermédiaire et la sortie de cadre finale sont exclus du `training_mask`.
- Aucune lettre ne reste en revue manuelle après définition de l'intervalle
  utile. Toutes les archives sont validées sur leurs dimensions, timestamps,
  masques et politique statique/dynamique.
- Les messages d'échec réseau observés pendant l'exécution proviennent de la
  télémétrie MediaPipe non accessible. Le pipeline n'envoie aucun contenu vidéo
  et l'inférence TFLite locale n'est pas affectée.
- Le contrôle image par image et le comptage fourni par le signant confirment
  3 prises de `J`, 2 de `P` et 2 de `Z`. Les pics correspondant aux retours et
  repositionnements ne sont pas considérés comme de nouvelles répétitions.
- Le graphique de contrôle superpose la trajectoire vidéo complète en gris et
  le `training_mask` de chaque prise dans une couleur distincte. Les fenêtres
  retenues sont `J` : 0–39, 51–78 et 180–207 ; `P` : 0–81 et 186–249 ; `Z` :
  33–90 et 135–188. Les pics gris restants sont conservés pour l'audit, mais
  exclus de l'entraînement.
- La première proposition `J` 141–179 a été rejetée par le signant : elle
  correspond au déplacement de la main avant le troisième signe. La borne
  corrigée 180–207 est marquée `user_boundary_confirmed` dans le manifeste.
- La seconde prise de `J` est arrêtée à la frame 78 : les frames 79–105
  ramenaient la main vers son point de départ et fermaient artificiellement une
  boucle absente des autres prises.
- La seconde prise de `Z` est arrêtée à la frame 188 après revue par le signant :
  le pic suivant correspond à une ligne supplémentaire et ne fait pas partie du
  signe retenu.
- Le schéma de features passe en version 1.1 avec `repetition_bounds`,
  `repetition_id`, `training_mask` et `repetition_wrist_trajectory`.
- Vérification intermédiaire après intégration : 11 tests Python réussis, y
  compris le schéma des archives et la politique temporelle, puis build Vite
  réussi. Le total courant est consigné après le benchmark ci-dessous.

### 2026-07-13 — captures externes `Data_val`

- 26 captures `A–Z` provenant d'une seule vidéo et d'une autre signante ont été
  vérifiées dans leur ordre initial, puis renommées explicitement `A.png` à
  `Z.png` pour supprimer toute dépendance aux noms Apple `image copy`.
- Les 26 labels et les 26 empreintes sont uniques. MediaPipe détecte une main
  sur 26/26 images ; le score de handedness minimal est 0,9568.
- Les images sont normalisées en carré 768 × 768 sans déformation. Un crop de
  main 256 × 256, les landmarks image/monde, la forme normalisée et la boîte de
  main sont générés pour chaque lettre.
- Ce jeu est réservé à un **sanity-check externe mono-vidéo**. Il ne constitue
  ni une validation statistique ni un test multi-signants représentatif.
- `J`, `P` et `Z` sont des snapshots et sont exclus des métriques temporelles :
  une capture ne contient pas leur trajectoire.
- La licence et la source exacte de la vidéo ne sont pas documentées. Risque
  élevé de publication/réutilisation : images et dérivés restent locaux,
  `publishable=false` et `training_allowed=false` jusqu'à clarification.
- Les captures incluent le visage de la signante. Les landmarks peuvent servir
  au contrôle local, mais aucune image ne doit apparaître dans le site ou le
  dépôt sans droit explicite.

### 2026-07-13 — baseline statique landmarks V1

#### Contrat expérimental

- Les lettres `J`, `P` et `Z` sont exclues : leur label exige une trajectoire
  et sera traité par une baseline temporelle distincte.
- Pour chacune des 23 lettres statiques, 24 frames sont sélectionnées parmi les
  frames stables de `session_001` par échantillonnage glouton de diversité.
  Cela produit 552 exemples réels à partir de 3 023 candidats stables.
- Douze variantes synthétiques sont créées par exemple réel, soit 7 176
  exemples d'entraînement au total. Elles combinent rotations, échelles,
  variation de profondeur, bruit et dropout de landmarks.
- Toutes les augmentations restent côté entraînement. Les 23 captures de
  `validation_external_video_001` ne sont jamais modifiées, rééchantillonnées
  ni utilisées pour choisir les hyperparamètres.
- Les groupes sources sont disjoints et testés automatiquement :
  `session_001` pour le train, `validation_external_video_001` pour le
  sanity-check externe.
- La configuration est fixée dans `ml/configs/static_baseline_v1.json` : graine
  42, k-NN à 5 voisins et MLP 84 → 128 → 64 → 23. L'entrée contient 63
  coordonnées normalisées et un masque de présence de 21 landmarks.

#### Résultats externes

| Modèle | Top-1 | Macro-F1 | Top-3 | Confiance moyenne |
| --- | ---: | ---: | ---: | ---: |
| Prototype moyen | 39,1 % | 0,299 | 56,5 % | 52,1 % |
| k-NN-5 | 56,5 % | 0,457 | 69,6 % | 76,0 % |
| MLP | **69,6 %** | **0,609** | **82,6 %** | 92,6 % |

Le MLP réussit 16 lettres sur 23. Ses sept erreurs sont `G → K`, `O → C`,
`R → U`, `T → F`, `V → W`, `X → G` et `Y → I`. `Y → I` est notamment faux
avec 99,4 % de confiance : le modèle n'est pas calibré et ne peut pas encore
piloter un seuil de rejet. L'ECE à cinq cases vaut 0,230, mais n'est qu'un
diagnostic descriptif sur 23 observations.

![Comparaison des baselines](reports/static_baseline_v1/model-comparison.png)

![Confiance par lettre](reports/static_baseline_v1/confidence-by-letter.png)

![Matrice de confusion MLP](reports/static_baseline_v1/confusion-matrix-mlp.png)

#### Déploiement et limites

- L'export MLP ONNX pèse 82,73 Ko. Ses labels sont identiques à sklearn et
  l'écart maximal de probabilité est de 6,56 × 10⁻⁷.
- Sur le CPU local, le micro-benchmark ONNX atteint 0,11 ms au p50 et 0,23 ms
  au p95 par exemple. Il exclut MediaPipe, la caméra et le runtime navigateur :
  ce n'est pas encore une mesure de latence bout en bout.
- Les scores portent sur une seule session personnelle au train et une seule
  image externe par classe. Une erreur vaut 4,35 points de top-1 ; aucun
  intervalle de confiance utile ni aucune généralisation multi-signants ne peut
  être revendiqué.
- Il n'existe pas encore de classes `unknown` ou `no_hand`. Le modèle est donc
  forcé de choisir une lettre, même hors distribution.
- Les résultats complets et cinq graphiques contrôlés visuellement sont dans
  `reports/static_baseline_v1/REPORT.md`. Les CSV/JSON permettent de reproduire
  chaque valeur et chaque confusion.

### 2026-07-13 — V2 plus dense et augmentation RGB

- La V2 augmente le budget à 64 frames diverses par lettre statique, soit
  1 472 frames réelles, puis 20 transformations par frame : 30 912 exemples.
- Le profil `robust_v2` ajoute aux transformations V1 la symétrie de main, un
  cisaillement 3D, des rotations jusqu'à 20°, des variations cohérentes par
  doigt et davantage de masquage de landmarks.
- Le top-1 MLP reste à 69,6 % (16/23), le macro-F1 passe de 0,609 à 0,623 et le
  top-3 de 82,6 % à **91,3 %** (21/23). Davantage de frames d'une même vidéo
  améliore donc le classement, mais ne résout pas la généralisation top-1.
- L'ONNX V2 pèse 146,98 Ko et reste très inférieur au budget de 5 Mo. La parité
  est validée avec un écart maximal de 2,38 × 10⁻⁷.
- Comme les résultats V1 ont été consultés avant la V2, le même jeu externe est
  désormais nommé **jeu de développement externe**. Il reste exclu du train,
  mais ne peut plus servir de test final vierge.
- Une préparation RGB séparée découpe 32 frames par classe autour de la main et
  génère six profils, soit 4 416 images 224 × 224 : original, faible lumière,
  chaud, froid, peau éclaircie et peau assombrie. La transformation de peau est
  limitée à un masque doux construit autour des landmarks.
- Chaque dérivé garde l'identité de sa frame dans
  `Data/manifests/static_rgb_v1.csv`. Les images restent privées et ignorées par
  Git ; seules les métadonnées et scripts sont versionnés.
- Les teintes synthétiques permettent d'éprouver la branche RGB et MediaPipe,
  mais ne sont pas une preuve d'équité et ne remplacent pas des morphologies,
  caméras et personnes réelles.
- Vérification finale : 19 tests Python réussis, dont les profils d'augmentation
  robustes, les crops RGB, l'anti-fuite, les schémas et la parité des données ;
  le build de production Vite réussit également (4 571 modules transformés).

![Comparaison V1 et V2](reports/static-baseline-v1-v2.png)

### 2026-07-13 — modèle mixte local V3

- À la demande du propriétaire, les 23 captures externes statiques sont aussi
  intégrées à un modèle local distinct. Les snapshots `J`, `P` et `Z` restent
  exclus car ils ne décrivent pas le mouvement.
- Chaque pose externe produit 257 exemples avec l'original, soit 5 911 exemples
  externes combinés aux 30 912 exemples de la session personnelle : 36 823
  exemples d'entraînement au total.
- La reconstruction des 23 poses vaut 100 %, mais elle n'est volontairement pas
  nommée accuracy : les images font partie du train et cette valeur mesure
  seulement la mémorisation/couverture des exemples fournis.
- L'export ONNX pèse 146,98 Ko, conserve les labels sklearn et présente un écart
  maximal de probabilité de 1,19 × 10⁻⁷. Sa latence CPU locale p95 est 0,213 ms.
- Ce V3 est marqué `local_non_publishable`. La licence inconnue des captures
  interdit de publier les images ou de présenter le modèle dérivé comme un
  artefact redistribuable sans clarification.
- Le prochain score utile doit provenir d'une nouvelle vidéo indépendante,
  jamais utilisée dans V1, V2 ou V3.

![Composition du train mixte](reports/static_personal_mixed_v3/training-source-balance.png)

### 2026-07-14 — V4 synthétique ciblée `R/T`, sans `Data_val` au train

- 16 images Gemini de `R` et une de `T` ont été renommées par manifeste,
  normalisées, contrôlées et transformées en landmarks. MediaPipe détecte les
  17 mains ; les médias et features dérivés restent ignorés par Git.
- Le train reprend les 30 912 exemples V2 et ajoute 272 variantes de `R` et
  257 de `T`, soit 31 441 exemples. Le compteur d'images `Data_val` directement
  utilisées au train vaut strictement zéro.
- Sur les 23 captures externes, le MLP passe de 69,6 % (16/23) à **82,6 %
  (19/23)** en top-1 et de 91,3 % à 95,7 % en top-3.
- Ce score complet n'est qu'un diagnostic : les générations ont pu reprendre
  les captures `R/T` de validation comme référence. Le contrôle principal les
  exclut et passe de 76,2 % (16/21) à **81,0 % (17/21)**.
- `R` et `T` sont reconnus dans le diagnostic, tandis que `G` et `O` sont aussi
  corrigés. En contrepartie, `F` devient `F → T`, `X → G` devient `X → R`, et
  `V → U` ainsi que `Y → I` persistent. Le synthétique a donc déplacé une
  frontière de décision et ne remplace pas de nouvelles prises réelles.
- L'ONNX reste à 146,98 Ko, avec labels identiques et un écart maximal de
  probabilité de 4,17 × 10⁻⁷. La latence CPU locale vaut 0,081 ms au p50 et
  0,142 ms au p95, hors caméra et MediaPipe.
- La prochaine validation décisive reste une nouvelle vidéo d'un autre jour,
  sans image de référence fournie à Gemini et jamais consultée pendant les
  réglages.

![Comparaison V2 et V4](reports/static_baseline_v4_generated_rt/v2-v4-comparison.png)

Le rapport reproductible est dans
`reports/static_baseline_v4_generated_rt/REPORT.md` et la configuration fixée
dans `ml/configs/static_baseline_v4_generated_rt.json`.

### 2026-07-14 — V5 synthétique équilibrée, provenance ChatGPT/Gemini

- Le lot passe à 70 images sur `F/R/T/V/X/Y`. Les 70 mains sont détectées : 18
  images viennent de ChatGPT et 52 de Gemini.
- Le générateur est conservé dans `Data/manifests/generated_static_v2.csv`,
  avec le nom source, son SHA-256 et un `sample_id` qui contient `chatgpt` ou
  `gemini`. Le test automatisé vérifie cette règle de provenance.
- L'augmentation équilibre chaque classe générée entre 270 et 272 exemples,
  pour un total de 32 536 exemples. Aucune image `Data_val` n'entre au train.
- Avec la même graine, la même architecture et les mêmes hyperparamètres que
  V4, le MLP obtient **82,6 % (19/23)** en top-1, macro-F1 0,768 et **100 %
  (23/23)** en top-3. Il égale V4 en top-1 et gagne un point en top-3.
- `R`, `T`, `V`, `X` et `Y` sont correctement classés ; `F → T` persiste.
  L'amélioration de ces classes déplace cependant les frontières : `G → K`,
  `O → C` et `U → V`. V5 n'est donc pas déclarée meilleure que V4 sur la base
  de ce seul petit jeu externe.
- Sur les 17 lettres sans aucune donnée générée, V5 obtient 82,4 % (14/17),
  contre 88,2 % (15/17) pour V2. Ce sous-ensemble est le contrôle principal ;
  les six classes générées restent seulement diagnostiques jusqu'à une nouvelle
  vidéo indépendante.
- L'ONNX pèse 146,98 Ko, respecte la parité à 1,51 × 10⁻⁶ et atteint une
  latence CPU locale p95 de 0,171 ms, hors MediaPipe et caméra.

![Comparaison V2 et V5](reports/static_baseline_v5_generated_balanced/v2-current-comparison.png)

Les métriques, prédictions et matrices sont dans
`reports/static_baseline_v5_generated_balanced`.

### 2026-07-14 — session réelle extérieure `session_002_outdoor`

- 26 nouvelles vidéos iPhone sont attribuées à `A-Z` par ordre croissant et
  enregistrées comme `real_session_002_outdoor`, distinct de `session_001`, de
  `Data_val` et de `generated_static_v2`.
- Le manifeste conserve dataset, session, sujet, environnement extérieur,
  appareil, date, règle de labellisation, noms sources et hashes avant/après.
- Les vidéos normalisées totalisent 10 028 frames. MediaPipe en détecte 9 977,
  soit **99,49 %** globalement. `D`, `P` et `Z` restent signalées `review` pour
  des trous locaux ; aucune donnée source n'est supprimée.
- Les trajectoires et planches numérotées confirment trois prises pour chacune
  des lettres dynamiques `J/P/Z`. Les retours sont exclus : 141 frames de `J`,
  147 de `P` et 266 de `Z` sont marquées pour le futur modèle temporel.
- 32 frames diverses par lettre statique produisent 4 416 crops RGB avec les
  six profils V1. Chaque dérivé garde sa session, sa frame et son dataset source.
  Le lot est d'abord placé en `evaluation_quarantine` pour préserver
  l'indépendance de cette première mesure.
- L'évaluation agrège 64 frames diverses en une prédiction par vidéo-lettre.
  V2 obtient 82,6 % (19/23), V4 78,3 % (18/23) et **V5 87,0 % (20/23)** ; les
  trois atteignent 100 % en top-3.
- V5 obtient macro-F1 0,826 et se trompe sur `K → D`, `R → U`, `T → F`. La
  vraie classe est seconde à chaque fois. Le synthétique équilibré apporte donc
  un gain réel sur cette condition, sans suffire à prouver une généralisation
  multi-signants.
- La session a désormais été consultée : elle devient un jeu de développement
  tenu à l'écart pour ce benchmark, et non le test final vierge prévu par le
  protocole. Il est ensuite explicitement intégré au train V6.

![Comparaison sur la session extérieure](reports/static_session_002_outdoor/model-comparison.png)

Le registre de provenance global est
`Data/manifests/dataset_registry.json` et le rapport détaillé est dans
`reports/static_session_002_outdoor/REPORT.md`.

### 2026-07-15 — V6 multi-session et budget de frames adaptatif

- À la demande du propriétaire, `session_002_outdoor` rejoint `session_001` au
  train. `Data_val` reste totalement exclu du train et sert de jeu de
  développement externe à 23 images.
- Quatre budgets réels sont comparés avec la même architecture, la même graine
  et huit augmentations par frame : 64, 96, plafond 128 et sélection adaptative.
- 64 frames par lettre et par session donnent 91,3 % ; 96 et 128 donnent
  95,7 %. Le plafond 128 coûte 206,5 s sans gain face à 96 (135,5 s).
- La règle retenue prend **35 % des frames stables**, avec un minimum de 64 et
  un plafond de 160 par vidéo. Elle donne également **95,7 % (22/23)**,
  macro-F1 **0,942** et top-3 **100 %**, mais en seulement 98,4 s.
- Cette règle sélectionne 3 096 vraies frames : les vidéos longues contribuent
  davantage (`T` extérieur 116, `F` 89), sans dominer le dataset. Après huit
  variantes par frame, le train contient 27 864 exemples.
- La seule erreur est `F → T`, avec `F` au rang 2. L'export ONNX pèse 146,98 Ko,
  respecte la parité à 8,34 × 10⁻⁷ et atteint 0,112 ms au p95 local.
- Une ablation ajoute environ 60-65 exemples synthétiques par classe ciblée.
  Elle régresse à 91,3 % et ajoute `O → C` : le modèle landmarks V6 retenu est
  donc **réel uniquement**. Les données synthétiques restent tracées pour les
  recherches et la future branche RGB.
- Comme `Data_val` a déjà servi aux itérations, ce 95,7 % est un score de
  développement mono-signant, pas une estimation finale de généralisation.

![Compromis de frames V6](reports/static_multisession_v6_sweep/strategy-comparison.png)

Le détail des frames retenues est dans
`reports/static_multisession_v6_sweep/frame-selection.csv` et le rapport dans
`reports/static_multisession_v6_sweep/REPORT.md`.

### 2026-07-15 — V7 protocole LOSO, ensemble et TTA

- Constat préalable : `Data_val` (23 images, consultées depuis la V1) ne peut
  plus départager deux variantes proches. Deux diagnostics chiffrés sont
  consignés dans `EXPERIMENTS.md` : l'erreur `F → T` est un artefact
  de frontière (le `F` externe est plus proche du `F` du train que du `T`), et
  53 des 70 poses synthétiques sont plus proches d'une autre classe réelle que
  de la leur, ce qui explique la régression de l'ablation V6.
- Le protocole **leave-one-session-out** est implémenté dans
  `ml/train_static_loso_v7.py` : train sur une session, évaluation par frame
  et par vidéo-lettre sur l'autre, puis inversion. Il devient la métrique de
  sélection obligatoire ; `Data_val` passe en référence secondaire saturée et
  la future `session_003` reste le test final fermé.
- Scores LOSO du MLP V6 (`single`) : **87,0 %** vidéo (84,1 % frame) en
  évaluant `session_001`, **82,6 %** vidéo (78,0 % frame) en évaluant
  `session_002_outdoor`, top-3 100 % partout. Le score inter-conditions réel
  est donc d'environ dix points sous les 95,7 % de `Data_val`.
- Résultat négatif assumé : ni l'ensemble de 5 graines ni la TTA par rotations
  n'améliorent le top-1. L'agrégation des frames d'une vidéo fournit déjà le
  lissage attendu ; `ensemble5_tta` perd même une vidéo (`X → L`) sur la
  direction extérieure. La variante retenue reste le MLP seul.
- Bénéfice résiduel : l'ensemble réduit la surconfiance des erreurs (`F → T`
  passe de 0,90 à 0,67 sur `Data_val`), piste utile pour le futur rejet
  `unknown`. Les 5 membres sont conservés dans
  `models/trained/static_loso_v7/`.
- `T ↔ F` apparaît dans les deux directions LOSO et sur `Data_val` : la
  confusion est systématique et devient la cible prioritaire des features
  géométriques pouce/index.
- Tests : 6 nouveaux tests unitaires (`tests/training/test_static_loso.py`)
  couvrent directions LOSO, rotation TTA, moyenne d'ensemble et agrégation par
  vidéo. Rapport complet : `reports/static_loso_v7_ensemble_tta/REPORT.md`.

### 2026-07-15 — V8 features géométriques et main canonique

- Factoriel 2×2 sous protocole LOSO (`ml/train_static_geo_v8.py`) : 33
  features géométriques (`geo_v1` : distances entre bouts de doigts,
  bout-paume, pouce→index, cosinus de courbure et d'écartement, invariantes en
  rotation) croisées avec la canonicalisation main droite et le profil
  `robust_v3_right_hand` sans miroir aléatoire.
- Vérification préalable : 7 114/7 115 frames stables sont `Right` (une
  frame `D` extérieure étiquetée `Left` à 0,80, vraisemblablement une mauvaise
  détection). La canonicalisation est donc surtout un contrat d'inférence pour
  les futurs signants gauchers.
- **Les features géométriques donnent le premier vrai gain depuis V6 sur la
  métrique honnête** : top-1 vidéo LOSO moyen de 89,1 % contre 84,8 % pour la
  base, dont **91,3 %** sur la direction extérieure (+8,7 points, corrige
  `G → L` et `K → D`). L'entraînement converge aussi deux fois plus vite.
- Contrepartie : les distances absolues portent la morphologie du signant.
  `Data_val` — l'autre signante — recule de 95,7 % à 87,0 % (`U → R`,
  `V → U`). Un levier « ratios de distances » est ajouté au plan.
- Le levier main canonique seul est un résultat négatif : niveau frame en
  baisse (81,6 % contre 84,1 %) et un `X` sort du top-3, première occurrence
  du projet. Le miroir aléatoire servait aussi de régularisation.
- La combinaison `geo_right_hand` domine la base partout : 87,0 %/87,0 % en
  vidéo LOSO, meilleur niveau frame extérieur (79,2 %) et 95,7 % conservés
  sur `Data_val` avec `F → T` pour seule erreur.
- Au critère V7 (top-1 vidéo LOSO moyen), la sélection automatique retient
  `geo` ; son ONNX de 172,05 Ko (parité 1,67 × 10⁻⁶, latence 0,060/0,102 ms)
  est exporté dans `models/trained/static_geo_v8/`. Le rapport recommande de
  départager `geo` et `geo_right_hand` avec la future `session_003` fermée.
- `T ↔ F` et `R ↔ U` résistent aux features pouce/index : limite probable de
  précision MediaPipe sur le pouce occulté, candidates prioritaires pour la
  branche RGB et le rejet calibré.
- Tests : 6 nouveaux tests (`tests/training/test_static_geo.py`) couvrent les
  features géométriques (invariance en rotation, landmarks manquants), la
  canonicalisation et l'absence de miroir du profil `robust_v3_right_hand`.
  Rapport complet : `reports/static_geo_v8_features_handedness/REPORT.md`.

### 2026-07-15 — V9 budget de frames sous LOSO

- Factoriel budget {adaptatif 35 % × 8 augmentations ; toutes les frames
  stables × 2 ; toutes × 4} × features {`base`, `geo_right_hand`} dans
  `ml/train_static_budget_v9.py`.
- **Question fermée : les 65 % de frames stables restantes n'apportent
  rien.** Avec `geo_right_hand`, le top-1 vidéo LOSO est identique
  (87,0 %/87,0 %) pour les trois budgets. La saturation V6 n'était pas un
  artefact de `Data_val` : les frames supplémentaires d'une même vidéo sont
  redondantes avec la sélection par diversité.
- Avec les features `base`, tout prendre est même nocif (jusqu'à −4,3 points
  selon la direction) : la sélection adaptative sert aussi de garde-fou contre
  le déséquilibre des vidéos longues.
- Gagnante formelle au tie-break (macro-F1 frame) : `georh_all_aug2`
  (21 345 exemples, entraînement 12,6-17,5 s), retenue comme base des
  expériences V10/V11 ; l'écart avec l'adaptatif reste dans le bruit.
- Rapport : `reports/static_budget_v9_frames/REPORT.md`.

### 2026-07-15 — V10 synthétique filtré et rôle diagnostique

- Trois variantes sous LOSO sur la configuration V9 (`geo_right_hand`, toutes
  les frames, 2 augmentations) : sans synthétique, les 70 poses en
  augmentation légère (350 exemples), et le sous-ensemble filtré par plus
  proche voisin réel calculé uniquement sur les sessions du train de chaque
  direction (24, 13 ou 17 poses retenues selon la référence).
- **Renversement du verdict V6 : le synthétique aide désormais.** +2,2 points
  de top-1 vidéo LOSO moyen pour les deux variantes synthétiques (89,1 %
  contre 87,0 %), chacune corrigeant une direction différente. L'injection
  nuisait à un modèle aux features peu séparantes, pas au principe même.
- Le filtre n'apporte pas d'avantage clair sur ce petit lot ; il reste un
  outil de diagnostic de l'éloignement des générations.
- `Data_val` atteint 100 % (23/23) avec le synthétique, mais ce chiffre est
  potentiellement contaminé : les générations ont pu utiliser ces captures
  comme référence (réserve documentée en V4). Seuls les scores LOSO font foi ;
  ils ne peuvent pas être contaminés par ce canal.
- Signal cross-morphologie sur le contrôle non contaminé : le modèle entraîné
  sur la session extérieure classe 78,6 % des poses générées, celui entraîné
  en intérieur 38,6 %. La diversité des conditions améliore aussi le transfert
  de morphologie.
- Rapport : `reports/static_synthetic_v10_filtered/REPORT.md`.

### 2026-07-15 — V11 calibration et rejet `unknown`

- Négatifs extraits des données existantes (`ml/train_static_reject_v11.py`) :
  315 + 323 frames de transition à fort mouvement et segments `J/P/Z` hors
  `training_mask`. Ces négatifs sont bruités : une frame adjacente à la pose
  tenue ressemble légitimement à la lettre.
- **Livrable : la calibration par température.** Le MLP est fortement
  surconfiant (T ≈ 3,4). La température ajustée sur une direction LOSO
  transfère parfaitement à l'autre : NLL croisée égale à l'oracle à 0,001
  près, ECE 0,124 → 0,053 et 0,179 → 0,033. Température de déploiement
  recommandée : **3,443**, à appliquer après le softmax à l'inférence.
- Le rejet par seuil mono-frame ne fait passer les faux positifs sous le
  critère des 5 % sur aucune paire seuil/direction (25,1 % restants à 0,95 en
  intérieur). Une partie de ces « faux positifs » sont des frames de
  transition qui montrent réellement la lettre ; le rejet en production devra
  combiner confiance calibrée et stabilité temporelle sur une fenêtre.
- La classe `UNKNOWN` entraînée est un résultat négatif : 49-68 % de rejet
  seulement, au prix de 4 à 9 points de top-1 lettres. Abandonnée dans cette
  forme ; le critère des 5 % attend la session dédiée `unknown/no_hand`
  (prochaine action n° 1).
- Rapport : `reports/static_reject_v11_calibration/REPORT.md`.

### 2026-07-15 — V12 premier test signer-independent (petit frère)

- Un second signataire (`subject_002`, petit frère, main plus petite : paume
  normalisée 0,137 contre 0,19–0,22) a filmé une session `A–Z`. Elle est
  enregistrée comme `real_session_003_signer_b`, `training_allowed=false`, et
  **n'entre jamais à l'entraînement** : premier test de généralisation à une
  personne inconnue. Extraction `--static-only` (nouveau drapeau) car les
  prises `J/P/Z` ne sont pas révisées ; 100 % de détection, aucune revue.
- Chaque modèle est entraîné sur `session_001` + `session_002_outdoor` puis
  évalué sur les 23 lettres statiques du signataire B (agrégation par vidéo).
- **Résultat qui renverse la recommandation V8 : le modèle `base` (63
  coordonnées) généralise le mieux à 95,7 % (22/23), une seule erreur
  `U → R`.** Les features géométriques sont les pires ici (geo 91,3 %,
  geo_right_hand 87,0 %). Les distances géométriques encodent la morphologie
  du signataire : elles aidaient en LOSO (même personne) et nuisent
  inter-personnes. **`geo_right_hand` n'est plus le candidat de déploiement ;
  `base` le redevient pour la cible multi-personnes.**
- À ne pas surinterpréter : le frère a probablement appris l'alphabet en
  copiant le signataire A (style proche du train), n = 23, gestuelle propre.
  95,7 % n'est pas une preuve de généralisation population.
- `U → R` est la confusion inter-personnes la plus robuste (les 4 variantes,
  déjà vue en LOSO), devant `T ↔ F`. `base` évite `T → F` sur le frère.
- La température de calibration V11 (3,44) **dégrade** la calibration ici
  (`base` déjà calibré brut, ECE 0,030 → 0,262 après softening) : la
  calibration n'est pas une constante universelle, à réestimer par condition.
- Nouveau jeu d'évaluation clé, non saturé et non contaminé, à répéter à
  chaque signataire. Rapport : `reports/signer_independent_v12/REPORT.md`.

### 2026-07-15 — intégration navigateur de la reconnaissance statique

- Le modèle `base` (V6/V12, 147 Ko) est exporté vers l'application web par
  `ml/export_web_model.py`, avec un manifeste décrivant labels, contrat
  d'entrée et normalisation, plus une fixture de parité. La parité
  sklearn→ONNX→navigateur est vérifiée au chiffre près : écart maximal
  **2,4 × 10⁻⁷** mesuré dans le navigateur via `window.__signesParity()`.
- Chaîne temps réel 100 % locale : MediaPipe Hand Landmarker (tasks-vision,
  mode VIDEO, mêmes seuils que l'extraction Python), normalisation
  poignet/paume identique à `normalize_hand_shape`, encodage 84 features,
  MLP ONNX (onnxruntime-web, wasm mono-thread), moyenne glissante sur
  9 frames — l'agrégation temporelle validée par les rapports V7-V11.
- La pratique caméra propose une lettre cible (sélecteur 26 lettres, `J/P/Z`
  désactivées « bientôt »), affiche lettre reconnue + top-3 avec barres,
  anneau de progression quand la bonne lettre est tenue, validation après
  12 frames stables et enchaînement. Le flux vidéo est affiché en miroir,
  les frames brutes (non miroir) alimentent MediaPipe comme à l'entraînement.
- Le dictionnaire « Explorer » envoie directement vers la pratique de la
  lettre choisie. Design global affiné : métadonnées françaises, favicon,
  focus visibles, repli latéral fonctionnel, layouts caméra desktop/mobile.
- Décisions techniques consignées : wasm ORT servi par le bundler
  (`optimizeDeps.exclude`, l'optimiseur Vite ne relocalise pas le .wasm) ;
  binaires MediaPipe copiés par `prepare-assets.mjs` avant dev/build et
  ignorés par Git ; la température V11 n'est pas appliquée (V12 a montré
  qu'elle ne transfère pas entre conditions).
- Vérifications : build Vite de production, 45 tests Python, contrôles
  géométriques navigateur desktop et mobile (grilles, débordements,
  parcours Explorer→caméra). Le compositor du navigateur embarqué a montré
  des recalculs de style paresseux pendant la QA ; les mesures ont été
  confirmées après rechargements complets.

### 2026-07-25 — V14 modèle multi-signataires, fin du holdout

- Le signataire B ayant donné son accord pour l'entraînement, le projet perd
  son unique personne tenue à l'écart. Le 95,7 % « signataire jamais vu » des
  V12/V13 ne peut donc plus être mesuré sur le modèle livré. Accord consigné
  dans le champ `consent` de `Data/manifests/dataset_registry.json`
  (`training_allowed` passe à `true`) ; il couvre les poids, **pas** la
  publication des captures brutes, qui restent locales.
- Protocole standard appliqué (`ml/train_static_signers_v14.py`) : validation
  croisée *leave-one-subject-out* pour **estimer** la généralisation, puis
  réentraînement sur toutes les données pour **déployer**.
- Plis : signataire B tenu à l'écart **95,7 %** (entraîné sur 2 sessions,
  27 864 exemples) — reproduit exactement la V12/V13 et valide le pipeline ;
  signataire A tenu à l'écart **84,8 %** (entraîné sur 1 session, 11 988
  exemples). **Estimation inter-signataires : 90,2 %.**
- Les plis sont asymétriques : le pli faible est celui qui manque de données
  d'entraînement, pas une preuve qu'un sens de transfert serait plus dur.
- Modèle déployé réentraîné sur les trois sessions (39 852 exemples), parité
  sklearn ↔ ONNX **7,2 × 10⁻⁷**, labels identiques, 147 Ko. `Data_val` passe
  de 95,7 % à 91,3 % — référence secondaire saturée, écartée comme signal de
  sélection depuis la V10, la baisse n'est pas interprétée.
- `R ↔ U` apparaît désormais **dans les deux sens** : confusion la plus
  robuste du projet, limite des landmarks, cible RGB.
- **Coût assumé** : plus aucun signataire vierge. Toute future sélection
  s'appuiera sur une validation croisée à deux sujets (23 lettres par pli,
  une erreur = 4,3 points). Retrouver un test propre exige une troisième
  personne. Rapport : `reports/static_signers_v14/REPORT.md`.

### 2026-07-15 — V13 features géométriques : piste close

- Test de l'hypothèse « angles invariants à la morphologie » et du levier
  3 bis (ratios) sur trois signaux à la fois (`ml/train_static_features_v13.py`)
  avec un nouveau jeu de features `geo_angles` (cosinus seuls) et `geo_ratios`
  (distances normalisées par leur moyenne).
- **Hypothèse réfutée.** En cross-signataire (signataire B) : `base` 95,7 %,
  `geo_v1` et `geo_ratios` 91,3 %, `geo_angles` 87,0 % — les angles seuls sont
  les pires. Tout ajout géométrique au `base` coûte au moins 4 points sur une
  autre personne.
- **LOSO et cross-signataire anti-corrèlent** pour ces features : `geo_v1` a
  le meilleur LOSO (89,1 %) et un des pires cross-signataire ; `base` l'inverse.
  Sélectionner sur LOSO aurait choisi le mauvais modèle. Le test signataire B
  devient donc le critère de sélection principal.
- Conséquence : **le modèle `base` est confirmé décisivement pour le
  déploiement** (déjà intégré, aucune réexportation), et l'ingénierie de
  features manuelle sur les landmarks est abandonnée. Les prochains gains
  cross-signataire viendront de nouvelles personnes ou d'une branche RGB.
- `U → R` reste l'erreur commune aux quatre représentations : limite des
  landmarks, cible RGB. Rapport : `reports/static_features_v13/REPORT.md`.

### 2026-07-12

- Le projet reste centré sur la LSF plutôt que de pivoter vers l'ASL.
- La rareté des ressources LSF est considérée comme une motivation et une
  contribution potentielle du projet.
- La collecte initiale sera réalisée par une seule personne.
- La V1 sera donc décrite comme un prototype personnalisé et un pipeline de
  recherche, sans prétention de généralisation multi-signants.
- L'objectif d'entraînement reste inférieur à 12 heures ; l'architecture légère
  devrait être très en dessous de cette limite. Un H100 n'est pas requis pour
  les premières baselines.

## Prochaines actions

Le plan détaillé des leviers sans nouvelle donnée est dans
`EXPERIMENTS.md` ; toute sélection de modèle passe désormais par le
protocole LOSO (`ml/train_static_loso_v7.py`).

1. enregistrer une session dédiée `unknown/no_hand` et gestes imparfaits ;
2. conserver une troisième session comme test final d'un autre jour, fermée
   pendant tous les réglages ;
3. définir les fenêtres temporelles fixes et le padding du futur TCN ;
4. ~~produire une baseline temporelle séparée sur `J`, `P` et `Z`~~ : fait en V16,
   par règles ; recueillir des prises d'autres personnes pour la mesurer mieux ;
5. entraîner une baseline RGB légère sur les crops autorisés et mesurer son
   gain réel sur les confusions du MLP ;
6. calibrer le rejet d'inconnu, puis seulement intégrer le meilleur modèle
   quantifié dans la pratique caméra et mesurer la latence bout en bout.
