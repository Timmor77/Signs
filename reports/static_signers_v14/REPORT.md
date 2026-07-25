# V14 — validation croisée inter-signataires et modèle multi-signataires

Le second signataire ayant donné son accord pour être utilisé à
l'entraînement, le protocole change de nature. Jusqu'ici il constituait le
**seul** jeu de test « personne jamais vue » : c'est lui qui fondait le
95,7 % des V12/V13. L'intégrer à l'entraînement supprime cette mesure — de
façon définitive, puisqu'aucun signataire non vu ne subsiste.

La V14 applique donc le protocole standard en apprentissage automatique :

1. **Estimer** la généralisation par validation croisée *leave-one-subject-out*,
   chaque signataire étant retiré de l'entraînement à tour de rôle ;
2. **Déployer** un modèle réentraîné sur *toutes* les données, dont on rapporte
   l'estimation de l'étape 1 — et non un score mesuré sur lui-même.

## Résultats des plis

| Pli | Entraîné sur | Exemples | Évalué sur | Top-1 vidéo |
|---|---|--:|---|--:|
| Signataire B tenu à l'écart | `session_001` + `session_002_outdoor` | 27 864 | `session_003_signer_b` | **95,7 %** |
| Signataire A tenu à l'écart | `session_003_signer_b` | 11 988 | `session_001` | 82,6 % |
| ” | ” | ” | `session_002_outdoor` | 87,0 % |

**Estimation inter-signataires : 90,2 %** (moyenne des deux plis par sujet).

![Validation croisée inter-signataires](cross-signer-folds.png)

Le premier pli **reproduit exactement** le 95,65 % des V12/V13, ce qui valide
que le pipeline V14 ne change rien au protocole antérieur.

## Lire l'asymétrie avant de conclure

Les deux plis ne sont pas comparables : le signataire A fournit **deux**
sessions (27 864 exemples), le signataire B une **seule** (11 988). Le pli
faible est précisément celui qui manque de données d'entraînement, pas celui
qui manquerait de capacité à généraliser.

La bonne lecture est donc :

- **90,2 %** est l'estimation honnête et conservatrice à publier ;
- l'écart entre les plis mesure surtout un déséquilibre de données ;
- le modèle déployé, entraîné sur 39 852 exemples issus des deux signataires,
  se trouve dans une situation plus favorable que n'importe lequel des deux
  plis — sans qu'on puisse le prouver faute de personne non vue.

## Confusions persistantes

| Pli | Erreurs |
|---|---|
| B tenu à l'écart | `U → R` |
| A tenu à l'écart (`session_001`) | `G → H`, `K → G`, `R → U`, `X → V` |
| A tenu à l'écart (`session_002_outdoor`) | `R → U`, `T → F`, `U → V` |

La paire **`R` ↔ `U`** apparaît maintenant dans **les deux sens** : c'est la
confusion la plus robuste du projet, indépendante du sens de transfert et du
jeu de features (déjà constatée en V13). Elle relève d'une limite des
landmarks — croisement des doigts et rotation du poignet mal capturés — et
reste la cible d'une future branche RGB.

## Modèle déployé

| Propriété | Valeur |
|---|---|
| Entraîné sur | `session_001`, `session_002_outdoor`, `session_003_signer_b` |
| Exemples d'entraînement | 39 852 |
| Features | `base`, 84 dimensions |
| Parité sklearn ↔ ONNX | **7,2 × 10⁻⁷** (labels identiques) |
| Taille ONNX | 147 Ko |

Les contrôles `fit_check_*` donnent 100 % sur les trois sessions : c'est
attendu et **ne mesure rien** — le modèle a vu ces données. Ils ne servent
qu'à détecter un entraînement raté.

Sur `Data_val`, le score passe de 95,7 % (V6) à 91,3 %. Ce jeu reste une
référence secondaire saturée, de licence inconnue, écartée depuis la V10 comme
signal de sélection ; la baisse n'est pas interprétée comme une régression.

## Ce que la V14 coûte

Il faut l'énoncer clairement : **le projet n'a plus de signataire tenu à
l'écart.** Toute future sélection de modèle devra s'appuyer sur la validation
croisée à deux sujets, dont chaque pli ne compte que 23 lettres — une erreur
vaut 4,3 points. Retrouver un signal de test propre exige de recruter une
troisième personne.

En contrepartie, le modèle livré a vu deux morphologies de main au lieu d'une,
ce qui devrait bénéficier aux utilisateurs réels.
