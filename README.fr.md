<div align="center">

# ✋ Signes

**Apprendre l'alphabet de la Langue des Signes Française — avec un modèle qui vous corrige en direct, entièrement dans le navigateur.**

*Reconnaissance 100 % locale · aucune image ne quitte l'appareil · modèle de 147 Ko*

React · Vite · Django REST · MediaPipe · ONNX Runtime Web · scikit-learn

**Français** · [English](README.md)

</div>

---

Signes est une plateforme à code ouvert pour apprendre la dactylologie (l'alphabet manuel) de la LSF. Sa particularité tient dans une phrase : **vous formez une lettre devant votre webcam, et un réseau de neurones vous dit en temps réel si c'est la bonne — sans qu'aucune image ne quitte votre ordinateur.**

Ce n'est pas un produit commercial ni une promesse de « traduire la LSF ». C'est un outil pédagogique soigné, rapide et transparent, adossé à un vrai travail de recherche sur un problème difficile : **faire fonctionner un modèle de gestes sur une personne qu'il n'a jamais vue.**

## ✨ Ce que ça fait

- 🎥 **Reconnaissance en direct** — MediaPipe repère 21 points de la main, un MLP ONNX de 147 Ko classe la lettre à ~30 images/seconde, une moyenne glissante stabilise la prédiction. Une lettre se valide quand vous la tenez.
- 📚 **Parcours pédagogique réel** — 12 leçons progressives (contenu, fiches lettres, quiz notés), pas des coquilles vides. Les quiz alimentent une vraie progression.
- 🔤 **Dictionnaire visuel** — les 26 configurations de main, illustrées, recherchables, avec accès direct à la pratique caméra.
- 🔒 **Respect de la vie privée par conception** — la caméra ne transmet rien. Le modèle est servi en statique et tourne côté client.
- 👤 **Comptes & progression** — API Django REST : inscription, sessions, maîtrise, révisions, streak.

## 🎯 Le vrai défi : généraliser à quelqu'un d'autre

Reconnaître les lettres d'**une** personne est facile — on atteint vite 99 % sur son propre auteur. Le problème de recherche, c'est la **généralisation inter-signataires** : un modèle surajusté à une main s'effondre sur une autre.

Pour l'attaquer honnêtement, **un signataire entier a été tenu à l'écart de l'entraînement** et gardé comme test final. Sept protocoles ont été comparés (validation croisée *leave-one-session-out*, ensembles multi-graines, TTA, features géométriques, calibration par température, rejet *unknown*).

Le résultat marquant est **contre-intuitif** :

> Les features géométriques faites main (distances entre doigts, angles, courbures) **améliorent** la métrique mono-signataire mais **dégradent** le transfert vers une autre personne — elles mémorisent la morphologie de la main de l'auteur. Ce sont les **63 coordonnées brutes normalisées** qui généralisent le mieux. Optimiser la métrique classique (LOSO) aurait fait choisir le *mauvais* modèle : c'est précisément pourquoi le test « autre personne » était indispensable.

| Mesure | Résultat |
|---|---:|
| Précision sur une personne **jamais vue** à l'entraînement | **95,7 %** (22/23) |
| Écart de parité Python (scikit-learn) ↔ navigateur (ONNX) | **2,4 × 10⁻⁷** |
| Taille du modèle embarqué | **147 Ko** |
| Débit sur machine courante | **~30 i/s** |

> ⚠️ **Honnêteté méthodologique.** Le signataire de test est *semi-indépendant* (il a pu apprendre en copiant le style d'entraînement), n = 23 lettres par personne, une erreur = 4,3 points. C'est un prototype validé sur deux signataires, pas une garantie multi-population. Les trois lettres dynamiques `J`, `P`, `Z` attendent un modèle temporel.

Le récit complet des expériences V1 → V13 est dans **[EXPERIMENTS.md](EXPERIMENTS.md)** et les rapports détaillés (protocoles, erreurs par lettre, graphiques) dans **[`reports/`](reports/)**.

## 🧠 Comment ça marche

```
Webcam ─▶ MediaPipe Hand Landmarker ─▶ 21 points 3D ─▶ normalisation
                                                            (poignet + échelle paume)
                                                                  │
     lettre validée ◀─ moyenne glissante ◀─ MLP ONNX (192→96) ◀──┘
        (tenue 12 frames)                    23 lettres statiques
```

- **Extraction** : MediaPipe (WebAssembly) sort 21 landmarks par main, recentrés sur le poignet et normalisés par l'échelle de la paume — invariant à la position et à la taille dans le cadre.
- **Classification** : un MLP scikit-learn (84 features → 23 classes) exporté en ONNX, exécuté par `onnxruntime-web`. La **parité** entre l'inférence Python d'entraînement et l'inférence navigateur est vérifiée à 2,4 × 10⁻⁷ (`await window.__signesParity()` en console sur la page caméra).
- **Stabilisation** : agrégation sur 9 frames pour le top-1/top-3, validation après 12 frames stables. L'agrégation temporelle fait le travail qu'un ensemble ou une TTA ne faisaient pas.

## 🛠️ Stack

| Couche | Technologies |
|---|---|
| Frontend | React 19, Vite 6, Phosphor Icons |
| Inférence navigateur | `@mediapipe/tasks-vision`, `onnxruntime-web` (WASM) |
| Backend | Django 5, Django REST Framework, sessions + CSRF |
| Base de données | PostgreSQL (prod) · SQLite (dev) |
| ML | scikit-learn, skl2onnx, NumPy, Matplotlib |
| Outils | `uv` (Python), `npm`, `pytest` |

## 🚀 Démarrage rapide

Prérequis : Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js + npm.

```bash
git clone https://github.com/Timmor77/Signs.git
cd Signs
uv sync
cd apps/web && npm install && cd ../..
```

**Backend** (depuis la racine) :

```bash
uv run python apps/api/manage.py migrate
uv run python apps/api/manage.py seed_content
uv run python apps/api/manage.py runserver 127.0.0.1:8000
```

**Frontend** (second terminal) :

```bash
cd apps/web && npm run dev -- --port 4173
```

Ouvrez http://localhost:4173. Sans `POSTGRES_HOST`, Django utilise SQLite automatiquement.

### Vérifications

```bash
uv run pytest -q
cd apps/web && npm run build
```

## 🔬 Reproduire la recherche

Chaque expérience se relance depuis la racine (nécessite les données locales + `--group ml`) :

```bash
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_loso_v7        # protocole LOSO
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_geo_v8         # features géométriques
uv run --group ml --cache-dir .uv-cache python -m ml.evaluate_signer_independent_v12  # test autre personne
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_features_v13   # verdict features (3 voies)
uv run --group ml --cache-dir .uv-cache python -m ml.export_web_model            # export ONNX + parité
```

## 📦 Données & éthique

- **Les vidéos et features d'entraînement ne sont pas versionnées** (voir `.gitignore`). Seuls le code, les rapports, le modèle déployé et la *gouvernance* du dataset (`Data/manifests/dataset_registry.json`) le sont.
- Le **signataire B** (session de test) n'est **jamais** utilisé à l'entraînement (`training_allowed: false`) et ses données restent locales.
- Le jeu de validation externe est de licence inconnue : il reste local et sert de diagnostic, jamais de test final publiable.
- Les datasets ASL ne sont pas utilisés comme vérité terrain LSF.

Protocole de collecte, difficultés et critères de passage : voir **[ROAD.md](ROAD.md)**.

## 📄 Licence

Publié sous la **Signs Personal Source-Available License** — voir **[LICENSE](LICENSE)**.

En résumé : vous pouvez lire, étudier, modifier et partager ce projet **à des fins non commerciales**, en conservant la même licence et les mentions d'attribution. **Les droits commerciaux sont réservés à l'auteur** ; tout usage commercial nécessite une licence écrite séparée.

> Ce n'est volontairement *pas* une licence open source au sens de l'OSI : elle restreint l'usage commercial.

Les ressources tierces gardent leurs propres conditions, souvent plus permissives — illustrations de l'alphabet par **Clairette** via Wikimedia Commons (**CC BY-SA**), détection de la main par **MediaPipe** (Google, Apache 2.0). Détails complets dans **[ATTRIBUTIONS.md](ATTRIBUTIONS.md)**.
