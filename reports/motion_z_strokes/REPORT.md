# Z — vérifier la forme de l'index pendant chacun des trois traits

Le lecteur V16 pouvait valider un Z dessiné avec le poing après avoir tenu
l'index dressé : la proportion d'images avec l'index tendu était mesurée sur
toute la fenêtre de 4 s, pas pendant les traits. Le correctif conserve les
seuils géométriques de V16 et exige qu'au moins la moitié de l'avance
horizontale de **chaque trait** soit effectuée index tendu. Le déplacement
entre une image index tendu et une image index replié compte pour moitié.

## Comparaison synthétique (29 décembre 2026)

Même classifieur livré avec le site, mêmes points de main 3D, même lecteur
public MotionReader.push, référence `af277b6e633c85efdc0b9d0cddd0dfc3a8b4d853`.
Variations : deux mains, 16/33/66/100 ms entre images, trois vitesses,
quatre durées de pose initiale, trois échelles et formats d'image,
bruit déterministe sur les points 2D. Le script introduit aussi des pertes
d'images ou de forme de l'index pendant un quart de trait.

| Cas | V16 | Correctif |
| --- | ---: | ---: |
| Z correct (reconnus) | 1503 / 1728 | 1503 / 1728 |
| Z avec interruption brève de la forme (reconnus) | 360 / 432 | 360 / 432 |
| Z avec images manquantes (reconnus) | 360 / 432 | 360 / 432 |
| Trajet entier au poing après pose (fausses validations) | 354 / 864 | 0 / 864 |
| Un seul trait entier au poing (fausses validations) | 378 / 432 | 0 / 432 |

Aucune perte ni retard de validation dans les variantes positives reconnues.
Les combinaisons synthétiques ne sont pas des personnes ni des prises
indépendantes ; elles ne mesurent pas la précision en conditions réelles.
Les séquences privées des signataires A et B ne sont pas disponibles ici :
les mesures de V16 ne sont pas mises à jour.

## Reproduire

Depuis `apps/web` :

```bash
node --test tests/motion.test.mjs
git show af277b6e633c85efdc0b9d0cddd0dfc3a8b4d853:apps/web/src/recognition/motion.js > src/recognition/motion.baseline.js
node scripts/evaluate-z-synthetic.mjs ../src/recognition/motion.baseline.js
rm src/recognition/motion.baseline.js
```

Avec les séquences locales, relancer également
`node apps/web/scripts/evaluate-motion.mjs Data/features/motion_sequences.json`
depuis la racine (sans `--write` pour préserver la mesure historique).
