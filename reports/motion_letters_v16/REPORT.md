# V16 — la caméra vérifie J, P et Z

Jusqu'ici, la caméra lisait les 23 lettres immobiles et passait les trois lettres
en mouvement. Le réseau V14 est inchangé : la V16 ajoute une lecture du geste.

## Pourquoi pas un réseau temporel

Il existe 16 prises découpées de J, P et Z, toutes de la même personne. Un réseau
apprendrait ces prises par cœur, et rien ne permettrait de s'en apercevoir. Chaque
lettre se décrit en revanche en une phrase, que `motion.js` vérifie sur les
dernières secondes :

| Lettre | Départ | Geste | Seuil |
| --- | --- | --- | --- |
| J | forme du Y | la main pivote | 80° dans l'espace, ou 48° dans l'image auriculaire vers le haut, en 1,5 s |
| P | forme du K, index levé | la main bascule vers le sol | index à plus de 125° de la verticale et main inclinée de 70°, en 1,5 s |
| Z | index seul tendu | trois traits horizontaux alternés qui descendent | chaque trait ≥ 0,7 paume et ≥ 40 % du plus long, en 4 s |

Le geste donne aussi une étape en cours, affichée à l'élève (« Diagonale :
redescendez vers la gauche »).

## Mesure

Les seuils ont été réglés sur le signataire A uniquement. Le signataire B n'avait
jamais servi pour ces lettres : ses clips J, P et Z n'étaient pas exploités. Leurs
bornes ont été relevées sur la planche vidéo, sans regarder la sortie du lecteur.

| Session | Prises validées | Fausses alertes |
| --- | --: | --: |
| A, intérieur (réglage) | 7 / 7 | 0 / 75 |
| A, extérieur (réglage) | 9 / 9 | 0 / 75 |
| **B (test)** | **9 / 9** | **0 / 75** |

Une fausse alerte est une vidéo d'une autre lettre pendant laquelle J, P ou Z est
validé : 25 autres vidéos par session, contre chacune des trois lettres.

Les prises restent toutes validées à 15 et 10 images par seconde, deux fois plus
lentes, 1,5 fois plus rapides, et en miroir pour simuler une main gauche (J et P).

## Honnêteté

- **9 prises d'une seule personne** : 9 / 9 est compatible avec un vrai taux de
  réussite de 72 % (borne basse à 95 %). C'est encourageant, pas une garantie.
- Le signataire B est un proche du signataire A et a pu apprendre son style.
- Après ce premier passage sur B, le P a été resserré deux fois : fenêtre ramenée
  de 2,5 à 1,5 s, et bascule de toute la main exigée. Les deux défauts venaient de
  tests sur la main 3D (un K puis un poing fermé validait un P), pas des résultats
  de B, qui n'ont pas changé.
- Un K, un U ou un V suivi aussitôt d'un Q valide un P : la fin est la même.
- La caméra n'est consultée que pour la lettre demandée. Elle ne cherche pas J, P
  ou Z au milieu d'un mot épelé librement.

## La main 3D

Le P montré à l'élève partait d'une main déjà horizontale, alors que toutes les
prises filmées partent d'un K dressé. Il part maintenant du K. Les trois gestes de
la main 3D sont validés par le lecteur (`tests/motion.test.mjs`).

## Reproduire

Les points de la main sont privés. Avec les données locales :

```bash
uv run --group ml python -m ml.export_motion_sequences
node apps/web/scripts/evaluate-motion.mjs Data/features/motion_sequences.json --write
```
