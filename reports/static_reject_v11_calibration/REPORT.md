# V11 — calibration par température et rejet `unknown` (levier 7)

La V11 exploite les données déjà enregistrées pour préparer le rejet
d'inconnu exigé avant toute intégration caméra. Les négatifs sont extraits
des archives existantes : frames de transition à fort mouvement des lettres
statiques (au-dessus du percentile 60 de mouvement parmi les frames non
stables) et segments exclus du `training_mask` des lettres dynamiques `J/P/Z`
(retours, repositionnements). Cela donne 315 négatifs pour `session_001` et
323 pour `session_002_outdoor`. **Ces négatifs sont bruités** : une frame de
transition adjacente à la pose tenue ressemble légitimement à la lettre.

Modèle lettres : configuration gagnante V9 (`geo_right_hand`, toutes les
frames stables, 2 augmentations). Protocole anti-fuite : la température de
chaque direction LOSO est ajustée sur la session tenue à l'écart de **l'autre**
direction, puis appliquée ici. Configuration :
`ml/configs/static_reject_v11_calibration.json`.

## Calibration : succès net et transférable

| Direction | T ajustée | NLL brut → croisé (oracle) | ECE brut → croisé |
|---|---:|---|---|
| éval `session_001` | 3,497 | 1,342 → **0,550** (0,550) | 0,124 → **0,053** |
| éval `session_002_outdoor` | 3,389 | 1,895 → **0,844** (0,843) | 0,179 → **0,033** |

Le MLP est fortement surconfiant (T ≈ 3,4). Les deux températures sont
quasiment identiques et la température croisée atteint l'oracle à 0,001
près : **la calibration se transfère parfaitement entre conditions**. La
température recommandée pour le déploiement est **3,443** (moyenne des deux),
à répliquer à l'inférence après le softmax.

## Rejet par seuil : la cible de 5 % n'est pas atteinte

![Compromis de rejet](rejection-tradeoff.png)

Aucun seuil ≤ 0,95 ne fait passer les faux positifs sous les 5 % du critère
`ROAD.md` sur les deux directions à la fois. À 0,95 : la direction extérieure
atteint 0,9 % de négatifs acceptés mais ne couvre plus que 14,5 % des frames
lettres ; la direction intérieure garde 25,1 % de négatifs acceptés. À un
point de fonctionnement raisonnable (0,90) : 65 %/35 % de couverture,
93 %/89 % de précision sur les frames acceptées, mais 33 %/22 % de négatifs
acceptés.

Deux lectures honnêtes :

1. une partie de ces « faux positifs » n'en sont pas : les frames de
   transition proches de la pose tenue montrent réellement la lettre ;
2. le rejet mono-frame est le mauvais mode opératoire. Toutes les expériences
   V7-V10 montrent que l'agrégation temporelle est le meilleur stabilisateur ;
   le rejet en production devra combiner confiance calibrée **et** stabilité
   de la prédiction sur une fenêtre de frames (déjà prévu dans la vision ML).

## Classe `UNKNOWN` entraînée : résultat négatif

| Direction | Top-1 vidéo lettres | Frames lettres → unknown | Négatifs rejetés |
|---|---:|---:|---:|
| éval `session_001` | 82,6 % (−4,4 pts) | 4,1 % | 49,2 % |
| éval `session_002_outdoor` | 78,3 % (−8,7 pts) | 11,5 % | 67,8 % |

La 24ᵉ classe entraînée sur les négatifs des sessions de train rejette moins
bien que le seuil tout en dégradant nettement les lettres. Avec des négatifs
aussi proches des poses réelles et aussi peu variés, la frontière apprise
mord sur les lettres. **Variante non retenue.**

## Verdict

- **Livrable solide : la température de calibration (3,44)**, transférable
  entre conditions, qui rend la confiance exploitable pour l'interface et le
  futur rejet. À intégrer dans l'export du modèle retenu.
- Le critère « faux positifs < 5 % » de `ROAD.md` n'est **pas atteignable avec
  les négatifs actuels** : il faut la session dédiée `unknown/no_hand` et
  gestes imparfaits (prochaine action n° 1) avec des poses hors vocabulaire
  franches, et une évaluation du rejet sur fenêtre temporelle plutôt que par
  frame isolée.
- La classe `UNKNOWN` entraînée est abandonnée dans sa forme actuelle.

## Limites

638 négatifs bruités issus de deux sessions du même signant ; aucun geste
hors vocabulaire délibéré, aucun `no_hand` (géré en amont par MediaPipe).
Les taux d'acceptation des négatifs surestiment probablement les faux
positifs réels, et les couvertures mono-frame sous-estiment l'expérience
réelle après lissage temporel.
