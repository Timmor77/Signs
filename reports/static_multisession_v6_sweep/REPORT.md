# V6 statique — deux sessions réelles et budget adaptatif

La V6 entraîne le même MLP landmarks sur `session_001` et
`session_002_outdoor`. `Data_val` reste exclu du train et sert uniquement de
jeu de développement externe. `J`, `P` et `Z` restent réservées au modèle
temporel.

## Recherche du budget de frames

Les expériences utilisent huit augmentations géométriques par frame réelle et
la même graine. Les frames sont choisies par diversité de pose, jamais comme un
bloc de frames voisines.

| Stratégie | Exemples train | Temps | Top-1 | Macro-F1 | Top-3 |
|---|---:|---:|---:|---:|---:|
| 64 par session | 26 496 | 137,3 s | 91,3 % | 0,884 | 100 % |
| 96 par session | 38 790 | 135,5 s | **95,7 %** | **0,942** | 100 % |
| plafond 128 | 48 834 | 206,5 s | **95,7 %** | **0,942** | 100 % |
| **adaptatif 35 %** | **27 864** | **98,4 s** | **95,7 %** | **0,942** | **100 %** |
| adaptatif + synthétique léger | 28 243 | 99,6 s | 91,3 % | 0,884 | 100 % |

![Comparaison des stratégies](strategy-comparison.png)

La règle retenue sélectionne 35 % des frames stables de chaque vidéo, avec un
minimum de 64 et un plafond de 160. Elle exploite donc davantage les vidéos
longues (`T` extérieur : 116 frames, `F` : 89), sans laisser leur durée dominer
le dataset. Elle utilise 3 096 vraies frames, puis 27 864 exemples après
augmentation.

Le palier 128 n'améliore aucun score principal et coûte 52 % de temps de plus
que le palier 96. Le synthétique léger ajoute une erreur `O → C` et n'est pas
retenu pour le chemin landmarks V6.

## Meilleur modèle

- top-1 : **95,7 % (22/23)** ;
- macro-F1 : **0,942** ;
- top-3 : **100 % (23/23)** ;
- seule erreur : `F → T`, avec `F` au rang 2 ;
- ONNX : 146,98 Ko ;
- parité : écart maximal 8,34 × 10⁻⁷, labels identiques ;
- latence CPU locale : 0,078 ms p50, 0,112 ms p95.

## Limites

`Data_val` ne contient qu'une image par classe et a déjà été consulté pendant
les itérations précédentes : c'est un jeu de développement, pas un test final.
La V6 reste un modèle mono-signant. Une troisième session jamais consultée et
une évaluation multi-signants restent nécessaires.
