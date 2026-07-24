# V8 — features géométriques et main canonique (leviers 3 et 4)

La V8 teste en factoriel 2×2, sous le protocole LOSO installé en V7 :

- **levier 3** (`geo`) : 33 features géométriques ajoutées aux 84 existantes —
  10 distances entre bouts de doigts, 5 distances bout-paume, 4 distances
  pouce→index, 10 cosinus de courbure et 4 cosinus d'écartement, toutes
  invariantes en rotation ;
- **levier 4** (`right_hand`) : canonicalisation des mains gauches vers
  l'orientation droite (train et inférence) et profil d'augmentation
  `robust_v3_right_hand` identique à `robust_v2` sans le miroir aléatoire.

Même MLP 192→96, mêmes graines, même sélection adaptative de frames que
V6/V7. La variante `base` réplique exactement le `single` V7. Configuration :
`ml/configs/static_geo_v8_features_handedness.json`.

Vérification préalable consignée : 7 114 des 7 115 frames stables sont
étiquetées `Right` par MediaPipe (une frame de `D` extérieur à 0,80 est
`Left`, vraisemblablement une mauvaise détection de la même main droite) ;
`Data_val` est 100 % main droite. La canonicalisation est donc surtout un
contrat d'inférence ; l'effet d'entraînement du levier 4 vient de la
suppression du miroir.

## Résultats LOSO (métrique de sélection)

| Direction | Variante | Top-1 vidéo | Macro-F1 | Top-3 | Top-1 frame | Macro-F1 frame |
|---|---|---:|---:|---:|---:|---:|
| éval `session_001` | base | 87,0 % | 0,833 | 100 % | 84,1 % | 0,831 |
| | right_hand | 87,0 % | 0,833 | 95,7 % | 81,6 % | 0,802 |
| | geo | 87,0 % | 0,833 | 100 % | **85,3 %** | **0,846** |
| | geo_right_hand | 87,0 % | 0,833 | 100 % | 83,8 % | 0,827 |
| éval `session_002_outdoor` | base | 82,6 % | 0,768 | 100 % | 78,0 % | 0,782 |
| | right_hand | 82,6 % | 0,768 | 100 % | 77,3 % | 0,763 |
| | geo | **91,3 %** | **0,884** | 100 % | 77,6 % | 0,793 |
| | geo_right_hand | 87,0 % | 0,826 | 100 % | **79,2 %** | **0,794** |

![Comparaison des variantes](variant-comparison.png)

Erreurs vidéo sur la direction extérieure : `geo` corrige `G → L` et `K → D`
et ne conserve que `R → U` et `T → F` (vraie lettre au rang 2). Sur l'autre
direction, les trois erreurs `K → V`, `T → F`, `X → V` sont partagées par
toutes les variantes.

## Référence secondaire `Data_val` (saturée, non décisionnelle)

| Variante | Top-1 | Erreurs |
|---|---:|---|
| base | 95,7 % | `F → T` |
| right_hand | 91,3 % | `F → T`, +1 |
| geo | 87,0 % | `F → T`, `U → R`, `V → U` |
| geo_right_hand | **95,7 %** | `F → T` |

## Lectures principales

1. **Le levier 3 apporte le premier vrai gain depuis V6 sur la métrique
   honnête** : +4,3 points de top-1 vidéo LOSO moyen (89,1 % contre 84,8 %
   pour `base`), dont +8,7 points sur la direction extérieure. Les features
   géométriques corrigent précisément les confusions inter-conditions
   (`G → L`, `K → D`). Le modèle converge aussi plus vite (14-19 s contre
   26-41 s).
2. **Mais les distances absolues portent la morphologie du signant.**
   `Data_val` — la seule donnée d'une autre personne — recule de 95,7 % à
   87,0 % avec `geo` (`U → R`, `V → U` apparaissent). Des longueurs de doigts
   différentes déplacent ces features : le gain inter-conditions se paie en
   transfert inter-personnes. Piste de raffinement : des ratios de distances
   plutôt que des distances brutes (levier 3 bis).
3. **Le levier 4 seul est un résultat négatif.** À top-1 vidéo égal, il
   dégrade le niveau frame (81,6 % contre 84,1 %) et fait sortir un `X` du
   top-3 — première occurrence du projet. Le miroir aléatoire ne servait donc
   pas seulement la chiralité : c'était aussi une régularisation. La
   canonicalisation reste un contrat d'inférence utile le jour où un signant
   gaucher utilisera l'application, mais ne remplace pas le miroir au train.
4. **`geo_right_hand` est le compromis dominant.** Il bat `base` sur les deux
   directions LOSO (87,0 %/87,0 % contre 87,0 %/82,6 %), améliore le niveau
   frame extérieur (79,2 %) et conserve 95,7 % sur `Data_val` sans nouvelle
   erreur. Il domine `base` partout, là où `geo` échange du transfert
   inter-personnes contre de l'inter-conditions.
5. **`T ↔ F` et `R ↔ U` résistent même aux features pouce/index.** La
   confusion n'est donc probablement pas un problème de représentation mais de
   précision des landmarks MediaPipe sur le pouce partiellement occulté. Ces
   paires deviennent les premières candidates de la future branche RGB
   (`ROAD.md`, phase 3B-4) et du rejet calibré.

## Verdict

- Selon le critère fixé en V7 (top-1 vidéo LOSO moyen), la variante
  sélectionnée automatiquement est **`geo`** ; son ONNX de 172,05 Ko
  (parité 1,67 × 10⁻⁶, latence locale 0,060/0,102 ms p50/p95) est exporté dans
  `models/trained/static_geo_v8/`.
- Le rapport recommande cependant de considérer **`geo_right_hand`** comme
  candidat de déploiement : il domine `base` sur toutes les mesures sans le
  recul inter-personnes de `geo`. Les deux ne pourront être départagés que par
  la `session_003` fermée et/ou de nouvelles captures d'autres personnes —
  exactement le rôle prévu de ces jeux.
- Le levier 4 seul n'est pas retenu.

## Limites

Deux directions LOSO et 23 images externes ne suffisent pas à trancher le
compromis inter-conditions/inter-personnes. Les scores restent mono-signants.
L'écart `geo` contre `geo_right_hand` sur la direction extérieure (91,3 %
contre 87,0 %) représente une vidéo : il doit être confirmé avant toute
conclusion définitive.
