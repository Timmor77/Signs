# Plan d'amélioration du modèle statique (2026-07-15)

Ce document consigne l'analyse de l'état V6, deux diagnostics chiffrés
reproductibles, puis les leviers d'amélioration possibles **sans aucune
nouvelle donnée** : uniquement `session_001`, `session_002_outdoor`,
`Data_val` (23 captures externes) et les images synthétiques
(`generated_static_v2`, `generated_gemini_rt_v1`).

Chaque levier a un statut à maintenir : `à faire`, `en cours`, `fait`,
`abandonné`. Toute expérience issue de ce plan doit être consignée dans le
journal de `ROAD.md` comme les précédentes.

## État au moment de l'analyse

- Meilleur modèle : V6 (`reports/static_multisession_v6_sweep`), MLP 192→96
  sur landmarks normalisés (84 features), deux sessions réelles au train,
  sélection adaptative 35 % des frames stables, 8 augmentations `robust_v2`.
- Score : 95,7 % (22/23) top-1 sur `Data_val`, macro-F1 0,942, top-3 100 %.
  Seule erreur : `F → T` (`F` au rang 2).
- L'ablation V6 avec synthétique régresse à 91,3 % et ajoute `O → C`.
- **Constat central : le goulot d'étranglement n'est plus le modèle mais
  l'évaluation.** `Data_val` ne contient qu'une image par classe (une erreur
  vaut 4,35 points), a été consulté à chaque itération depuis V1 et ne peut
  plus mesurer un progrès réel ni départager deux variantes proches.

## Diagnostics chiffrés (2026-07-15)

### 1. `F → T` est un artefact de frontière, pas un problème de features

Distance euclidienne minimale entre la capture externe et les frames stables
des deux sessions réelles, dans l'espace `hand_shape` normalisé :

| Capture externe | Plus proche `F` train | Plus proche `T` train |
| --- | ---: | ---: |
| `F` | **1,389** | 1,646 |
| `T` | 1,271 | **1,096** |

Le `F` externe est plus proche du `F` du train que du `T` : un k-NN brut le
classerait correctement. C'est la frontière du MLP qui est mal placée,
vraisemblablement déstabilisée par le bruit d'augmentation (σ = 0,016,
comparable à l'écart fin pouce/index qui sépare `F` de `T`). Conséquence :
des réponses côté modèle/features sont plus adaptées que « plus de données ».
Mise à jour V7 : la piste ensemble/TTA a été testée et n'apporte rien (voir
levier n° 2) ; la confusion `T ↔ F` étant systématique dans toutes les
directions LOSO, les features géométriques pouce/index (levier n° 3) sont la
réponse restante la plus crédible.

### 2. Le synthétique est massivement hors distribution

Pour chaque pose générée (`generated_static_v2`, 70 images), distance minimale
à sa propre classe réelle contre distance minimale à la meilleure autre classe
réelle :

| Lettre | Poses | Plus proches d'une AUTRE classe |
| --- | ---: | ---: |
| F | 5 | 0/5 |
| R | 16 | 12/16 |
| T | 9 | **9/9** |
| V | 15 | 11/15 |
| X | 9 | **9/9** |
| Y | 16 | 12/16 |
| **Total** | **70** | **53/70** |

53 poses sur 70 sont plus proches d'une autre classe réelle que de la leur.
Cela explique la régression observée quand on les injecte au train (V6) : elles
tirent les frontières vers les mauvaises classes. Attention à la lecture : une
partie de cet écart vient de morphologies légitimement différentes, pas
forcément de poses fausses — mais dans les deux cas, l'injection naïve au
train est nocive.

## Leviers, par ordre de valeur attendue

### 1. Protocole d'évaluation LOSO (leave-one-session-out) — `fait`

7 115 frames stables réelles existent (3 023 en `session_001`, 4 092 en
`session_002_outdoor`). Entraîner sur une session, évaluer sur l'autre — par
frame et agrégé par vidéo — puis inverser. Deux conditions réellement
différentes (intérieur/extérieur), des milliers de frames d'évaluation :
une métrique assez sensible pour départager des variantes proches.

**Règle de protocole pour toutes les futures expériences :**

- la sélection de modèles et d'hyperparamètres se fait sur le score LOSO ;
- `Data_val` devient une référence secondaire saturée, consultée en dernier ;
- la future `session_003` reste le test final fermé prévu par `ROAD.md`,
  jamais consultée pendant les réglages.

Implémenté dans `ml/train_static_loso_v7.py`, config
`ml/configs/static_loso_v7_ensemble_tta.json`, rapport dans
`reports/static_loso_v7_ensemble_tta/`.

### 2. Ensemble multi-graines + TTA — `fait, résultat négatif`

Hypothèse initiale : moyenner N MLP de graines différentes et ajouter une TTA
par rotations lisserait les frontières instables (type `F → T`).

**Verdict V7 : aucun gain de top-1.** Au niveau vidéo, l'agrégation des frames
(moyenne des probabilités sur la vidéo) fournit déjà ce lissage ; au niveau
frame, l'ensemble est légèrement inférieur au modèle seul et `ensemble5_tta`
perd une vidéo (`X → L`) sur la direction extérieure. Coût : ~5× le temps
d'entraînement, ~25× la latence d'inférence avec TTA. La variante retenue
reste le MLP seul.

Bénéfice résiduel à réutiliser : l'ensemble réduit la surconfiance des
erreurs (`F → T` passe de 0,90 à 0,67 de confiance sur `Data_val`). Les 5
membres entraînés sur les deux sessions sont conservés dans
`models/trained/static_loso_v7/` pour le futur travail de calibration/rejet
(levier n° 7). Détails : `reports/static_loso_v7_ensemble_tta/REPORT.md`.

### 3. Features géométriques explicites — `fait, gain net sur LOSO`

33 features dérivées ajoutées aux 84 existantes (`geo_v1` dans
`ml/static_dataset.py`) : distances entre bouts de doigts, bout-paume,
pouce→index, cosinus de courbure et d'écartement.

**Verdict V8 : premier vrai gain depuis V6 sur la métrique honnête** —
+4,3 points de top-1 vidéo LOSO moyen (89,1 % contre 84,8 %), dont
+8,7 points sur la direction extérieure (91,3 %), en corrigeant `G → L` et
`K → D`. Contrepartie découverte : les distances absolues portent la
morphologie du signant, et `Data_val` (l'autre signante) recule de 95,7 % à
87,0 %. La combinaison `geo_right_hand` (avec le levier 4) domine `base`
partout sans ce recul. `T ↔ F` et `R ↔ U` résistent : probablement une limite
de précision MediaPipe sur le pouce occulté, à traiter par la branche RGB ou
le rejet calibré. Détails : `reports/static_geo_v8_features_handedness/REPORT.md`.

**Levier 3 bis — `à faire`** : remplacer les distances brutes par des ratios
(normalisés par la taille de la main ou la longueur du majeur) pour réduire la
dépendance à la morphologie et tenter de garder le gain LOSO sans le recul
inter-personnes.

### 4. Canonicaliser le handedness — `fait, résultat négatif seul`

Implémenté : `canonicalize_right_hand` (miroir des mains gauches, train et
inférence) et profil `robust_v3_right_hand` sans miroir aléatoire.

**Verdict V8 : aucun gain seul.** À top-1 vidéo égal, le niveau frame recule
(81,6 % contre 84,1 %) et un `X` sort du top-3 — le miroir aléatoire agissait
aussi comme régularisation, pas seulement comme couverture de chiralité. En
revanche, combiné aux features géométriques (`geo_right_hand`), il neutralise
le recul inter-personnes de `geo` tout en battant `base` sur les deux
directions LOSO. La canonicalisation reste le contrat d'inférence prévu pour
les futurs signants gauchers. Vérification consignée : 7 114/7 115 frames
stables sont `Right` (une mauvaise détection MediaPipe sur `D` extérieur).

### 5. Exploiter les 65 % de frames stables restantes — `fait, question fermée`

**Verdict V9 : neutre.** Avec `geo_right_hand`, le top-1 vidéo LOSO est
identique pour les trois budgets (adaptatif 35 % × 8, toutes × 2, toutes × 4) ;
avec les features `base`, tout prendre est même nocif. La saturation V6
n'était pas un artefact de `Data_val` : les frames d'une même vidéo sont
redondantes. Le plafond vient de la diversité des conditions/signants, pas du
volume intra-vidéo. Gagnante formelle au tie-break : `georh_all_aug2`
(plus rapide à entraîner), base des expériences V10/V11.
Détails : `reports/static_budget_v9_frames/REPORT.md`.

### 6. Synthétique : filtrer ou changer de rôle — `fait, renversement du verdict V6`

**Verdict V10 : dans la configuration V9 (features géométriques, toutes les
frames réelles), le synthétique aide désormais** : +2,2 points de top-1 vidéo
LOSO moyen pour le lot complet léger (350 exemples) comme pour le lot filtré,
chacun corrigeant une direction différente. L'injection naïve ne nuisait pas
en soi (V6) : elle nuisait à un modèle dont les features séparaient mal les
classes. Le filtre par plus proche voisin réel n'apporte pas d'avantage clair
à cette échelle et reste un outil de diagnostic.

Réserves : `Data_val` passe à 100 % avec le synthétique mais ce chiffre est
potentiellement contaminé (les générations ont pu utiliser ces captures comme
référence, réserve V4) — seuls les scores LOSO font foi. Le rôle « jeu de
développement cross-morphologie » est validé : le modèle entraîné sur la
session extérieure transfère bien mieux vers les mains générées (78,6 %) que
celui entraîné en intérieur (38,6 %).
Détails : `reports/static_synthetic_v10_filtered/REPORT.md`.

### 7. Négatifs gratuits pour `unknown` + calibration — `fait, mi-figue mi-raisin`

**Livrable solide (V11) : la calibration par température.** Le MLP est
fortement surconfiant (T ≈ 3,4) ; la température ajustée sur une direction
LOSO transfère parfaitement à l'autre (NLL croisée = oracle à 0,001 près,
ECE 0,124→0,053 et 0,179→0,033). Température de déploiement recommandée :
**3,443**, à appliquer après le softmax à l'inférence.

**Résultats négatifs assumés :** avec les négatifs extraits des données
existantes (638 frames de transition à fort mouvement + retours `J/P/Z`,
bruités car proches des vraies poses), (a) aucun seuil ne fait passer les faux
positifs sous le critère de 5 % de `ROAD.md` sur les deux directions, et
(b) la classe `UNKNOWN` entraînée rejette moins bien que le seuil tout en
coûtant 4 à 9 points de top-1 lettres — abandonnée dans cette forme. Le rejet
en production devra combiner confiance calibrée et stabilité temporelle, et le
critère des 5 % attend la session dédiée `unknown/no_hand` (prochaine action
n° 1 de `ROAD.md`). Détails : `reports/static_reject_v11_calibration/REPORT.md`.

## Mise à jour majeure — premier test signer-independent (V12)

Un second signataire (petit frère, morphologie de main différente) a été
filmé et évalué **sans jamais entrer à l'entraînement**
(`reports/signer_independent_v12/REPORT.md`). Deux enseignements qui révisent
les conclusions ci-dessus :

1. **Le modèle `base` (63 coordonnées) généralise le mieux à une nouvelle
   personne : 95,7 % (22/23).** Les features géométriques du levier 3 —
   recommandées après V8 — sont ici les pires (87–91 %). Confirmation directe
   du diagnostic : les distances géométriques encodent la morphologie du
   signataire. Elles aident en LOSO (même personne, conditions différentes) et
   nuisent inter-personnes. **Décision révisée : `base` redevient le candidat
   de déploiement pour la cible multi-personnes ; `geo_right_hand` est une
   optimisation mono-signataire à ne pas déployer telle quelle.** Le levier
   3 bis (ratios de distances) devient d'autant plus pertinent : il vise
   justement à retirer la morphologie des features.
2. **La calibration n'est pas une constante universelle.** La température 3,44
   (levier 7) dégrade la calibration sur le nouveau signataire (déjà bien
   calibré brut). À réestimer par condition, pas à figer.

Réserves : le frère a probablement appris l'alphabet en copiant le signataire
principal (pas pleinement indépendant), n = 23. `U → R` est la confusion
inter-personnes la plus robuste, devant `T ↔ F` — priorité de la branche RGB.

### V13 — piste features géométriques close (`fait, hypothèse réfutée`)

Le levier 3 bis (ratios) et une hypothèse « angles invariants à la
morphologie » ont été testés sur les **trois** signaux (LOSO + signataire B +
Data_val, `reports/static_features_v13/REPORT.md`). Résultat net : **tout ajout
géométrique au `base` coûte ≥ 4 points en cross-signataire** (base 95,7 % ;
geo_v1/geo_ratios 91,3 % ; geo_angles 87,0 %). Les angles seuls sont même les
pires. LOSO et cross-signataire **anti-corrèlent** pour ces features : geo_v1 a
le meilleur LOSO (89,1 %) et un des pires cross-signataire. **`base` est
confirmé décisivement comme modèle de déploiement ; l'ingénierie de features
manuelle sur les landmarks est abandonnée.** Le test signataire B devient le
critère de sélection principal, au-dessus du LOSO. Prochains gains
cross-signataire : plus de personnes ou branche RGB, pas de nouveaux
descripteurs.

## Ce que ce plan ne changera pas

Aucun de ces leviers ne rend le modèle multi-signants. Le plafond réaliste
avec les données actuelles : un prototype mono-signant plus stable, mieux
calibré, avec un rejet `unknown`, et une évaluation capable de prouver le
prochain gain. La généralisation exige de nouvelles personnes (`ROAD.md`,
phase 3D).

## Journal du plan

- 2026-07-15 — analyse initiale, diagnostics 1 et 2, création du document.
- 2026-07-15 — leviers 1 et 2 implémentés (`ml/train_static_loso_v7.py`).
  Le LOSO donne la mesure honnête inter-conditions : 87,0 % vidéo en évaluant
  `session_001`, 82,6 % en évaluant `session_002_outdoor` (top-3 100 %),
  environ dix points sous `Data_val`. Ensemble et TTA : aucun gain de top-1
  (résultat négatif documenté), léger gain de calibration à recycler au
  levier n° 7. `T ↔ F` est systématique dans toutes les directions : cible
  prioritaire du levier n° 3. Rapport :
  `reports/static_loso_v7_ensemble_tta/REPORT.md`.
- 2026-07-15 — leviers 3 et 4 implémentés (`ml/train_static_geo_v8.py`,
  factoriel 2×2). Les features géométriques donnent +4,3 points de top-1
  vidéo LOSO moyen mais reculent sur `Data_val` (morphologie du signant dans
  les distances absolues) ; le levier 4 seul est négatif ; `geo_right_hand`
  domine `base` partout sans recul. Sélection automatique au critère LOSO :
  `geo` (ONNX exporté, 172 Ko) ; recommandation pratique : `geo_right_hand`,
  à départager par `session_003`. Nouveau levier 3 bis (ratios de distances).
  Rapport : `reports/static_geo_v8_features_handedness/REPORT.md`.
- 2026-07-15 — leviers 5, 6 et 7 implémentés (V9, V10, V11). Levier 5 :
  question fermée, les frames supplémentaires d'une même vidéo sont
  redondantes ; `georh_all_aug2` gagnante formelle. Levier 6 : renversement du
  verdict V6, le synthétique léger apporte +2,2 points de top-1 vidéo LOSO
  avec les nouvelles features ; le 100 % `Data_val` est écarté (contamination
  générateur possible). Levier 7 : température de calibration 3,44
  transférable entre conditions (livrable), mais cible faux positifs < 5 %
  inatteignable avec les négatifs bruités actuels et classe `UNKNOWN`
  entraînée abandonnée. Rapports : `reports/static_budget_v9_frames/`,
  `reports/static_synthetic_v10_filtered/`,
  `reports/static_reject_v11_calibration/`.
- 2026-07-25 — V14 (`ml/train_static_signers_v14.py`) : le signataire B rejoint
  l'entraînement avec son accord, le projet perd son unique personne tenue à
  l'écart. Protocole standard : validation croisée *leave-one-subject-out* pour
  estimer, réentraînement sur tout pour déployer. Plis 95,7 % (B tenu à
  l'écart, 2 sessions au train) et 84,8 % (A tenu à l'écart, 1 seule session) →
  **estimation inter-signataires 90,2 %**. Le premier pli reproduit exactement
  la V12/V13, ce qui valide le pipeline. Modèle déployé réentraîné sur les
  trois sessions (39 852 exemples), parité ONNX 7,2 × 10⁻⁷. `R ↔ U` désormais
  présente dans les deux sens : confusion la plus robuste, cible RGB. Coût
  assumé : plus aucun signataire vierge pour les futures sélections.
  Rapport : `reports/static_signers_v14/REPORT.md`.
- 2026-12-23 — V15 (`apps/web/scripts/evaluate-inference.mjs`) : aucun
  réentraînement, correction de l'entrée du modèle dans le navigateur. Les
  coordonnées MediaPipe dépendent du format de l'image ; une webcam 16:9
  montrait une main 3,2 fois plus étroite qu'à l'entraînement. Proportions
  réelles rétablies, puis étirement constant de 4/3 : 67,8 → 82,2 % sur les
  photos d'une troisième personne, 63,7 → 98,8 % sur les captures externes.
  Étirement choisi sur ces mêmes sources, donc chiffres un peu optimistes.
  Moyenne avec le miroir : aucun gain fiable. onnxruntime-web remplacé par
  `mlp.js`, écart 3,0 × 10⁻⁷. Rapport : `reports/web_inference_v15/REPORT.md`.
- 2026-12-23 — V16 (`apps/web/src/recognition/motion.js`) : la caméra vérifie
  J, P et Z. Aucun réseau : 16 prises d'une seule personne ne suffisent pas, le
  geste est lu par règles (rotation depuis un Y, bascule depuis un K, trois
  traits qui descendent). Réglé sur le signataire A (16/16), testé sur les clips
  du signataire B jamais exploités : 9/9, et 0 fausse alerte sur 225 essais.
  Petit échantillon. Le P de la main 3D part désormais d'un K dressé. Rapport :
  `reports/motion_letters_v16/REPORT.md`.
