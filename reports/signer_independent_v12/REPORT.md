# V12 — premier test signer-independent (entraîné sur A, évalué sur B)

`session_003_signer_b` a été filmée par un second signataire (petit frère du
signataire principal, main plus petite : paume normalisée 0,137 contre
0,19–0,22 pour le signataire A). Elle **n'entre jamais à l'entraînement** :
c'est la première mesure de généralisation à une personne inconnue du projet.
Chaque modèle candidat est entraîné sur `session_001` + `session_002_outdoor`
puis évalué sur les 23 lettres statiques du signataire B (une prédiction
agrégée par vidéo-lettre, 1 481 frames stables). `Data_val` reste une
référence secondaire. Extraction en mode `--static-only` (J/P/Z non révisés) ;
100 % de détection MediaPipe, aucune lettre en revue.

## Résultat principal

| Variante | Signer B vidéo | Signer B frame | Data_val (réf. A) | Erreurs signer B |
|---|---:|---:|---:|---|
| **base** (63 coord.) | **95,7 %** | **89,8 %** | 95,7 % | `U → R` |
| geo | 91,3 % | 85,2 % | 87,0 % | `T → F`, `U → R` |
| geo_right_hand | 87,0 % | 84,9 % | 95,7 % | `M → T`, `T → F`, `U → R` |
| geo_right_hand + synthétique | 87,0 % | 86,2 % | 100,0 %* | `M → T`, `T → F`, `U → R` |

*\* `Data_val` à 100 % est potentiellement contaminé (générations dérivées de
ces captures) ; sans valeur.*

![Comparaison signer-independent](signer-independent-comparison.png)

## Renversement de la recommandation V8

**Le modèle `base`, le plus simple, généralise le mieux à une nouvelle
personne (95,7 %, une seule erreur).** Les features géométriques —
recommandées comme candidat de déploiement après la V8 — sont ici les
**pires** (87–91 %). C'est la confirmation directe de la réserve émise en V8 :
les distances géométriques absolues, même calculées sur des landmarks
normalisés, encodent les proportions de doigts propres au signataire. Elles
aidaient sur la métrique LOSO (même personne, conditions différentes) et
nuisent sur la vraie cible (personnes différentes).

Les deux métriques mesurent des choses différentes et étaient toutes deux
honnêtes ; c'est précisément ce test signer-independent qui tranche en faveur
du bon objectif. **`geo_right_hand` n'est plus le candidat de déploiement
recommandé ; `base` le redevient** pour l'usage multi-personnes.

## Ce qu'il ne faut pas surinterpréter

- **Le signataire B a probablement appris l'alphabet en copiant le signataire
  A.** Son style est donc proche de celui du train : ce n'est pas un
  signataire pleinement indépendant. Le signal reste réel (morphologie de main
  différente, session jamais vue) mais 95,7 % ne prouve pas une généralisation
  à toute la population.
- **n = 23** (une vidéo par lettre, une personne) : une erreur vaut 4,3 points,
  aucun intervalle de confiance. Le protocole vise 5 puis 20+ signataires.
- Les 100 % de détection et l'absence de lettre en revue indiquent une
  gestuelle propre et bien cadrée, plus facile qu'une webcam réelle.

## Erreurs et calibration

- **`U → R` est l'erreur la plus robuste** : présente dans les quatre variantes
  et déjà vue en LOSO (`R ↔ U`). C'est la confusion inter-personnes la plus
  systématique du projet, devant `T ↔ F`. Priorité pour la future branche RGB.
- `base` évite `T → F` sur le signataire B, là où toutes les variantes `geo`
  le commettent : encore un point contre les features géométriques hors du
  même signataire.
- **La température de calibration V11 (3,44) dégrade la calibration ici** : sur
  le signataire B, `base` est déjà bien calibré brut (ECE 0,030) et le
  softening le fait passer à 0,262. La température avait été ajustée sur des
  conditions LOSO où le modèle se trompait davantage ; appliquée à un cas où il
  est très juste, elle sur-adoucit. **La calibration n'est donc pas une
  constante universelle** : à réestimer par condition, pas à figer à 3,44.

## Verdict

- Première généralisation à un signataire inconnu : **95,7 % avec le modèle
  `base`**, encourageant, à confirmer sur des signataires réellement
  indépendants.
- **Décision de modèle révisée** : `base` (63 coordonnées + masque) pour la
  cible multi-personnes ; les features géométriques restent une optimisation
  mono-signataire à ne pas déployer telle quelle.
- Ce test devient un jeu d'évaluation clé (non saturé, non contaminé) à côté du
  LOSO ; il doit être répété à chaque nouveau signataire.

## Limites

Un signataire semi-indépendant, 23 vidéos, gestuelle propre. Aucune conclusion
de robustesse population. La calibration et le rejet demandent encore la
session de négatifs dédiée et davantage de personnes.
