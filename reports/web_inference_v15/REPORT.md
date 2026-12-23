# V15 — le modèle voyait une main déformée dans le navigateur

Aucune donnée collectée, aucun réentraînement. Le réseau V14 est inchangé : la
V15 corrige ce qu'on lui donne à lire.

## Le défaut

MediaPipe rend `x` divisé par la **largeur** de l'image et `y` par sa
**hauteur**. La même main donne donc des coordonnées différentes selon le format
de la caméra, et la normalisation par la paume n'y change rien : elle corrige la
position et la distance, pas les proportions.

- Les vidéos d'entraînement sont en portrait, 720 × 1280.
- Une webcam filme en paysage, 1280 × 720.

Le modèle recevait sur ordinateur une main **3,2 fois plus étroite** que celles
de l'entraînement, soit bien au-delà des ± 14 % couverts par l'augmentation. Le
défaut était invisible : aucune erreur, juste des lettres mal lues. Les tests de
parité ne pouvaient pas le voir, puisqu'ils partent de coordonnées déjà
normalisées. Les scores V12 à V14 restent valides : entraînement et évaluation
partageaient le même format portrait.

## La correction

`encodeHandShape` repasse par des proportions réelles (`x × largeur / hauteur`),
puis applique toujours le même étirement, quel que soit l'appareil.

## Mesure

Trois sources que l'entraînement n'a jamais vues, déjà présentes dans le dépôt :

- **photos** : les 23 lettres statiques de Clairette (Wikimedia), une troisième
  personne ;
- **captures** : les 8 captures externes du fichier de parité ;
- **poses** : les mains 3D de l'application, purement géométriques. Elles ont été
  dessinées en vérifiant que le modèle les lit : leur score contrôle la cohérence
  de l'application, il ne dit rien d'une vraie main.

Chaque main est lue des deux mains (miroir) et sous cinq rotations de − 12° à
+ 12°. Reproductible par `cd apps/web && npm run evaluate`.

| Caméra | Photos | Captures | Poses 3D |
|---|--:|--:|--:|
| Webcam 16:9, avant | 67,8 % | 63,7 % | 77,8 % |
| Webcam 4:3, avant | 77,0 % | 71,3 % | 86,1 % |
| Téléphone 9:16, avant | 78,3 % | 96,3 % | 91,3 % |
| **Tout format, après** | **82,2 %** | **98,8 %** | **97,4 %** |

## Choix de l'étirement

| Étirement | Photos | Captures | Poses 3D |
|--:|--:|--:|--:|
| 0,56 (webcam 16:9 brute) | 67,8 % | 63,7 % | 77,8 % |
| 1,00 | 83,5 % | 92,5 % | 92,6 % |
| 1,20 | 84,8 % | 97,5 % | 97,4 % |
| **1,33** | 82,2 % | 98,8 % | 97,4 % |
| 1,50 | 79,1 % | 100,0 % | 94,3 % |
| 1,78 (format d'entraînement) | 78,3 % | 96,3 % | 91,3 % |

4/3 est le milieu géométrique entre les proportions réelles et celles de
l'entraînement, au centre d'un plateau large.

**À lire avec prudence.** Cette valeur a été retenue en regardant ces mêmes
sources : les pourcentages « après » sont donc un peu optimistes. Sans aucun
choix, au format exact de l'entraînement, le gain sur webcam reste net (78,3 %,
96,3 % et 91,3 %). Les effectifs sont petits (une lettre vaut 4,3 points), et les
photos comptent une seule personne. L'estimation inter-signataires publiée reste
celle de la V14, 90,2 %.

## Ce que les photos apprennent d'autre

Confusions restantes sur les photos, main non pivotée : `F` ↔ `T`, `K → U`,
`O → C`. `F` et `T` y sont inversés parce que MediaPipe place mal le pouce, caché
ou collé à l'index, sur une main de profil. L'exploration autour des poses 3D a
aussi montré que :

- un `D` présenté de face est lu `H` : il faut le montrer de profil ;
- un `U` aux doigts trop serrés est lu `R`.

Les mains 3D ont ensuite été redessinées : leur score « après » est passé de
88,7 % à 97,4 %, sans que le modèle change.

Ces constats alimentent les consignes du coach
(`apps/web/src/recognition/coach.js`).

## Essayé sans suite

- **Moyenner la prédiction de la main et de son miroir** : + 1 point sur les
  photos, − 1 sur les poses. Dans le bruit, écarté.
- **Moyenner plusieurs étirements** : + 3 points sur les photos, neutre ailleurs,
  six fois plus de calcul. Écarté faute de preuve suffisante.

## Exécution

| | Avant | Après |
|---|--:|--:|
| Détection de la main, par image | 25,5 ms (CPU) | 7,9 ms (GPU) |
| Fil de l'interface bloqué | oui | non (worker) |
| Moteur du réseau de lettres | onnxruntime-web, 13,5 Mo | `mlp.js`, 2 Ko |
| Écart avec scikit-learn | 7,2 × 10⁻⁷ | 3,0 × 10⁻⁷ |

Temps médians mesurés dans Chrome sur un Mac Apple Silicon, image 1280 × 720.
Le premier appel sur GPU compile les shaders pendant plusieurs secondes ; il a
lieu dans le worker, avant l'ouverture de la caméra.
