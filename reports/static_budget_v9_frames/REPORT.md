# V9 — budget de frames réelles sous LOSO (levier 5)

Le sweep V6 semblait montrer que le budget de frames saturait, mais il était
mesuré sur les 23 images de `Data_val`. La V9 rejoue la question avec la
métrique LOSO : sélection adaptative 35 % (min 64, plafond 160) avec
8 augmentations contre **toutes** les frames stables avec 2 ou 4
augmentations, croisée avec les deux configurations de features de la V8
(`base` et `geo_right_hand`). Configuration :
`ml/configs/static_budget_v9_frames.json`.

## Résultats LOSO (top-1 vidéo / top-1 frame)

| Variante | éval `session_001` | éval `session_002_outdoor` | Moyenne vidéo |
|---|---:|---:|---:|
| base, adaptatif 35 % × 8 | 87,0 % / 84,1 % | 82,6 % / 78,0 % | 84,8 % |
| base, toutes × 2 | 78,3 % / 81,3 % | 82,6 % / 76,3 % | 80,4 % |
| base, toutes × 4 | 87,0 % / 84,1 % | 78,3 % / 74,8 % | 82,6 % |
| georh, adaptatif 35 % × 8 | 87,0 % / 83,8 % | 87,0 % / 79,2 % | **87,0 %** |
| **georh, toutes × 2** | 87,0 % / **85,3 %** | 87,0 % / 77,5 % | **87,0 %** |
| georh, toutes × 4 | 87,0 % / 82,5 % | 87,0 % / 77,7 % | **87,0 %** |

![Comparaison des variantes](variant-comparison.png)

Sur `Data_val` (référence secondaire saturée), toutes les variantes
`geo_right_hand` restent à 95,7 % ; `base_all_aug2` recule à 91,3 %.

## Lectures

1. **Résultat principal : les 65 % de frames stables restantes n'apportent
   rien.** Avec les features `geo_right_hand`, le top-1 vidéo est identique
   (87,0 %/87,0 %) pour les trois budgets. La saturation observée en V6
   n'était donc pas un artefact de `Data_val` : les frames supplémentaires
   d'une même vidéo sont redondantes avec celles que la sélection par
   diversité retient déjà.
2. **Avec les features `base`, tout prendre est même nocif** (78,3 % apparaît
   dans chaque direction). Sans les features géométriques, le modèle est plus
   sensible au déséquilibre induit par les vidéos longues ; la sélection
   adaptative sert aussi de garde-fou.
3. La variante retenue au tie-break (macro-F1 frame moyen) est
   **`georh_all_aug2`** : mêmes scores vidéo, meilleur niveau frame sur
   `session_001` (85,3 %) et l'entraînement le plus rapide (12,6-17,5 s,
   21 345 exemples contre 27 864 pour l'adaptatif × 8). L'écart avec
   `georh_adaptive35_aug8` est cependant dans le bruit : une vidéo près.
4. Ce résultat renforce la conclusion du plan : le plafond actuel vient de la
   diversité des conditions et des signants, pas du volume de frames de deux
   sessions.

## Verdict

Levier 5 : **neutre, question fermée.** La configuration `georh_all_aug2`
(toutes les frames stables, 2 augmentations, features géométriques, main
canonique) devient la base des expériences V10 et V11 en tant que gagnante
formelle du critère, tout en restant interchangeable avec l'adaptatif V6.

## Limites

Deux directions LOSO ; les écarts d'une vidéo (4,3 points) ne sont pas
significatifs individuellement. Les conclusions portent sur le volume de
frames intra-vidéo, pas sur l'ajout de nouvelles sessions, qui reste l'axe de
progression attendu.
