# V13 — quels features géométriques transfèrent entre personnes ?

Le test V12 a révélé un paradoxe : les distances géométriques (`geo_v1`)
améliorent la métrique mono-signataire (LOSO) mais dégradent le transfert vers
une autre personne. Hypothèse testée ici : **les angles étant invariants à la
morphologie, un jeu de features « angles seuls » garderait le pouvoir
discriminant sans le coût cross-signataire.** Quatre jeux sont comparés sur les
trois signaux à la fois, tous entraînés sur `session_001` + `session_002` :

- `base` : 84 features (63 coordonnées + masque) ;
- `geo_v1` : base + 33 (19 distances + 14 cosinus) ;
- `geo_angles` : base + 14 cosinus seuls (aucune distance) ;
- `geo_ratios` : base + 19 distances normalisées par leur moyenne + 14 cosinus.

## Résultats trois-voies

| Jeu | Dim | **Signataire B** (autre personne) | LOSO (même personne) | Data_val | Erreurs signataire B |
|---|---:|---:|---:|---:|---|
| **base** | 84 | **95,7 %** | 84,8 % | 95,7 % | `U → R` |
| geo_v1 | 117 | 91,3 % | **89,1 %** | 87,0 % | `T → F`, `U → R` |
| geo_angles | 98 | 87,0 % | 87,0 % | 87,0 % | `M → K`, `T → F`, `U → R` |
| geo_ratios | 117 | 91,3 % | 84,8 % | 87,0 % | `S → A`, `U → R` |

![Comparaison des features](feature-comparison.png)

## Hypothèse réfutée, conclusion renforcée

1. **`geo_angles` est le pire en cross-signataire (87,0 %), pas le meilleur.**
   L'hypothèse « les angles transfèrent mieux » est fausse : retirer les
   distances retire aussi le pouvoir discriminant sans rien gagner en
   transfert. Les cosinus seuls perdent sur les deux tableaux.
2. **Tout ajout géométrique au `base` coûte au moins 4 points en
   cross-signataire.** Distances, angles ou ratios : les quatre variantes
   géométriques plafonnent à 91,3 % sur le signataire B contre 95,7 % pour
   `base`. Les 63 coordonnées normalisées brutes sont la représentation la
   plus transférable ; l'ingénierie de features manuelle la dégrade
   systématiquement.
3. **LOSO et cross-signataire anti-corrèlent pour les features géométriques.**
   `geo_v1` a le meilleur LOSO (89,1 %) et un des pires cross-signataire ;
   `base` a le pire LOSO (84,8 %) et le meilleur cross-signataire. Sélectionner
   sur LOSO aurait choisi `geo_v1` — le mauvais modèle pour la vraie cible.
   C'est la démonstration nette que **LOSO récompense la mémorisation de la
   morphologie du signataire**, et pourquoi le test signataire B est
   indispensable.
4. `U → R` est la seule erreur commune aux quatre jeux : robuste à la
   représentation, elle relève d'une limite des landmarks (pouce/rotation),
   pas des features. C'est la cible de la future branche RGB, pas d'un nouveau
   descripteur géométrique.

## Verdict

- **Le modèle `base` est confirmé de façon décisive** comme meilleur choix de
  déploiement multi-personnes. Aucune réexportation n'est nécessaire : c'est
  déjà le modèle intégré au navigateur.
- **La piste « features géométriques » est close.** Le levier 3 (V8) et son
  extension 3 bis (ratios) sont épuisés : ils aidaient une métrique trompeuse.
  Les prochains gains cross-signataire viendront de plus de personnes ou d'une
  branche RGB, pas de descripteurs manuels sur les landmarks.
- Méthodologiquement, la V13 fait du **test signataire B le critère de
  sélection principal**, au-dessus du LOSO, pour toute future itération.

## Limites

Un seul signataire B, semi-indépendant (a pu apprendre en copiant le
signataire A), n = 23 par personne. Les écarts de 4 points valent une vidéo.
La conclusion « base transfère le mieux » est solide sur ce jeu mais reste à
confirmer sur des signataires réellement indépendants.
