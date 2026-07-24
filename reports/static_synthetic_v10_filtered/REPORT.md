# V10 — synthétique filtré par voisin réel (levier 6)

Le diagnostic du plan d'amélioration montrait que 53 des 70 poses générées
sont plus proches d'une autre classe réelle que de la leur, expliquant la
régression de l'ablation V6. La V10 compare sous LOSO, sur la configuration
gagnante V9 (`geo_right_hand`, toutes les frames stables, 2 augmentations) :

- `control_no_synthetic` : réel uniquement ;
- `synthetic_all_light` : les 70 poses, 4 augmentations chacune
  (350 exemples) ;
- `synthetic_filtered_light` : uniquement les poses dont le plus proche
  voisin réel — calculé sur les **sessions du train de la direction** — porte
  leur label.

Le filtre retient 24/70 poses quand le train est `session_002_outdoor`,
13/70 quand c'est `session_001`, 17/70 avec les deux sessions : le verdict du
filtre dépend de la condition de référence, ce qui confirme que ces poses
vivent en bordure de la distribution réelle.

## Résultats LOSO (métrique de sélection)

| Direction | Variante | Top-1 vidéo | Macro-F1 | Top-1 frame | Exemples synth. |
|---|---|---:|---:|---:|---:|
| éval `session_001` | contrôle | 87,0 % | 0,833 | **85,3 %** | 0 |
| | tout léger | 87,0 % | 0,848 | 82,7 % | 350 |
| | filtré léger | **91,3 %** | 0,891 | 85,1 % | 120 |
| éval `session_002_outdoor` | contrôle | 87,0 % | 0,826 | 77,5 % | 0 |
| | tout léger | **91,3 %** | 0,884 | **82,7 %** | 350 |
| | filtré léger | 87,0 % | 0,826 | 79,0 % | 65 |

![Comparaison des variantes](variant-comparison.png)

Moyennes vidéo : contrôle 87,0 %, tout léger **89,1 %**, filtré **89,1 %**.
La variante formellement retenue au tie-break (macro-F1 frame) est
`synthetic_all_light`.

## Lectures

1. **Renversement du verdict V6 : le synthétique aide désormais.** Dans la
   configuration V9 (features géométriques, toutes les frames réelles), les
   deux variantes synthétiques gagnent en moyenne +2,2 points de top-1 vidéo
   LOSO, chacune corrigeant une direction différente. L'injection naïve ne
   nuisait donc pas en soi : elle nuisait à un modèle dont les features ne
   séparaient pas assez les classes. Avec des features plus discriminantes,
   les poses hors distribution agissent comme une régularisation de diversité
   plutôt que comme une distorsion de frontière.
2. **Le filtre n'apporte pas d'avantage clair sur le lot complet.** Filtré et
   complet gagnent chacun une direction. Le filtre reste utile comme outil de
   diagnostic (il quantifie l'éloignement du synthétique) mais, à cette
   échelle (70 poses, ~350 exemples), le tri n'est pas décisif.
3. **`Data_val` passe à 100 % (23/23) avec le synthétique — à ne pas
   célébrer.** Les générations `F/R/T/V/X/Y` ont pu utiliser les captures
   `Data_val` comme référence visuelle (réserve documentée dès la V4). Ce
   100 % est donc potentiellement contaminé et n'est pas une preuve de
   généralisation ; les scores LOSO, eux, ne peuvent pas être contaminés par
   ce canal (les générateurs n'ont jamais vu les sessions réelles).
4. **Signal cross-morphologie** (`generated_dev_top1` sur le contrôle non
   contaminé) : 78,6 % pour le modèle entraîné sur l'extérieur, 38,6 % pour
   celui entraîné en intérieur, 75,7 % pour le modèle deux-sessions. La
   session extérieure produit des modèles nettement plus transférables vers
   d'autres morphologies — indice de plus que la diversité des conditions est
   le vrai levier.

## Verdict

Levier 6 : **gain modeste mais réel sous LOSO** (+2,2 points en moyenne) dans
la configuration actuelle ; la variante `synthetic_all_light` devient la
candidate par défaut pour les futurs entraînements, à confirmer sur
`session_003` avant tout engagement. Le rôle « jeu de développement
cross-morphologie » du synthétique est validé et le contrôle non contaminé
doit rester disponible à chaque itération.

## Limites

70 poses couvrent 6 classes sur 23 ; l'écart moyen représente une vidéo par
direction. Le canal de contamination générateur→`Data_val` interdit d'utiliser
ce jeu pour départager les variantes synthétiques. Aucune conclusion
multi-signants.
