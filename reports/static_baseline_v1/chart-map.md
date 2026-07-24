# Carte des graphiques

| Fichier | Question | Forme | Données | Palette | Limite principale |
|---|---|---|---|---|---|
| `model-comparison.png` | Quel modèle reconnaît le mieux les 23 captures externes ? | Barres groupées | Accuracy top-1/top-3 par modèle | Bleu + bleu ouvert | 23 observations |
| `confusion-matrix-mlp.png` | Quelles lettres le MLP confond-il ? | Heatmap | Lettre réelle × lettre prédite | Bleu séquentiel | Une observation par ligne |
| `confidence-by-letter.png` | Où le MLP est-il confiant ou en erreur ? | Barres catégorielles | Confiance max par lettre | Bleu correct, orange erreur | Non calibré |
| `training-coverage.png` | Le nombre de frames retenues est-il équilibré ? | Barres + référence | Candidates stables et quota par lettre | Bleu ouvert + orange | Une seule session |
| `latency-size.png` | Les baselines respectent-elles la contrainte navigateur ? | Deux barres comparatives | Latence CPU p95 et taille | Bleu + orange | Hors MediaPipe/navigateur |
