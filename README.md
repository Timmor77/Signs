<div align="center">

# ✋ Signs

### Learn the French Sign Language alphabet: a 3D hand spells your name, then your webcam checks every letter you sign.

<p>
<img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&style=flat-square">
<img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white&style=flat-square">
<img alt="Django 5" src="https://img.shields.io/badge/Django-5-092E20?logo=django&logoColor=white&style=flat-square">
<img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-Hands-0097A7?style=flat-square">
</p>

<p>
<img alt="Model size 147 KB" src="https://img.shields.io/badge/model-147%20KB-1559e8?style=flat-square">
<img alt="Cross-signer 90.2%" src="https://img.shields.io/badge/cross--signer-90.2%25-16a34a?style=flat-square">
<a href="https://github.com/Timmor77/Signs/actions/workflows/tests.yml"><img alt="Tests" src="https://github.com/Timmor77/Signs/actions/workflows/tests.yml/badge.svg"></a>
<img alt="Licence AGPL-3.0" src="https://img.shields.io/badge/licence-AGPL--3.0-d85e3c?style=flat-square">
</p>

**100% on-device · no image ever leaves the machine · keeps up with a 60 fps camera**

### [▶ Try the live demo](https://timmor77.github.io/Signs/?lang=en)

<sub>Runs with no backend: recognition is client-side, so the demo is the real thing. Needs a webcam; progress stays in your browser. The interface is in English and French.</sub>

[Français](README.fr.md) · **English**

<br>

<img alt="Signs home screen: a yellow 3D hand spelling a word" src="docs/screenshot-home.webp" width="900">

</div>

---

Signs is an open source platform for learning fingerspelling — the manual alphabet — in **LSF** (*Langue des Signes Française*, French Sign Language). The premise fits in one sentence:

> **You form a letter in front of your webcam, and a neural network tells you in real time whether it's the right one — without a single frame leaving your computer.**

This is not a commercial product, nor a claim to "translate sign language". It is a carefully built, fast and transparent learning tool, backed by genuine research work on a hard problem: **making a gesture model work on a person it has never seen.**

## ✨ What it does

|  | Feature | Detail |
|:--:|---|---|
| ✋ | **A 3D hand that spells** | Type a name and watch it signed, letter by letter. Every handshape can be turned around, mirrored for left-handers, and J, P and Z are animated. The recognition model itself checks that each pose reads as the right letter. |
| 🎥 | **Live recognition** | MediaPipe locates 21 hand landmarks, a 147 KB network reads the letter, a short time average stabilises it. A letter validates once you hold it. J, P and Z are followed stroke by stroke. |
| 🧭 | **A coach, not a score** | When the letter is wrong, each finger is compared with the expected pose and you get one instruction: "Straighten the index and middle fingers". No extra training data involved. |
| 📚 | **A real curriculum** | 12 short lessons with visual quizzes, comparisons of look-alike letters, and whole words to spell. Nothing is locked. |
| 🔁 | **Spaced review** | Letters come back after 1, 3, 7, 14, then 30 days, as long as you recall them without the model. The alphabet chart colours in as you learn. |
| 🌍 | **English and French** | The whole interface and every lesson exist in both languages; the signs are always LSF. The FR / EN button remembers your choice, and a link can set the language: `?lang=en` or `?lang=fr`. Switching never touches your progress. |
| 🔒 | **Private by design** | The camera transmits nothing, and the published site ships a Content Security Policy that makes the browser refuse to send data anywhere else. |
| 👤 | **Accounts, optional** | The whole course runs without one — progress is kept on the device and pushed to the account on sign-up, never silently lost. Signing up adds a Django REST API that syncs lessons, letters and practice days across devices. |

## 🧠 How it works

```mermaid
flowchart LR
    A["📹 Webcam"] --> B["MediaPipe<br/>Hand Landmarker"]
    B --> C["21 landmarks<br/>(x, y, z)"]
    C --> D["Normalisation<br/>true proportions<br/>wrist-centred, palm-scaled"]
    D --> E["MLP<br/>84 → 192 → 96 → 23"]
    E --> F["Time average<br/>320 ms"]
    F --> G["✅ Letter validated<br/>held 0.7 s"]
    C --> H["Coach<br/>finger by finger"]

    style A fill:#eef3ff,stroke:#1559e8,color:#14315f
    style E fill:#1559e8,stroke:#0f47c8,color:#ffffff
    style G fill:#e8f7ee,stroke:#16a34a,color:#14733a
```

Everything above runs **in the browser tab**. The Python side exists only to train the model and export it.

<details>
<summary><b>The three design decisions that matter</b></summary>

<br>

**1. Normalisation is what makes it work at all.** Raw landmark coordinates depend on where your hand sits in frame and how far it is from the camera. Re-centring on the wrist and dividing by palm size removes both, so the model sees a *shape*, not a position. Aspect ratio matters just as much: training videos are portrait, webcams are landscape, and until V15 the browser fed the model a hand three times too narrow.

**2. Temporal aggregation beat every fancier idea.** Averaging probabilities over consecutive frames outperformed a 5-seed ensemble and test-time augmentation — both of which cost more compute for *no* top-1 gain. The cheapest stabiliser won.

**3. Parity is verified, not assumed.** Export fails loudly if the ONNX output drifts from training-time scikit-learn output; the current gap is **7.2 × 10⁻⁷** with identical predicted labels. The browser runs the same weights in about thirty lines of JavaScript instead of a 13.5 MB runtime, and tests on both sides prove the two agree. You can check it live: run `await window.__signesParity()` in the console on the camera page.

</details>

## 🎯 The real challenge: generalising to someone else

Recognising **one** person's letters is easy — you hit 99% on your own author quickly. The research problem is **cross-signer generalisation**: a model overfitted to one hand collapses on another.

To tackle it honestly, a **second signer was held out of training entirely** and kept as the test. Seven protocols were compared: leave-one-session-out cross-validation, multi-seed ensembles, TTA, geometric features, frame budgets, filtered synthetic data, temperature calibration.

The headline finding is **counter-intuitive**:

> [!IMPORTANT]
> Hand-crafted geometric features (inter-finger distances, angles, curvatures) **improve** the single-signer metric but **degrade** transfer to a different person — they memorise the author's hand morphology.
>
> It is the **63 raw normalised coordinates** that generalise best. Optimising the conventional metric (LOSO) would have selected the *wrong* model — which is precisely why the cross-signer test was indispensable.

Both signers now contribute to training, so generalisation is **estimated by leave-one-subject-out cross-validation** rather than measured on the shipped model — the standard practice: cross-validate to estimate, then retrain on everything to deploy.

<div align="center">

| Cross-signer estimate | sklearn ↔ ONNX parity | Model size | Throughput |
|:--:|:--:|:--:|:--:|
| **90.2%** <br><sub>leave-one-subject-out</sub> | **7.2 × 10⁻⁷** <br><sub>verified at export</sub> | **147 KB** <br><sub>no quantisation</sub> | **60 fps** <br><sub>simulated camera, Apple Silicon</sub> |

</div>

**Fixing the input was worth more than any model change.** V15 collected nothing and retrained nothing. Restoring true proportions raised accuracy on a 16:9 webcam from **67.8% to 82.2%** on photos of a third person, and from **63.7% to 98.8%** on external captures. Small samples, honest caveats and the full sweep are in [`reports/web_inference_v15/`](reports/web_inference_v15/).

<details>
<summary><b>The evidence — cross-signer folds, and why LOSO misleads</b></summary>

<br>

**Leave-one-subject-out folds.** Each signer is removed from training in turn:

| Fold | Trained on | Examples | Top-1 |
|---|---|--:|--:|
| Signer B held out | 2 sessions (signer A) | 27,864 | **95.7%** |
| Signer A held out | 1 session (signer B) | 11,988 | 84.8% |

The folds are **asymmetric**: signer A contributes two sessions, signer B only one. The weaker fold is the data-starved one, not evidence that one direction is intrinsically harder. **90.2%** is the conservative mean, and it is the number reported above. The deployed model trains on all 39,852 examples from both signers.

`R` ↔ `U` is now the only confusion appearing in **both** directions — a landmark limitation (crossed fingers, wrist rotation), not a feature-design problem. It is the target of a future RGB branch.

<br>

**Why the conventional metric would have picked the wrong model.** Four feature sets, evaluated back when signer B was still fully held out:

| Feature set | Dim | **Unseen person** | LOSO (same person) | Verdict |
|---|--:|--:|--:|---|
| **`base`** — raw coordinates | 84 | **95.7%** | 84.8% | ✅ **deployed** |
| `geo_v1` — + distances & cosines | 117 | 91.3% | **89.1%** | best LOSO, worse transfer |
| `geo_angles` — + cosines only | 98 | 87.0% | 87.0% | worst on both |
| `geo_ratios` — + normalised distances | 117 | 91.3% | 84.8% | no gain |

`base` has the **worst** LOSO score and the **best** cross-signer score. Selecting on LOSO would have shipped `geo_v1`. Every geometric variant costs at least 4 points on a new person.

Full protocols and charts: [`reports/static_signers_v14/`](reports/static_signers_v14/) and [`reports/static_features_v13/`](reports/static_features_v13/) · complete V1 → V16 log: [EXPERIMENTS.md](EXPERIMENTS.md)

</details>

> [!WARNING]
> **Methodological honesty.** With only two signers, 90.2% is a two-fold estimate, not a guarantee — and the second signer is *semi-independent*, since they may have learned by copying the first one's style. With n = 23 letters per person, **one error = 4.3 points**. Since both signers now train the model, **no untouched held-out person remains**: a genuinely independent number would require recruiting a third. The moving letters `J`, `P`, `Z` are read by explicit rules, not a network: 9 takes out of 9 on the person not used to tune them, a small sample ([`reports/motion_letters_v16/`](reports/motion_letters_v16/)).

## 🛠️ Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 6, Phosphor Icons |
| 3D hand | Hand-written kinematics and WebGL shader, no 3D library |
| Browser inference | `@mediapipe/tasks-vision` in a Web Worker, plain JavaScript for the letter network |
| Backend | Django 5, Django REST Framework, sessions + CSRF |
| Database | PostgreSQL (prod) · SQLite (dev) |
| ML | scikit-learn, skl2onnx, NumPy, Matplotlib |
| Tooling | `uv` (Python), `npm`, `pytest`, `node --test`, GitHub Actions |

## 🚀 Quick start

Requirements: Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js + npm.

```bash
git clone https://github.com/Timmor77/Signs.git
cd Signs
uv sync
cd apps/web && npm install && cd ../..
```

Then run the two servers in separate terminals:

```bash
# Terminal 1 — backend
uv run python apps/api/manage.py migrate
uv run python apps/api/manage.py seed_content
uv run python apps/api/manage.py runserver 127.0.0.1:8000
```

```bash
# Terminal 2 — frontend
cd apps/web && npm run dev
```

Open **http://localhost:4173**. Without `POSTGRES_HOST`, Django falls back to SQLite automatically.

<details>
<summary><b>Checks, PostgreSQL, and troubleshooting</b></summary>

<br>

**Run the test suite and a production build:**

```bash
uv run --group ml pytest -q
cd apps/web && npm test && npm run build
```

The test suite covers the training pipeline, so it needs the `ml` group — `uv sync` alone installs only what the app needs to run. Three tests read private capture manifests and are skipped on a public clone.

**PostgreSQL instead of SQLite:**

```bash
docker compose up -d postgres
```

Then set the variables documented in `apps/api/.env.example`.

**Notes**

- MediaPipe binaries are copied automatically by `npm run dev` / `npm run build` (see `apps/web/scripts/prepare-assets.mjs`). They are not version-controlled.
- The dev server is pinned to port 4173 because Django only trusts writes from that origin (`CORS_ALLOWED_ORIGINS`).
- Every text has an `fr` and an `en` version side by side: `apps/web/src/texts.js` for the interface, `apps/web/src/content/` for the lessons, `apps/web/src/recognition/coach.js` for the live tips. `npm test` fails if one is missing.
- After changing the ONNX model, run `python -m ml.export_web_weights`: the browser reads the raw weights, not the ONNX file.
- `cd apps/web && npm run evaluate` measures the shipped recognition code on the bundled reference hands.
- http://localhost:4173/illustrations/ (development only) shows and exports the illustrations in `apps/web/public/illustrations/`, drawn with the 3D hand.
- The camera needs a secure context: `localhost` works, a bare LAN IP over HTTP will not.

</details>

<details>
<summary><b>🔬 Reproducing the research</b></summary>

<br>

Each experiment re-runs from the repo root. These require the local training data (not distributed) and the `ml` dependency group:

```bash
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_loso_v7        # LOSO protocol
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_geo_v8         # geometric features
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_budget_v9      # frame budget
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_synthetic_v10  # filtered synthetic data
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_reject_v11     # calibration & rejection
uv run --group ml --cache-dir .uv-cache python -m ml.evaluate_signer_independent_v12  # held-out person
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_features_v13   # feature verdict (3-way)
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_signers_v14    # cross-signer CV + final model
uv run --group ml --cache-dir .uv-cache python -m ml.export_web_model            # ONNX export + parity
```

Each writes a `REPORT.md`, a `metrics.json` and charts into `reports/`.

</details>

<details>
<summary><b>📦 Data & ethics</b></summary>

<br>

- **Training videos and features are not version-controlled** (see `.gitignore`). Only the code, reports, deployed model and the dataset *governance* file (`Data/manifests/dataset_registry.json`) are tracked.
- **Signer B** contributes to training since V14, with recorded consent (see `consent` in the dataset registry). That consent covers the model weights, **not** the raw captures: those are never uploaded anywhere, not even to the author's private backup.
- Consequently the project has **no untouched held-out signer left**. Generalisation is now estimated by cross-validation, and any future model selection inherits that weaker signal. This is a deliberate, one-way trade recorded in [`reports/static_signers_v14/`](reports/static_signers_v14/).
- The external validation set has an unknown licence: it stays local and serves as a development diagnostic, never as a publishable final test.
- ASL datasets are not used as LSF ground truth. They are a different language.
- The recognition model is an educational aid. It is not a substitute for a qualified interpreter.

Collection protocol, known difficulties and phase-gate criteria: [ROAD.md](ROAD.md).

</details>

## 📄 Licence

Released under the **GNU Affero General Public License v3.0** — see **[LICENSE](LICENSE)**.

You may use, study, modify and redistribute this project, commercially included. In return, any derivative stays under the AGPL — and section 13 extends that to network use: **host a modified version and its users must be able to obtain your source.**

Third-party material bundled here is **not** covered by the AGPL and keeps its own terms — alphabet illustrations by **Clairette** via Wikimedia Commons (**CC BY-SA**), hand detection by **MediaPipe** (Google, Apache 2.0). Full details in **[ATTRIBUTIONS.md](ATTRIBUTIONS.md)**.

> [!NOTE]
> Training captures and extracted features are not distributed with the code and are not licensed here. No rights are granted in the likeness of any person appearing in the material used to train the model.
