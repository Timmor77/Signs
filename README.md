<div align="center">

# ✋ Signs

**Learn the French Sign Language alphabet — with a model that corrects you in real time, entirely in your browser.**

*100% on-device recognition · no image ever leaves the machine · 147 KB model*

React · Vite · Django REST · MediaPipe · ONNX Runtime Web · scikit-learn

[Français](README.fr.md) · **English**

</div>

---

Signs is a source-available platform for learning fingerspelling — the manual alphabet — in **LSF** (*Langue des Signes Française*, French Sign Language). The premise fits in one sentence: **you form a letter in front of your webcam, and a neural network tells you in real time whether it's the right one — without a single frame leaving your computer.**

This is not a commercial product, nor a claim to "translate sign language". It is a carefully built, fast and transparent learning tool, backed by genuine research work on a hard problem: **making a gesture model work on a person it has never seen.**

## ✨ What it does

- 🎥 **Live recognition** — MediaPipe locates 21 hand landmarks, a 147 KB ONNX MLP classifies the letter at ~30 fps, and a rolling average stabilises the prediction. A letter validates once you hold it.
- 📚 **A real curriculum** — 12 progressive lessons (teaching content, letter cards, graded quizzes), not empty shells. Quiz answers feed genuine mastery tracking.
- 🔤 **Visual dictionary** — all 26 handshapes, illustrated and searchable, each linking straight into camera practice.
- 🔒 **Private by design** — the camera transmits nothing. The model is served statically and runs client-side.
- 👤 **Accounts & progress** — Django REST API: sign-up, sessions, mastery, reviews, practice streak.

## 🎯 The real challenge: generalising to someone else

Recognising **one** person's letters is easy — you hit 99% on your own author quickly. The research problem is **cross-signer generalisation**: a model overfitted to one hand collapses on another.

To tackle it honestly, **an entire signer was held out of training** and kept as the final test. Seven protocols were compared (leave-one-session-out cross-validation, multi-seed ensembles, TTA, geometric features, temperature calibration, *unknown* rejection).

The headline finding is **counter-intuitive**:

> Hand-crafted geometric features (inter-finger distances, angles, curvatures) **improve** the single-signer metric but **degrade** transfer to a different person — they memorise the author's hand morphology. It is the **63 raw normalised coordinates** that generalise best. Optimising the conventional metric (LOSO) would have selected the *wrong* model — which is precisely why the held-out-person test was indispensable.

| Metric | Result |
|---|---:|
| Accuracy on a person **never seen** during training | **95.7%** (22/23) |
| Python (scikit-learn) ↔ browser (ONNX) parity gap | **2.4 × 10⁻⁷** |
| Deployed model size | **147 KB** |
| Throughput on commodity hardware | **~30 fps** |

> ⚠️ **Methodological honesty.** The test signer is *semi-independent* (they may have learned by copying the training style), n = 23 letters per person, so one error = 4.3 points. This is a prototype validated on two signers, not a multi-population guarantee. The three dynamic letters `J`, `P`, `Z` await a temporal model.

The full V1 → V13 experiment log lives in **[EXPERIMENTS.md](EXPERIMENTS.md)**, with detailed reports (protocols, per-letter errors, charts) in **[`reports/`](reports/)**.

## 🧠 How it works

```
Webcam ─▶ MediaPipe Hand Landmarker ─▶ 21 3D points ─▶ normalisation
                                                          (wrist + palm scale)
                                                                │
   validated letter ◀─ rolling average ◀─ ONNX MLP (192→96) ◀──┘
       (held 12 frames)                    23 static letters
```

- **Extraction** — MediaPipe (WebAssembly) emits 21 landmarks per hand, re-centred on the wrist and scaled by palm size, making them invariant to position and distance in frame.
- **Classification** — a scikit-learn MLP (84 features → 23 classes) exported to ONNX and executed by `onnxruntime-web`. **Parity** between training-time Python inference and browser inference is verified at 2.4 × 10⁻⁷ (`await window.__signesParity()` in the console on the camera page).
- **Stabilisation** — 9-frame aggregation for top-1/top-3, validation after 12 stable frames. Temporal aggregation does the job that ensembling and TTA failed to do.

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

**Backend** (from the repo root):

```bash
uv run python apps/api/manage.py migrate
uv run python apps/api/manage.py seed_content
uv run python apps/api/manage.py runserver 127.0.0.1:8000
```

**Frontend** (second terminal):

```bash
cd apps/web && npm run dev -- --port 4173
```

Open http://localhost:4173. Without `POSTGRES_HOST`, Django falls back to SQLite automatically.

### Checks

```bash
uv run pytest -q
cd apps/web && npm run build
```

## 🔬 Reproducing the research

Each experiment re-runs from the repo root (requires the local data + `--group ml`):

```bash
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_loso_v7        # LOSO protocol
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_geo_v8         # geometric features
uv run --group ml --cache-dir .uv-cache python -m ml.evaluate_signer_independent_v12  # held-out person test
uv run --group ml --cache-dir .uv-cache python -m ml.train_static_features_v13   # feature verdict (3-way)
uv run --group ml --cache-dir .uv-cache python -m ml.export_web_model            # ONNX export + parity
```

## 📦 Data & ethics

- **Training videos and features are not version-controlled** (see `.gitignore`). Only the code, reports, deployed model and dataset *governance* file (`Data/manifests/dataset_registry.json`) are tracked.
- **Signer B** (the held-out test session) is **never** used for training (`training_allowed: false`) and their data stays local.
- The external validation set has an unknown licence: it stays local and serves as a development diagnostic, never as a publishable final test.
- ASL datasets are not used as LSF ground truth.

Collection protocol, known difficulties and phase-gate criteria: see **[ROAD.md](ROAD.md)**.

## 📄 Licence

Released under the **Signs Personal Source-Available License** — see **[LICENSE](LICENSE)**.

In short: you may read, study, modify and share this project **for non-commercial purposes**, keeping the same licence and the attribution notices. **Commercial rights are reserved to the author**; commercial use requires a separate written licence.

> This is deliberately *not* an OSI-approved open source licence: it restricts commercial use.

Third-party material keeps its own, often more permissive, terms — alphabet illustrations by **Clairette** via Wikimedia Commons (**CC BY-SA**), hand detection by **MediaPipe** (Google, Apache 2.0). Full details in **[ATTRIBUTIONS.md](ATTRIBUTIONS.md)**.
