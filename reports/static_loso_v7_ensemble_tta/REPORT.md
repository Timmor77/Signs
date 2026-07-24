# V7 — protocole LOSO inter-sessions, ensemble multi-graines et TTA

La V7 ne cherche pas d'abord un meilleur score : elle installe la métrique de
sélection qui manquait. `Data_val` (23 images, une par classe, consultées
depuis la V1) ne peut plus départager deux variantes proches. Le protocole
**leave-one-session-out** entraîne sur une session réelle et évalue sur
l'autre, par frame et par vidéo-lettre, puis inverse. Il compare quatre
variantes : MLP seul, MLP + TTA (rotations ±5°/±10°), ensemble de 5 graines,
ensemble + TTA.

Chaque membre d'ensemble varie à la fois la graine d'augmentation et
l'initialisation du MLP ; le membre 0 reprend exactement les graines V6, donc
la variante `single` prolonge la lignée V6. La sélection de frames reste la
règle adaptative V6 (35 % des frames stables, minimum 64, plafond 160), avec
8 augmentations `robust_v2`. Configuration :
`ml/configs/static_loso_v7_ensemble_tta.json`.

## Résultats LOSO (métrique de sélection)

| Direction | Variante | Top-1 vidéo | Macro-F1 | Top-3 | Top-1 frame | Macro-F1 frame |
|---|---|---:|---:|---:|---:|---:|
| train extérieur → éval `session_001` | single | **87,0 %** | 0,833 | 100 % | **84,1 %** | 0,831 |
| | single_tta | 87,0 % | 0,833 | 100 % | 83,9 % | 0,829 |
| | ensemble5 | 87,0 % | 0,833 | 100 % | 82,3 % | 0,812 |
| | ensemble5_tta | 87,0 % | 0,833 | 100 % | 82,3 % | 0,813 |
| train intérieur → éval `session_002_outdoor` | single | **82,6 %** | 0,768 | 100 % | **78,0 %** | 0,782 |
| | single_tta | 82,6 % | 0,768 | 100 % | 78,0 % | 0,782 |
| | ensemble5 | 82,6 % | 0,768 | 100 % | 77,4 % | 0,779 |
| | ensemble5_tta | 78,3 % | 0,717 | 100 % | 77,4 % | 0,778 |

![Comparaison LOSO](loso-comparison.png)

Erreurs vidéo de la variante `single` :

- éval `session_001` : `K → V`, `T → F`, `X → V` (vraie lettre au rang 2-3) ;
- éval `session_002_outdoor` : `G → L`, `K → D`, `R → U`, `T → F` (toutes au
  rang 2).

## Lectures principales

1. **Le score inter-conditions réel est 82,6–87,0 %, pas 95,7 %.** Les 95,7 %
   de `Data_val` mesurent un modèle entraîné sur les deux conditions ; dès que
   la condition d'évaluation n'est pas vue au train, le top-1 perd environ dix
   points. C'est la mesure honnête de généralisation mono-signant
   inter-conditions, sur 23 vidéos et 3 000 à 4 000 frames par direction.
2. **Résultat négatif : ni l'ensemble ni la TTA n'améliorent le top-1.** Au
   niveau vidéo, l'agrégation des frames (moyenne des probabilités sur toute
   la vidéo) fournit déjà le lissage que l'ensemble promettait ; au niveau
   frame, l'ensemble est même légèrement inférieur au modèle seul, et
   `ensemble5_tta` perd une vidéo (`X → L`) sur la direction extérieure.
   L'hypothèse « frontière instable » du diagnostic `F → T` est donc corrigée
   par l'agrégation temporelle, pas par la multiplication des modèles.
3. **`T ↔ F` est systématique.** La paire apparaît dans les deux directions
   LOSO et sur `Data_val`. Ce n'est pas un artefact du petit jeu externe :
   c'est la cible prioritaire des features géométriques pouce/index
   (levier n° 3 de `CLAUDE_IMPROVEMENTS.md`).
4. **Bénéfice résiduel de l'ensemble : la calibration.** Sur `Data_val`,
   l'erreur `F → T` passe d'une confiance de 0,90 (`single`) à 0,67
   (`ensemble5_tta`). Aucune variante ne corrige l'erreur, mais l'ensemble la
   rend détectable par un futur seuil de rejet. À réévaluer proprement au
   moment du levier calibration/`unknown` (n° 7).
5. **Toutes les erreurs gardent la vraie lettre au rang 2-3** : top-3 à 100 %
   partout. Une interface pédagogique qui propose trois candidats reste fiable
   même inter-conditions.

## Référence secondaire `Data_val` (saturée, non décisionnelle)

Entraîné sur les deux sessions, chaque variante obtient 95,7 % (22/23),
macro-F1 0,942, top-3 100 %, seule erreur `F → T` — identique à V6. Les
membres d'ensemble supplémentaires ne changent aucune prédiction de ce jeu.

## Verdict et coûts

- Variante retenue : **`single`** (critère : top-1 vidéo LOSO moyen, puis
  macro-F1 frame). L'ensemble multiplie le temps d'entraînement par ~5
  (131 s contre 32 s par direction) et la latence d'inférence par ~25 avec la
  TTA (pipeline sklearn : 12,9 ms p50, 15,2 ms p95 pour 5 modèles × 5 angles)
  sans gain de reconnaissance.
- Le protocole LOSO devient la métrique de sélection obligatoire des
  prochaines expériences ; `Data_val` reste une référence secondaire et la
  future `session_003` le test final fermé.
- Les 5 membres entraînés sur les deux sessions sont dans
  `models/trained/static_loso_v7/` pour les recherches de calibration ; aucun
  export ONNX n'est produit puisque la variante retenue reste le MLP V6.

## Limites

Deux sessions ne donnent que deux directions LOSO : l'écart entre 87,0 % et
82,6 % reflète aussi la difficulté propre de chaque condition. Le protocole
gagnera en précision à chaque nouvelle session. Tous les chiffres restent
mono-signants et ne disent rien de la généralisation à d'autres personnes.
