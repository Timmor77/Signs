# Modèle statique mixte local — V3

Ce modèle inclut les 23 captures externes statiques dans son entraînement, à la
demande explicite de l'utilisateur. `J`, `P` et `Z` restent exclus car une image
ne contient pas leur mouvement.

- session personnelle : 1472 exemples réels,
  30912 après augmentation ;
- captures externes : 23 exemples réels,
  5911 après suréchantillonnage et augmentation ;
- total : 36823 exemples d'entraînement ;
- ONNX : 146.98 Ko ;
- latence CPU locale p95 : 0.213 ms.

![Composition du train](training-source-balance.png)

La reconstruction des 23 captures externes vaut 100.0%, mais ce
n'est **pas une accuracy d'évaluation** : ces mêmes exemples sont dans le train.
Le modèle et les images restent locaux et non publiables tant que la licence de
la vidéo externe n'est pas clarifiée. Une nouvelle vidéo indépendante est
obligatoire pour mesurer un score utile.
