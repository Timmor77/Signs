# Baseline statique V4 — apport synthétique R/T

La V4 reprend exactement la V2 et ajoute 16 images Gemini de `R` et une de
`T`. Aucune image de `Data_val` n'est directement utilisée au train.

## Composition

- session réelle : 1472 frames, 30912 exemples augmentés ;
- `R` synthétique : 16 images, 272 exemples ;
- `T` synthétique : 1 image, 257 exemples ;
- total : 31441 exemples d'entraînement.

## Résultats

| Mesure MLP | V2 | V4 |
|---|---:|---:|
| Top-1 complet 23 | 69.6% | 82.6% |
| Top-3 complet 23 | 91.3% | 95.7% |
| Top-1 propre hors R/T | 76.2% | 81.0% |

![Comparaison V2/V4](v2-v4-comparison.png)

Les résultats `R/T` sont affichés uniquement comme diagnostic, car les images
Gemini ont pu être créées depuis les captures de validation :

- `R` → `R`, confiance 100.0%, rang vrai 1.
- `T` → `T`, confiance 100.0%, rang vrai 1.

Le score principal est donc le sous-ensemble de 21 lettres excluant `R/T`.
Aucune amélioration ne doit être revendiquée sur ces deux lettres avant une
nouvelle vidéo indépendante.

## Déploiement

- ONNX : 146.98 Ko ;
- parité : écart maximal 4.17e-07, labels identiques `True` ;
- latence CPU locale p95 : 0.142 ms.
