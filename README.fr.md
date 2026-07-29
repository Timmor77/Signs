<div align="center">

# ✋ Signs

### Apprendre l'alphabet de la Langue des Signes Française — avec un modèle qui vous corrige en direct, entièrement dans le navigateur.

<p>
<img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&style=flat-square">
<img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white&style=flat-square">
<img alt="Django 5" src="https://img.shields.io/badge/Django-5-092E20?logo=django&logoColor=white&style=flat-square">
<img alt="ONNX Runtime Web" src="https://img.shields.io/badge/ONNX%20Runtime-Web-005CED?logo=onnx&logoColor=white&style=flat-square">
<img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-Hands-0097A7?style=flat-square">
</p>

<p>
<img alt="Modèle 147 Ko" src="https://img.shields.io/badge/mod%C3%A8le-147%20Ko-1559e8?style=flat-square">
<img alt="Inter-signataires 90,2%" src="https://img.shields.io/badge/inter--signataires-90,2%25-16a34a?style=flat-square">
<img alt="50 tests" src="https://img.shields.io/badge/tests-50%20au%20vert-16a34a?style=flat-square">
<img alt="Licence AGPL-3.0" src="https://img.shields.io/badge/licence-AGPL--3.0-d85e3c?style=flat-square">
</p>

**100 % local · aucune image ne quitte l'appareil · ~30 i/s**

### [▶ Essayer la démo en ligne](https://timmor77.github.io/Signs/)

<sub>Fonctionne sans backend : la reconnaissance est côté client, la démo est donc la vraie application. Nécessite une webcam ; la progression reste dans votre navigateur.</sub>

**Français** · [English](README.md)

<br>

<img alt="Écran d'accueil de Signs — leçon 4 sur 12, Alphabet LSF" src="docs/screenshot-home.webp" width="900">

</div>

---

Signs est une plateforme à code ouvert pour apprendre la dactylologie — l'alphabet manuel — de la **LSF** (Langue des Signes Française). Sa particularité tient en une phrase :

> **Vous formez une lettre devant votre webcam, et un réseau de neurones vous dit en temps réel si c'est la bonne — sans qu'aucune image ne quitte votre ordinateur.**

Ce n'est pas un produit commercial ni une promesse de « traduire la LSF ». C'est un outil pédagogique soigné, rapide et transparent, adossé à un vrai travail de recherche sur un problème difficile : **faire fonctionner un modèle de gestes sur une personne qu'il n'a jamais vue.**

## ✨ Ce que ça fait

|  | Fonction | Détail |
|:--:|---|---|
| 🎥 | **Reconnaissance en direct** | MediaPipe repère 21 points de la main, un MLP ONNX de 147 Ko classe la lettre à ~30 images/s, une moyenne glissante la stabilise. La lettre se valide quand vous la tenez. |
| 🎯 | **Deux façons de pratiquer** | *Guidé* affiche le modèle de la lettre à côté de la caméra, pour reproduire. *De mémoire* ne donne que la lettre et la description du geste — même moteur, seule l'aide visuelle change. |
| 📚 | **Un vrai parcours** | 12 leçons progressives — contenu pédagogique, fiches lettres, quiz notés. Pas des coquilles vides : les quiz alimentent une vraie progression. |
| 🔤 | **Dictionnaire visuel** | Les 26 configurations de main, illustrées et recherchables, chacune menant directement à la pratique caméra. |
| 🔒 | **Vie privée par conception** | La caméra ne transmet rien. Le modèle est servi en statique et tourne côté client. |
| 👤 | **Compte facultatif** | Tout le parcours fonctionne sans : la progression reste sur l'appareil et remonte au compte à l'inscription, jamais perdue en silence. Le compte ajoute l'API Django REST — sessions, maîtrise, révisions espacées, régularité. |

## 🧠 Comment ça marche

```mermaid
flowchart LR
    A["📹 Webcam"] --> B["MediaPipe<br/>Hand Landmarker"]
    B --> C["21 landmarks<br/>(x, y, z)"]
    C --> D["Normalisation<br/>centrée poignet<br/>échelle paume"]
    D --> E["MLP ONNX<br/>84 → 192 → 96 → 23"]
    E --> F["Moyenne glissante<br/>9 frames"]
    F --> G["✅ Lettre validée<br/>tenue 12 frames"]

    style A fill:#eef3ff,stroke:#1559e8,color:#14315f
    style E fill:#1559e8,stroke:#0f47c8,color:#ffffff
    style G fill:#e8f7ee,stroke:#16a34a,color:#14733a
```

Tout ce qui précède s'exécute **dans l'onglet du navigateur**. La partie Python ne sert qu'à entraîner le modèle et à l'exporter.

<details>
<summary><b>Les trois décisions de conception qui comptent</b></summary>

<br>

**1. La normalisation est ce qui rend le tout possible.** Les coordonnées brutes dépendent de la position de la main dans le cadre et de sa distance à la caméra. Recentrer sur le poignet et diviser par la taille de la paume supprime les deux : le modèle voit une *forme*, pas une position.

**2. L'agrégation temporelle a battu toutes les idées plus sophistiquées.** Moyenner les probabilités sur 9 frames fait mieux qu'un ensemble de 5 graines et que la TTA — deux techniques plus coûteuses pour *aucun* gain en top-1. Le stabilisateur le moins cher a gagné.

**3. La parité est vérifiée, pas supposée.** L'export échoue bruyamment si la sortie ONNX dérive de celle de scikit-learn ; l'écart actuel est de **7,2 × 10⁻⁷**, avec des labels identiques. Une fixture accompagne le modèle pour vérifier aussi le navigateur : tapez `await window.__signesParity()` dans la console de la page caméra.

</details>

## 🎯 Le vrai défi : généraliser à quelqu'un d'autre

Reconnaître les lettres d'**une** personne est facile — on atteint vite 99 % sur son propre auteur. Le problème de recherche, c'est la **généralisation inter-signataires** : un modèle surajusté à une main s'effondre sur une autre.

Pour l'attaquer honnêtement, **un second signataire a été entièrement tenu à l'écart de l'entraînement** et gardé comme test. Sept protocoles ont été comparés : validation croisée *leave-one-session-out*, ensembles multi-graines, TTA, features géométriques, budget de frames, synthétique filtré, calibration par température.

Le résultat marquant est **contre-intuitif** :

> [!IMPORTANT]
> Les features géométriques faites main (distances entre doigts, angles, courbures) **améliorent** la métrique mono-signataire mais **dégradent** le transfert vers une autre personne — elles mémorisent la morphologie de la main de l'auteur.
>
> Ce sont les **63 coordonnées brutes normalisées** qui généralisent le mieux. Optimiser la métrique classique (LOSO) aurait fait choisir le *mauvais* modèle : c'est précisément pourquoi le test inter-signataires était indispensable.

Les deux signataires contribuent désormais à l'entraînement : la généralisation est donc **estimée par validation croisée leave-one-subject-out** plutôt que mesurée sur le modèle livré — la pratique standard : on valide de façon croisée pour estimer, puis on réentraîne sur tout pour déployer.

<div align="center">

| Estimation inter-signataires | Parité sklearn ↔ ONNX | Taille du modèle | Débit |
|:--:|:--:|:--:|:--:|
| **90,2 %** <br><sub>leave-one-subject-out</sub> | **7,2 × 10⁻⁷** <br><sub>vérifiée à l'export</sub> | **147 Ko** <br><sub>ONNX, sans quantisation</sub> | **~30 i/s** <br><sub>ordinateur courant</sub> |

</div>

<details>
<summary><b>Les preuves — plis inter-signataires, et pourquoi le LOSO trompe</b></summary>

<br>

**Plis leave-one-subject-out.** Chaque signataire est retiré de l'entraînement à tour de rôle :

| Pli | Entraîné sur | Exemples | Top-1 |
|---|---|--:|--:|
| Signataire B tenu à l'écart | 2 sessions (signataire A) | 27 864 | **95,7 %** |
| Signataire A tenu à l'écart | 1 session (signataire B) | 11 988 | 84,8 % |

Les plis sont **asymétriques** : le signataire A fournit deux sessions, le B une seule. Le pli faible est celui qui manque de données, pas la preuve qu'un sens serait intrinsèquement plus dur. **90,2 %** est la moyenne conservatrice, et c'est le chiffre annoncé plus haut. Le modèle déployé s'entraîne sur les 39 852 exemples des deux signataires.

`R` ↔ `U` est désormais la seule confusion présente dans **les deux sens** — une limite des landmarks (doigts croisés, rotation du poignet), pas un problème de conception des features. C'est la cible d'une future branche RGB.

<br>

**Pourquoi la métrique classique aurait choisi le mauvais modèle.** Quatre jeux de features, évalués à l'époque où le signataire B était encore entièrement tenu à l'écart :

| Jeu de features | Dim | **Personne inconnue** | LOSO (même personne) | Verdict |
|---|--:|--:|--:|---|
| **`base`** — coordonnées brutes | 84 | **95,7 %** | 84,8 % | ✅ **déployé** |
| `geo_v1` — + distances & cosinus | 117 | 91,3 % | **89,1 %** | meilleur LOSO, transfert dégradé |
| `geo_angles` — + cosinus seuls | 98 | 87,0 % | 87,0 % | pire sur les deux |
| `geo_ratios` — + distances normalisées | 117 | 91,3 % | 84,8 % | aucun gain |

`base` a le **pire** score LOSO et le **meilleur** score cross-signataire. Sélectionner sur LOSO aurait fait livrer `geo_v1`. Chaque variante géométrique coûte au moins 4 points sur une nouvelle personne.

Protocoles complets et graphiques : [`reports/static_signers_v14/`](reports/static_signers_v14/) et [`reports/static_features_v13/`](reports/static_features_v13/) · journal V1 → V14 : [EXPERIMENTS.md](EXPERIMENTS.md)

</details>

> [!WARNING]
> **Honnêteté méthodologique.** Avec seulement deux signataires, 90,2 % est une estimation sur deux plis, pas une garantie — et le second signataire est *semi-indépendant*, puisqu'il a pu apprendre en copiant le style du premier. Avec n = 23 lettres par personne, **une erreur = 4,3 points**. Les deux signataires entraînant désormais le modèle, **il ne reste aucune personne tenue à l'écart** : un chiffre réellement indépendant exigerait de recruter une troisième personne. Les lettres dynamiques `J`, `P`, `Z` attendent un modèle temporel et sont affichées « bientôt » dans l'interface.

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

Puis lancez les deux serveurs dans deux terminaux :

```bash
# Terminal 1 — backend
uv run python apps/api/manage.py migrate
uv run python apps/api/manage.py seed_content
uv run python apps/api/manage.py runserver 127.0.0.1:8000
```

```bash
# Terminal 2 — frontend
cd apps/web && npm run dev -- --port 4173
```

Ouvrez **http://localhost:4173**. Sans `POSTGRES_HOST`, Django bascule automatiquement sur SQLite.

<details>
<summary><b>Vérifications, PostgreSQL et dépannage</b></summary>

<br>

**Lancer la suite de tests et un build de production :**

```bash
uv run --group ml pytest -q
cd apps/web && npm run build
```

La suite de tests couvre le pipeline d'entraînement : elle a besoin du groupe `ml`, que `uv sync` seul n'installe pas puisqu'il se limite au nécessaire pour faire tourner l'application.

**PostgreSQL à la place de SQLite :**

```bash
docker compose up -d postgres
```

Utilisez ensuite les variables documentées dans `apps/api/.env.example`.

**À savoir**

- Les binaires MediaPipe sont copiés automatiquement par `npm run dev` / `npm run build` (voir `apps/web/scripts/prepare-assets.mjs`). Ils ne sont pas versionnés.
- `onnxruntime-web` doit rester dans `optimizeDeps.exclude` de `vite.config.mjs` — l'optimiseur de Vite ne sait pas relocaliser son `.wasm`, et retirer l'exclusion provoque une erreur `WebAssembly.compile`.
- La caméra exige un contexte sécurisé : `localhost` fonctionne, une IP locale en HTTP non.

</details>

<details>
<summary><b>🔬 Reproduire la recherche</b></summary>

<br>

Chaque expérience se relance depuis la racine. Elles nécessitent les données d'entraînement locales (non distribuées) et le groupe de dépendances `ml` :

```bash
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_loso_v7        # protocole LOSO
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_geo_v8         # features géométriques
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_budget_v9      # budget de frames
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_synthetic_v10  # synthétique filtré
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_reject_v11     # calibration & rejet
uv run --group ml --cache-dir .uv-cache python -m ml.evaluate_signer_independent_v12  # personne inconnue
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_features_v13   # verdict features (3 voies)
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_signers_v14    # validation croisee + modele final
uv run --group ml --cache-dir .uv-cache python -m ml.export_web_model            # export ONNX + parité
```

Chacune écrit un `REPORT.md`, un `metrics.json` et des graphiques dans `reports/`.

</details>

<details>
<summary><b>📦 Données & éthique</b></summary>

<br>

- **Les vidéos et features d'entraînement ne sont pas versionnées** (voir `.gitignore`). Seuls le code, les rapports, le modèle déployé et le fichier de *gouvernance* du dataset (`Data/manifests/dataset_registry.json`) le sont.
- Le **signataire B** contribue à l'entraînement depuis la V14, avec un accord consigné (champ `consent` du registre). Cet accord couvre les poids du modèle, **pas** les captures brutes : celles-ci restent locales et non publiées, comme depuis le début.
- En conséquence, le projet n'a **plus aucun signataire tenu à l'écart**. La généralisation est désormais estimée par validation croisée, et toute future sélection de modèle hérite de ce signal plus faible. C'est un arbitrage assumé et à sens unique, documenté dans [`reports/static_signers_v14/`](reports/static_signers_v14/).
- Le jeu de validation externe est de licence inconnue : il reste local et sert de diagnostic de développement, jamais de test final publiable.
- Les datasets ASL ne sont pas utilisés comme vérité terrain LSF. C'est une autre langue.
- Le modèle de reconnaissance est une aide pédagogique. Il ne remplace pas un interprète qualifié.

Protocole de collecte, difficultés connues et critères de passage : [ROAD.md](ROAD.md).

</details>

## 📄 Licence

Publié sous la **GNU Affero General Public License v3.0** — voir **[LICENSE](LICENSE)**.

Vous pouvez utiliser, étudier, modifier et redistribuer ce projet, y compris commercialement. En contrepartie, toute œuvre dérivée reste sous AGPL — et l'article 13 étend cette obligation à l'usage en réseau : **si vous hébergez une version modifiée, ses utilisateurs doivent pouvoir en obtenir le code source.**

Les ressources tierces intégrées ici ne sont **pas** couvertes par l'AGPL et gardent leurs propres conditions — illustrations de l'alphabet par **Clairette** via Wikimedia Commons (**CC BY-SA**), détection de la main par **MediaPipe** (Google, Apache 2.0). Détails complets dans **[ATTRIBUTIONS.md](ATTRIBUTIONS.md)**.

> [!NOTE]
> Les captures d'entraînement et les features extraites ne sont pas distribuées avec le code et ne sont pas concédées ici. Aucun droit n'est accordé sur l'image des personnes apparaissant dans le matériel ayant servi à entraîner le modèle.
