# Attributions & licences des ressources tierces

Ce projet intègre des ressources externes sous licences ouvertes. Cette page
en tient le registre. Vérifiez toujours la page de description d'origine : elle
prime sur ce résumé.

> Le projet lui-même est publié sous la **GNU Affero General Public License
> v3.0** (voir [LICENSE](LICENSE)). Les ressources listées ici **ne sont pas**
> couvertes par cette licence : ce sont des œuvres distinctes, simplement
> agrégées au projet, et elles restent régies par leurs propres conditions.
> Notamment, les illustrations en CC BY-SA ne deviennent pas AGPL du fait
> d'être distribuées avec ce code, et leur partage à l'identique continue de
> s'appliquer à elles seules.

## Illustrations de l'alphabet LSF

- **Fichiers** : `apps/web/public/alphabet/a.jpg` … `z.jpg` (26 images).
- **Source** : Wikimedia Commons — [Category:French manual alphabet](https://commons.wikimedia.org/wiki/Category:French_manual_alphabet)
  (fichiers `LSF LettreA.jpg` … `LSF LettreZ.jpg`).
- **Auteur** : Utilisatrice **Clairette** (Wikimedia Commons).
- **Licence** : **Creative Commons Attribution-ShareAlike** (CC BY-SA 2.0 FR /
  3.0) et GFDL 1.2+.
- **Obligations** : créditer l'auteur et conserver le partage à l'identique
  (share-alike) pour toute œuvre dérivée de ces images. Le crédit s'affiche
  dans l'application à côté de chaque photo et dans la page « À propos ».
- **Dérivés** : les poses des mains 3D (`apps/web/src/hand/poses.js`), les
  illustrations qui en sont tirées (`apps/web/public/illustrations/`),
  l'aperçu de lien (`apps/web/public/og-image.jpg`) et les
  points de repère `apps/web/tests/fixtures/reference-hands.json` ont été
  établis à partir de ces photos. Le crédit et le partage à l'identique
  s'appliquent aussi à eux.

Une planche d'ensemble de l'alphabet est également disponible en **domaine
public** ([File:Alphabet LSF.gif](https://commons.wikimedia.org/wiki/File:Alphabet_LSF.gif))
si une image sans contrainte d'attribution est préférée.

## Détection de la main

- **MediaPipe Hand Landmarker** (Google) — modèle `hand_landmarker.task` et
  bibliothèque `@mediapipe/tasks-vision`. Licence **Apache 2.0**. Le binaire
  n'est pas versionné : il est téléchargé/copié par
  `apps/web/scripts/prepare-assets.mjs`.

## Modèle de reconnaissance des lettres

- Réseau entraîné spécifiquement pour ce projet (scikit-learn → ONNX). Voir
  [README.md](README.md) et [EXPERIMENTS.md](EXPERIMENTS.md).
  Les poids du modèle sont couverts par l'AGPL comme le reste du code.
- Les captures d'entraînement, les features extraites et les manifestes de
  session **ne sont pas redistribués** et ne sont concédés par aucune licence
  ici. Aucun droit n'est accordé sur l'image des personnes filmées : les
  signataires ont consenti à l'entraînement et à la publication des poids
  dérivés, pas à la diffusion des enregistrements bruts.

## Ressources écartées (non intégrées)

Pour garder le projet publiable, les ressources suivantes ont été **volontairement
non utilisées** :

- Illustrations LSF des Médiathèques de Châlons-en-Champagne — **CC BY-NC-SA**
  (usage non commercial).
- Corpus vidéo Rosetta-LSF, MOCAP1, 40-brèves — **CC BY-NC** (recherche).

## Polices

- **Bricolage Grotesque** (Mathieu Triay) — **SIL Open Font License 1.1**. Servie
  par le site lui-même (paquet `@fontsource-variable/bricolage-grotesque`) : aucune
  requête vers Google Fonts.

## Couleurs

- La palette bleu nuit, turquoise et jaune s'inspire du drapeau sourd créé par
  l'artiste **Arnaud Balard**. Le drapeau lui-même n'est pas reproduit.
