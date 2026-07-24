# Illustrations de l'alphabet LSF (optionnelles)

Les fiches lettres du parcours affichent par défaut une plaque typographique.
Pour montrer une **vraie photo** de chaque configuration de main, déposez ici les
26 images de l'alphabet, puis activez-les.

## Ressources libres recommandées

### 1. Set photo par lettre — Wikimedia Commons (CC BY-SA) ✅ recommandé
- Catégorie : **Category:French manual alphabet**
  https://commons.wikimedia.org/wiki/Category:French_manual_alphabet
- Fichiers `LSF LettreA.jpg` … `LSF LettreZ.jpg` (JPG ~200×150), une image par lettre.
- Auteur : **User:Clairette**. Licence : **CC BY-SA** (2.0 FR / 3.0) + GFDL.
- Obligations : créditer l'auteur et conserver le partage à l'identique.
  Le crédit s'affiche automatiquement sous chaque fiche (voir
  `ALPHABET_IMAGE_CREDIT` dans `src/content/curriculum.js`).

### 2. Planche d'ensemble — Wikimedia Commons (Domaine public)
- `File:Alphabet LSF.gif`
  https://commons.wikimedia.org/wiki/File:Alphabet_LSF.gif
- Une seule image montrant tout l'alphabet. **Domaine public** : aucune
  contrainte. Pratique pour une page « aperçu » ou le dictionnaire.

### À éviter pour un projet publiable
- Set de Châlons-en-Champagne (Delarue & Michel) : **CC BY-NC-SA** — usage non
  commercial seulement.
- Datasets vidéo (Rosetta-LSF, MOCAP1, 40-brèves) : **CC BY-NC** — réservés à la
  recherche, pas à l'illustration de l'UI.

## Installation

1. Téléchargez les 26 images depuis la catégorie Wikimedia ci-dessus.
2. Renommez-les en minuscules : `a.jpg`, `b.jpg`, … `z.jpg`, et placez-les
   dans ce dossier (`apps/web/public/alphabet/`).
3. Dans `src/content/curriculum.js`, passez `ALPHABET_IMAGES_READY` à `true`.
4. Les fiches lettres afficheront la photo (repli automatique sur la plaque si
   `false`). Adaptez `ALPHABET_IMAGE_CREDIT` si vous changez de source.

> Vérifiez toujours la licence sur la page de description du fichier avant de
> l'ajouter : elle prime sur ce résumé.
