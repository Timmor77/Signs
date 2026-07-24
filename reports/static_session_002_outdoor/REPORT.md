# Évaluation statique — session_002_outdoor

Cette session réelle a été filmée en extérieur avec un fond et une lumière
différents de `session_001`. Elle n'entre dans aucun entraînement présenté ici.
L'unité statistique est la vidéo-lettre : 64 frames stables et diverses sont
agrégées en une seule distribution de probabilités par lettre statique.

Cette mesure a été réalisée avant l'expérience V6. La session a ensuite été
explicitement intégrée au train V6 ; les scores ci-dessous restent un historique
valide, mais ne constituent plus une évaluation tenue à l'écart du modèle V6.

## Résultats

| Modèle | Top-1 | Macro-F1 | Top-3 | ECE-5 |
|---|---:|---:|---:|---:|
| V2 réel uniquement | 82,6 % (19/23) | 0,775 | 100 % | 0,059 |
| V4 synthétique R/T | 78,3 % (18/23) | 0,717 | 100 % | 0,088 |
| **V5 synthétique équilibrée** | **87,0 % (20/23)** | **0,826** | **100 %** | 0,060 |

![Comparaison des modèles](model-comparison.png)

La V5 est la meilleure sur cette nouvelle condition réelle. Elle corrige
notamment `V`, `X` et `Y`, ce qui montre que le synthétique apporte un signal
utile malgré les résultats instables de l'ancien diagnostic à une image par
classe. Ses erreurs restantes sont `K → D`, `R → U` et `T → F`; la vraie lettre
est seconde dans les trois cas.

## Limites

- une seule personne et une seule session extérieure ;
- seulement 23 unités d'évaluation statiques ;
- la session est désormais consultée et devient un jeu de développement tenu à
  l'écart, pas un test final vierge ;
- les augmentations RGB dérivées sont quarantinées et n'ont pas été utilisées ;
- `J/P/Z` sont réservées à l'évaluation temporelle.

Les probabilités complètes sont dans `predictions.csv`, les métriques dans
`metrics.json` et la parité ONNX est vérifiée sur toutes les frames retenues.
