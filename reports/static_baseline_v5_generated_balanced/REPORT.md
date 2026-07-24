# Baseline statique V5 — synthétique équilibré et tracé

Cette expérience reprend la V2 et ajoute les images synthétiques tracées dans
le manifeste. Aucune image de `Data_val` n'est directement utilisée au train.

## Composition

- session réelle : 1472 frames, 30912 exemples augmentés ;
- `F` synthétique : 5 images, 270 exemples ;
- `R` synthétique : 16 images, 272 exemples ;
- `T` synthétique : 9 images, 270 exemples ;
- `V` synthétique : 15 images, 270 exemples ;
- `X` synthétique : 9 images, 270 exemples ;
- `Y` synthétique : 16 images, 272 exemples ;
- générateurs : chatgpt: 18, gemini: 52 ;
- total : 32536 exemples d'entraînement.

## Résultats

| Mesure MLP | V2 | V5 |
|---|---:|---:|
| Top-1 complet 23 | 69.6% | 82.6% |
| Top-3 complet 23 | 91.3% | 100.0% |
| Top-1 propre hors classes générées (17) | 88.2% | 82.4% |

![Comparaison V2/V5](v2-current-comparison.png)

Les résultats `F`, `R`, `T`, `V`, `X`, `Y` sont affichés uniquement comme diagnostic,
car les générations ont pu être créées depuis des captures de validation :

- `F` → `T`, confiance 77.7%, rang vrai 2.
- `R` → `R`, confiance 100.0%, rang vrai 1.
- `T` → `T`, confiance 73.8%, rang vrai 1.
- `V` → `V`, confiance 100.0%, rang vrai 1.
- `X` → `X`, confiance 100.0%, rang vrai 1.
- `Y` → `Y`, confiance 100.0%, rang vrai 1.

Le score principal est donc le sous-ensemble de 17 lettres n'ayant
reçu aucune donnée synthétique. Le gain sur les classes générées devra être
confirmé avec une nouvelle vidéo indépendante.

## Déploiement

- ONNX : 146.98 Ko ;
- parité : écart maximal 1.51e-06, labels identiques `True` ;
- latence CPU locale p95 : 0.171 ms.
