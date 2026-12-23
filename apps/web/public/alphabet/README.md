# Photos de référence de l'alphabet LSF

`a.jpg` à `z.jpg` : une photo par lettre, 200 × 150 pixels environ.

- **Source** : Wikimedia Commons, [Category:French manual alphabet](https://commons.wikimedia.org/wiki/Category:French_manual_alphabet), fichiers `LSF LettreA.jpg` à `LSF LettreZ.jpg`.
- **Auteur** : Clairette.
- **Licence** : CC BY-SA (2.0 FR / 3.0) et GFDL. Le crédit s'affiche à côté de chaque photo dans l'application.

## À quoi elles servent

1. Second avis sur la fiche d'une lettre et dans les leçons, à côté de la main 3D.
2. Repli si le navigateur ne sait pas afficher la 3D (WebGL absent).
3. Référence des poses 3D (`src/hand/poses.js`).
4. Contrôle indépendant de la reconnaissance : une troisième personne, jamais vue
   à l'entraînement. `python -m ml.extract_reference_hands` en extrait les points.

Attention en cherchant d'autres images : beaucoup de tableaux en ligne montrent
l'alphabet américain (ASL). G, H, J, M, N, T et X y sont différents.
