<div align="center">

# ✋ Signs

### Learn the French Sign Language alphabet — with a model that corrects you in real time, entirely in your browser.

<p>
<img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white&style=flat-square">
<img alt="Vite 6" src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white&style=flat-square">
<img alt="Django 5" src="https://img.shields.io/badge/Django-5-092E20?logo=django&logoColor=white&style=flat-square">
<img alt="ONNX Runtime Web" src="https://img.shields.io/badge/ONNX%20Runtime-Web-005CED?logo=onnx&logoColor=white&style=flat-square">
<img alt="MediaPipe" src="https://img.shields.io/badge/MediaPipe-Hands-0097A7?style=flat-square">
</p>

<p>
<img alt="Model size 147 KB" src="https://img.shields.io/badge/model-147%20KB-1559e8?style=flat-square">
<img alt="Unseen signer 95.7%" src="https://img.shields.io/badge/unseen%20signer-95.7%25-16a34a?style=flat-square">
<img alt="Tests 48 passing" src="https://img.shields.io/badge/tests-48%20passing-16a34a?style=flat-square">
<img alt="Licence source-available" src="https://img.shields.io/badge/licence-source--available-d85e3c?style=flat-square">
</p>

**100% on-device · no image ever leaves the machine · ~30 fps**

[Français](README.fr.md) · **English**

</div>

---

Signs is a source-available platform for learning fingerspelling — the manual alphabet — in **LSF** (*Langue des Signes Française*, French Sign Language). The premise fits in one sentence:

> **You form a letter in front of your webcam, and a neural network tells you in real time whether it's the right one — without a single frame leaving your computer.**

This is not a commercial product, nor a claim to "translate sign language". It is a carefully built, fast and transparent learning tool, backed by genuine research work on a hard problem: **making a gesture model work on a person it has never seen.**

## ✨ What it does

|  | Feature | Detail |
|:--:|---|---|
| 🎥 | **Live recognition** | MediaPipe locates 21 hand landmarks, a 147 KB ONNX MLP classifies the letter at ~30 fps, a rolling average stabilises it. A letter validates once you hold it. |
| 📚 | **A real curriculum** | 12 progressive lessons — teaching content, letter cards, graded quizzes. Not empty shells: quiz answers feed genuine mastery tracking. |
| 🔤 | **Visual dictionary** | All 26 handshapes, illustrated and searchable, each linking straight into camera practice. |
| 🔒 | **Private by design** | The camera transmits nothing. The model is served statically and runs client-side. |
| 👤 | **Accounts & progress** | Django REST API: sign-up, sessions, mastery, spaced reviews, practice streak. |

## 🧠 How it works

```mermaid
flowchart LR
    A["📹 Webcam"] --> B["MediaPipe<br/>Hand Landmarker"]
    B --> C["21 landmarks<br/>(x, y, z)"]
    C --> D["Normalisation<br/>wrist-centred<br/>palm-scaled"]
    D --> E["ONNX MLP<br/>84 → 192 → 96 → 23"]
    E --> F["Rolling average<br/>9 frames"]
    F --> G["✅ Letter validated<br/>held 12 frames"]

    style A fill:#eef3ff,stroke:#1559e8,color:#14315f
    style E fill:#1559e8,stroke:#0f47c8,color:#ffffff
    style G fill:#e8f7ee,stroke:#16a34a,color:#14733a
```

Everything above runs **in the browser tab**. The Python side exists only to train the model and export it.

<details>
<summary><b>The three design decisions that matter</b></summary>

<br>

**1. Normalisation is what makes it work at all.** Raw landmark coordinates depend on where your hand sits in frame and how far it is from the camera. Re-centring on the wrist and dividing by palm size removes both, so the model sees a *shape*, not a position.

**2. Temporal aggregation beat every fancier idea.** Averaging probabilities over 9 frames outperformed a 5-seed ensemble and test-time augmentation — both of which cost more compute for *no* top-1 gain. The cheapest stabiliser won.

**3. Parity is verified, not assumed.** A fixture pins the browser's ONNX output against training-time scikit-learn output at **2.4 × 10⁻⁷**. Run `await window.__signesParity()` in the console on the camera page to check it yourself.

</details>

## 🎯 The real challenge: generalising to someone else

Recognising **one** person's letters is easy — you hit 99% on your own author quickly. The research problem is **cross-signer generalisation**: a model overfitted to one hand collapses on another.

To tackle it honestly, **an entire signer was held out of training** and kept as the final test. Seven protocols were compared: leave-one-session-out cross-validation, multi-seed ensembles, TTA, geometric features, frame budgets, filtered synthetic data, temperature calibration.

The headline finding is **counter-intuitive**:

> [!IMPORTANT]
> Hand-crafted geometric features (inter-finger distances, angles, curvatures) **improve** the single-signer metric but **degrade** transfer to a different person — they memorise the author's hand morphology.
>
> It is the **63 raw normalised coordinates** that generalise best. Optimising the conventional metric (LOSO) would have selected the *wrong* model — which is precisely why the held-out-person test was indispensable.

<div align="center">

| Accuracy on an **unseen person** | Python ↔ browser parity | Model size | Throughput |
|:--:|:--:|:--:|:--:|
| **95.7%** <br><sub>22 / 23 letters</sub> | **2.4 × 10⁻⁷** <br><sub>verified by fixture</sub> | **147 KB** <br><sub>ONNX, no quantisation</sub> | **~30 fps** <br><sub>commodity laptop</sub> |

</div>

<details>
<summary><b>The evidence: LOSO and cross-signer accuracy pull in opposite directions</b></summary>

<br>

Four feature sets, each evaluated three ways — same-signer cross-validation (LOSO), the held-out person, and a secondary reference set:

| Feature set | Dim | **Unseen person** | LOSO (same person) | Verdict |
|---|--:|--:|--:|---|
| **`base`** — raw coordinates | 84 | **95.7%** | 84.8% | ✅ **deployed** |
| `geo_v1` — + distances & cosines | 117 | 91.3% | **89.1%** | best LOSO, worse transfer |
| `geo_angles` — + cosines only | 98 | 87.0% | 87.0% | worst on both |
| `geo_ratios` — + normalised distances | 117 | 91.3% | 84.8% | no gain |

`base` has the **worst** LOSO score and the **best** cross-signer score. Selecting on LOSO would have shipped `geo_v1`. Every geometric variant costs at least 4 points on a new person.

`U → R` is the only error common to all four sets — a landmark limitation (thumb occlusion and rotation), not a feature-design problem. It is the target of a future RGB branch.

Full protocol and charts: [`reports/static_features_v13/`](reports/static_features_v13/) · complete V1 → V13 log: [EXPERIMENTS.md](EXPERIMENTS.md)

</details>

> [!WARNING]
> **Methodological honesty.** The test signer is *semi-independent* — they may have learned by copying the training style. With n = 23 letters per person, **one error = 4.3 points**. This is a prototype validated on two signers, not a multi-population guarantee. The three dynamic letters `J`, `P`, `Z` await a temporal model and are shown as "coming soon" in the UI.

## 🛠️ Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 6, Phosphor Icons |
| Browser inference | `@mediapipe/tasks-vision`, `onnxruntime-web` (WASM) |
| Backend | Django 5, Django REST Framework, sessions + CSRF |
| Database | PostgreSQL (prod) · SQLite (dev) |
| ML | scikit-learn, skl2onnx, NumPy, Matplotlib |
| Tooling | `uv` (Python), `npm`, `pytest` |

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
cd apps/web && npm run dev -- --port 4173
```

Open **http://localhost:4173**. Without `POSTGRES_HOST`, Django falls back to SQLite automatically.

<details>
<summary><b>Checks, PostgreSQL, and troubleshooting</b></summary>

<br>

**Run the test suite and a production build:**

```bash
uv run pytest -q
cd apps/web && npm run build
```

**PostgreSQL instead of SQLite:**

```bash
docker compose up -d postgres
```

Then set the variables documented in `apps/api/.env.example`.

**Notes**

- MediaPipe binaries are copied automatically by `npm run dev` / `npm run build` (see `apps/web/scripts/prepare-assets.mjs`). They are not version-controlled.
- `onnxruntime-web` must stay in `optimizeDeps.exclude` in `vite.config.mjs` — the Vite dev optimiser cannot relocate its `.wasm`, and removing the exclusion produces a `WebAssembly.compile` error.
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
uv run --group ml --cache-dir .uv-cache python -m ml.export_web_model            # ONNX export + parity
```

Each writes a `REPORT.md`, a `metrics.json` and charts into `reports/`.

</details>

<details>
<summary><b>📦 Data & ethics</b></summary>

<br>

- **Training videos and features are not version-controlled** (see `.gitignore`). Only the code, reports, deployed model and the dataset *governance* file (`Data/manifests/dataset_registry.json`) are tracked.
- **Signer B** — the held-out test session — is **never** used for training (`training_allowed: false`) and their captures stay local. This is enforced by an automated test, not just by convention.
- The external validation set has an unknown licence: it stays local and serves as a development diagnostic, never as a publishable final test.
- ASL datasets are not used as LSF ground truth. They are a different language.
- The recognition model is an educational aid. It is not a substitute for a qualified interpreter.

Collection protocol, known difficulties and phase-gate criteria: [ROAD.md](ROAD.md).

</details>

## 📄 Licence

Released under the **Signs Personal Source-Available License** — see **[LICENSE](LICENSE)**.

In short: you may read, study, modify and share this project **for non-commercial purposes**, keeping the same licence and the attribution notices. **Commercial rights are reserved to the author**; commercial use requires a separate written licence.

> [!NOTE]
> This is deliberately *not* an OSI-approved open source licence: it restricts commercial use.

Third-party material keeps its own, often more permissive, terms — alphabet illustrations by **Clairette** via Wikimedia Commons (**CC BY-SA**), hand detection by **MediaPipe** (Google, Apache 2.0). Full details in **[ATTRIBUTIONS.md](ATTRIBUTIONS.md)**.
