import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Camera,
  ChartDonut,
  Check,
  Clock,
  Compass,
  Cpu,
  GithubLogo,
  HandWaving,
  House,
  Info,
  List,
  MagnifyingGlass,
  Play,
  Repeat,
  ShieldCheck,
  Sparkle,
  UserCircle,
  X,
} from "@phosphor-icons/react";
import { api } from "./api";
import { CameraPractice } from "./CameraPractice";
import { DYNAMIC_LETTERS } from "./recognition/staticAlphabet";
import { ALPHABET_IMAGES_READY, ALPHABET_IMAGE_CREDIT, LETTERS, lessonContent, letterImagePath } from "./content/curriculum";
import { FALLBACK_LESSONS } from "./content/catalog";
import { clearLocalProgress, markLocalCompleted, readLocalProgress } from "./progressStore";

const NAV_ITEMS = [
  { id: "accueil", label: "Accueil", icon: House },
  { id: "apprendre", label: "Apprendre", icon: BookOpen },
  { id: "explorer", label: "Explorer", icon: Compass },
  { id: "camera", label: "Caméra", icon: Camera },
  { id: "apropos", label: "À propos", icon: Info },
  { id: "profil", label: "Profil", icon: UserCircle },
];

const lessonStatus = (lesson) => lesson?.progress?.status || "not_started";

function TwoToneTitle({ text }) {
  const words = (text || "").trim().split(/\s+/);
  const tail = words.pop() || "";
  const head = words.join(" ");
  return <h1>{head && <>{head} </>}<span>{tail}</span></h1>;
}

function Sidebar({ active, onNavigate, open, onClose, collapsed, onToggleCollapse, streak }) {
  return (
    <aside className={`sidebar ${open ? "is-open" : ""} ${collapsed ? "is-collapsed" : ""}`} aria-label="Navigation principale">
      <button className="mobile-close" onClick={onClose} aria-label="Fermer le menu"><X size={22} /></button>
      <button className="brand" onClick={() => onNavigate("accueil")} aria-label="Signs, accueil">
        <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
        <span className="brand-name">Signs</span>
      </button>
      <nav>
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={active === id ? "active" : ""} title={collapsed ? label : undefined} onClick={() => { onNavigate(id); onClose(); }}>
            <Icon size={22} weight={active === id ? "fill" : "regular"} />
            <span className="nav-label">{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        {streak != null && <div className="streak"><span>{streak}</span><p>{streak > 1 ? "jours" : "jour"} de<br />régularité</p></div>}
        <button className="collapse" onClick={onToggleCollapse} aria-label={collapsed ? "Déployer la navigation" : "Réduire la navigation"} aria-expanded={!collapsed}><ArrowRight size={17} /></button>
      </div>
    </aside>
  );
}

function Dashboard({ onNavigate, onOpenLesson, user, summary, onAuth, lessons, current, currentIndex }) {
  const name = user?.first_name || "";
  return (
    <section className="dashboard page-enter">
      <header className="topbar">
        <div><p>{user ? `Bonjour ${name}` : "Mode découverte"}</p><span>{user ? "Ravi de vous revoir." : "Votre progression reste sur cet appareil."}</span></div>
        {/* Sans backend joignable, `onAuth` est nul : proposer un compte
            aboutirait a un formulaire qui echoue. On ne l'affiche pas. */}
        {user ? <button className="avatar" onClick={() => onNavigate("profil")} aria-label="Ouvrir le profil">{(name || user.email)[0].toUpperCase()}</button>
          : onAuth ? <button className="auth-link" onClick={onAuth}>Créer mon compte</button> : null}
      </header>

      {current ? (
        <div className="lesson-hero">
          <div className="float-letters" aria-hidden="true"><span>l</span><span>s</span><span>f</span></div>
          <div className="hero-copy">
            <p className="eyebrow">Aujourd’hui</p>
            <div className="motion-line" aria-hidden="true"><i /></div>
            <p className="lesson-count">Leçon {currentIndex + 1} sur {lessons.length}</p>
            <TwoToneTitle text={current.title} />
            <h2>{current.subtitle}</h2>
            <div className="progress" aria-label={`Progression : leçon ${currentIndex + 1} sur ${lessons.length}`}>
              {lessons.map((lesson, index) => {
                const done = lessonStatus(lesson) === "completed";
                return <span key={lesson.id} className={done ? "done" : index === currentIndex ? "is-current" : ""}>{done ? <Check size={12} weight="bold" /> : index + 1}</span>;
              })}
            </div>
            <div className="primary-row">
              <button className="primary" onClick={() => onOpenLesson(current)}><Play size={21} weight="fill" />{lessonStatus(current) === "in_progress" ? "Continuer" : "Commencer"} <ArrowRight size={20} /></button>
              <span><Clock size={19} /> Environ {current.duration_minutes} min</span>
            </div>
            <div className="quick-actions">
              <button onClick={() => onNavigate("apprendre")}><Repeat size={22} /><span><strong>{summary?.due_reviews ?? 0} signes à revoir</strong><small>Révisions du jour</small></span><ArrowRight size={20} /></button>
              <button onClick={() => onNavigate("camera")}><Camera size={22} /><span><strong>Séance caméra</strong><small>S’entraîner en direct</small></span><ArrowRight size={20} /></button>
            </div>
          </div>
          <div className="hero-visual" aria-label="Deux mains réalisant des signes">
            <img src={`${import.meta.env.BASE_URL}hero-hands.png`} alt="Mains réalisant une forme de l’alphabet LSF" />
            <div className="blue-plane" aria-hidden="true" />
            <div className="coral-dot" aria-hidden="true" />
          </div>
        </div>
      ) : (
        <div className="lesson-hero"><div className="hero-copy"><p className="eyebrow">Aujourd’hui</p><h1>Chargement du parcours…</h1></div></div>
      )}
    </section>
  );
}

function Learn({ lessons, currentIndex, onOpenLesson }) {
  return (
    <section className="content-page page-enter">
      <p className="eyebrow">Votre parcours</p>
      <h1>Apprendre, <em>à votre rythme.</em></h1>
      <p className="lead">Un parcours structuré pour comprendre, observer et pratiquer la LSF avec confiance.</p>
      <div className="lesson-list">
        {lessons.map((lesson, index) => {
          const done = lessonStatus(lesson) === "completed";
          const current = index === currentIndex;
          const locked = !done && !current;
          const state = done ? "Terminé" : current ? "Continuer" : "À venir";
          return (
            <button key={lesson.id} style={{ "--i": index }} onClick={locked ? undefined : () => onOpenLesson(lesson)} disabled={locked} className={current ? "current" : ""}>
              <span className="lesson-number">{done ? <Check size={18} /> : String(index + 1).padStart(2, "0")}</span>
              <span><strong>{lesson.title}</strong><small>{lesson.subtitle}</small></span>
              <span className="lesson-state">{state}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Explore({ onPractice }) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const [query, setQuery] = useState("");
  const visible = alphabet.filter((l) => l.toLowerCase().includes(query.toLowerCase()));
  return (
    <section className="content-page page-enter">
      <p className="eyebrow">Dictionnaire</p>
      <h1>Explorer <em>les signes.</em></h1>
      <p className="lead">Retrouvez la configuration de chaque lettre, puis entraînez-vous directement devant la caméra.</p>
      <label className="search"><MagnifyingGlass size={21} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une lettre…" /></label>
      <div className="alphabet-grid">
        {visible.map((l, i) => {
          const dynamic = DYNAMIC_LETTERS.includes(l);
          return (
            <button
              key={l}
              style={{ "--delay": `${i * 25}ms` }}
              className={dynamic ? "is-dynamic" : ""}
              disabled={dynamic}
              onClick={dynamic ? undefined : () => onPractice(l)}
              title={dynamic ? `${l} — lettre en mouvement, reconnaissance à venir` : `Pratiquer la lettre ${l}`}
            >
              <span className="tile-media">
                {ALPHABET_IMAGES_READY
                  ? <img className="tile-img" src={letterImagePath(l)} alt={`Configuration de la main pour la lettre ${l} en LSF`} loading="lazy" />
                  : <span className="tile-glyph">{l}</span>}
                {dynamic && <span className="tile-motion"><HandWaving size={12} weight="fill" /> mouvement</span>}
              </span>
              <span className="tile-foot">
                <span className="tile-letter">{l}</span>
                <span className="tile-action">{dynamic ? "Bientôt" : "Pratiquer"}</span>
              </span>
              <span className="tile-hint">{LETTERS[l].tip}</span>
            </button>
          );
        })}
      </div>
      {ALPHABET_IMAGES_READY && <p className="grid-credit">{ALPHABET_IMAGE_CREDIT}</p>}
    </section>
  );
}

function About({ onNavigate }) {
  return (
    <section className="content-page about-page page-enter">
      <p className="eyebrow">Le projet</p>
      <h1>Apprendre la LSF, <em>en local et en direct.</em></h1>
      <p className="lead">Signs est une plateforme à code ouvert pour apprendre l’alphabet de la Langue des Signes Française. Sa particularité : un modèle de reconnaissance qui tourne <strong>entièrement dans votre navigateur</strong> et valide vos gestes en temps réel — sans qu’aucune image ne quitte votre appareil.</p>

      <div className="about-grid">
        <div className="about-card"><Cpu size={26} /><h3>100 % local</h3><p>MediaPipe extrait 21 points de la main, un réseau ONNX de 147 Ko prédit la lettre. Tout s’exécute côté client, à ~30 images/seconde.</p></div>
        <div className="about-card"><ShieldCheck size={26} /><h3>Respectueux de la vie privée</h3><p>La caméra n’envoie rien à aucun serveur. Aucune vidéo n’est stockée, transmise ni entraînée sur vos images.</p></div>
        <div className="about-card"><Sparkle size={26} /><h3>Parcours guidé</h3><p>Des leçons progressives, un dictionnaire visuel des 26 lettres et des quiz qui suivent votre maîtrise.</p></div>
      </div>

      <div className="about-challenge">
        <p className="eyebrow">Le vrai défi</p>
        <h2>Faire fonctionner le modèle sur <em>quelqu’un d’autre</em></h2>
        <p>Reconnaître les lettres d’<strong>une</strong> personne est facile. Le vrai problème de recherche, c’est la <strong>généralisation inter-signataires</strong> : un modèle qui atteint 99 % sur son propre auteur peut s’effondrer sur une main différente.</p>
        <p>Pour l’attaquer honnêtement, un signataire entier a été <strong>tenu à l’écart de l’entraînement</strong>. Sept protocoles ont été comparés (validation croisée, ensembles, features géométriques, calibration…). Résultat contre-intuitif : les <strong>features géométriques faites main dégradent</strong> le transfert vers une autre personne — elles mémorisent la morphologie du signataire. Ce sont les 63 coordonnées brutes normalisées qui généralisent le mieux.</p>
        <p>Le modèle actuel apprend des <strong>deux signataires</strong>. Sa capacité à généraliser est donc <strong>estimée par validation croisée</strong>, chaque personne étant retirée de l’entraînement à tour de rôle — et non mesurée sur lui-même.</p>
        <div className="about-stats">
          <div><strong>90,2 %</strong><span>estimation inter-signataires par validation croisée</span></div>
          <div><strong>7,2·10⁻⁷</strong><span>écart de parité entre Python et l’ONNX embarqué</span></div>
          <div><strong>147 Ko</strong><span>taille du modèle embarqué</span></div>
        </div>
      </div>

      <div className="about-credits">
        <p className="eyebrow">Code ouvert & crédits</p>
        <ul>
          <li><strong>Illustrations de l’alphabet</strong> — Clairette, via Wikimedia Commons, sous licence CC BY-SA.</li>
          <li><strong>Détection de la main</strong> — MediaPipe Hand Landmarker (Google), Apache 2.0.</li>
          <li><strong>Reconnaissance</strong> — réseau entraîné maison, exporté en ONNX et exécuté avec onnxruntime-web.</li>
          {/* L'AGPL demande que les utilisateurs d'une instance en ligne puissent
              obtenir le code : le lien « Code source » ci-dessous s'en charge. */}
          <li><strong>Ce projet</strong> — sous licence AGPL-3.0. Vous pouvez le réutiliser et le modifier, à condition d'en publier le code à votre tour.</li>
        </ul>
        <div className="about-actions">
          <button className="primary about-cta" onClick={() => onNavigate("camera")}><Camera size={19} weight="fill" /> Essayer la caméra <ArrowRight size={18} /></button>
          <a className="ghost about-repo" href="https://github.com/Timmor77/Signs" target="_blank" rel="noreferrer"><GithubLogo size={18} /> Code source</a>
        </div>
      </div>
    </section>
  );
}

function Profile({ user, summary, onAuth, onLogout, standalone }) {
  // Version demo : aucun serveur derriere, donc pas de compte a creer. Plutot
  // que d'ouvrir un formulaire voue a l'echec, on explique ou va la
  // progression et comment obtenir la version complete.
  if (!user && standalone) return <section className="content-page page-enter"><p className="eyebrow">Votre espace</p><h1>Démo <em>sans compte.</em></h1><p className="lead">Cette version publique tourne sans serveur : la reconnaissance s’exécute dans votre navigateur, et votre progression est enregistrée <strong>sur cet appareil uniquement</strong>. Elle disparaîtra si vous videz les données du site.</p><p className="lead">Les comptes, la synchronisation entre appareils et l’historique de révision demandent le backend Django du dépôt.</p><a className="ghost about-repo" href="https://github.com/Timmor77/Signs" target="_blank" rel="noreferrer"><GithubLogo size={18} /> Voir le code et l’installer</a></section>;
  if (!user) return <section className="content-page page-enter"><p className="eyebrow">Votre espace</p><h1>Gardez votre <em>progression.</em></h1><p className="lead">Créez gratuitement un compte pour retrouver vos leçons, vos révisions et vos résultats sur tous vos appareils.</p><button className="primary profile-auth" onClick={onAuth}>Créer mon compte <ArrowRight size={19} /></button></section>;
  const seconds = summary?.practice_seconds || 0;
  const duration = `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60).toString().padStart(2, "0")}`;
  return <section className="content-page page-enter"><p className="eyebrow">Votre espace</p><h1>Profil & <em>progression.</em></h1><p className="lead">Retrouvez vos habitudes d’apprentissage et adaptez l’expérience à vos besoins.</p><div className="profile-summary"><div className="profile-initial">{(user.first_name || user.email)[0].toUpperCase()}</div><div><h2>{user.first_name || "Apprenant"}</h2><p>{user.email} · Niveau {user.level === "beginner" ? "débutant" : user.level}</p></div></div><div className="stats"><div><ChartDonut size={28} /><strong>{summary?.completion_percent ?? 0}%</strong><span>du parcours terminé</span></div><div><BookOpen size={28} /><strong>{summary?.mastered_signs ?? 0}</strong><span>signes maîtrisés</span></div><div><Clock size={28} /><strong>{duration}</strong><span>de pratique</span></div></div><div className="profile-buttons"><button className="settings-button">Gérer mes préférences <ArrowRight size={19} /></button><button className="logout-button" onClick={onLogout}>Se déconnecter</button></div></section>;
}

function StepBody({ step, onPractice }) {
  if (step.type === "read") {
    return (
      <div className="step step-read">
        <p className="eyebrow">{step.tag}</p>
        <h2>{step.title}</h2>
        {step.body.map((paragraph, i) => <p key={i} className="step-para">{paragraph}</p>)}
      </div>
    );
  }
  if (step.type === "letter") {
    const info = LETTERS[step.letter];
    return (
      <div className="step step-letter">
        <div className="letter-visual">
          <div className={`letter-plate ${info.dynamic ? "is-dynamic" : ""}`}>
            {ALPHABET_IMAGES_READY
              ? <img src={letterImagePath(step.letter)} alt={`Configuration de la lettre ${step.letter} en LSF`} />
              : step.letter}
          </div>
          {ALPHABET_IMAGES_READY && <small className="letter-credit">{ALPHABET_IMAGE_CREDIT}</small>}
        </div>
        <div className="letter-copy">
          <p className="eyebrow">{info.dynamic ? "Lettre en mouvement" : "Forme de la main"}</p>
          <h2>La lettre {step.letter}</h2>
          <p className="step-para">{info.detail}</p>
          {info.dynamic
            ? <p className="letter-soon"><Sparkle size={16} /> Cette lettre demande un mouvement — la caméra la validera avec le modèle temporel.</p>
            : <button className="ghost step-cta" onClick={() => onPractice(step.letter)}><Camera size={17} /> Signer maintenant</button>}
        </div>
      </div>
    );
  }
  if (step.type === "sign") {
    return (
      <div className="step step-letter">
        <div className="letter-visual">
          <div className="letter-plate is-number">{step.glyph}</div>
        </div>
        <div className="letter-copy">
          <p className="eyebrow">{step.eyebrow}</p>
          <h2>{step.title}</h2>
          <p className="step-para">{step.detail}</p>
        </div>
      </div>
    );
  }
  if (step.type === "practice") {
    return (
      <div className="step step-practice">
        <div className="practice-badge" aria-hidden="true"><Camera size={30} /></div>
        <h2>{step.title}</h2>
        <p className="step-para">{step.body}</p>
        <div className="practice-letters">{step.letters.slice(0, 14).map((l) => <span key={l}>{l}</span>)}</div>
        <button className="primary step-open-camera" onClick={() => onPractice(step.letters[0])}><Camera size={19} weight="fill" /> Ouvrir la caméra <ArrowRight size={18} /></button>
      </div>
    );
  }
  return null;
}

function QuizStep({ step, picked, onChoose }) {
  const answered = picked !== null;
  return (
    <div className="step step-quiz">
      <p className="eyebrow">Quiz</p>
      {step.hint && <div className="quiz-hint">{step.hint}</div>}
      <h2>{step.prompt}</h2>
      <div className="quiz-options" role="listbox">
        {step.options.map((option, i) => {
          const state = !answered ? "" : option.correct ? "correct" : i === picked ? "wrong" : "dim";
          return (
            <button key={i} role="option" aria-selected={i === picked} className={`quiz-option ${state}`}
              disabled={answered} onClick={() => onChoose(i)}>
              <span className="quiz-mark" aria-hidden="true">{answered && option.correct ? <Check size={16} weight="bold" /> : answered && i === picked ? <X size={15} weight="bold" /> : String.fromCharCode(65 + i)}</span>
              {option.text}
            </button>
          );
        })}
      </div>
      {answered && <p className={`quiz-explain ${step.options[picked].correct ? "ok" : "ko"}`}>{step.options[picked].correct ? "Bravo ! " : "Pas tout à fait. "}{step.explain}</p>}
    </div>
  );
}

function LessonPlayer({ lesson, onClose, onComplete, onPractice, onAttempt }) {
  const steps = useMemo(() => lessonContent(lesson.slug) || [
    { type: "read", tag: "Leçon", title: lesson.title, body: [lesson.subtitle || "Contenu bientôt disponible."] },
  ], [lesson.slug, lesson.title, lesson.subtitle]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const step = steps[index];
  const picked = answers[index] ?? null;
  const last = index === steps.length - 1;
  const blocked = step.type === "quiz" && picked === null;

  const choose = (i) => {
    if (answers[index] != null) return;
    setAnswers((prev) => ({ ...prev, [index]: i }));
    onAttempt?.(step.options[i].correct);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="lesson-modal lesson-player" role="dialog" aria-modal="true" aria-labelledby="player-title">
        <button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={22} /></button>
        <div className="player-top">
          <p className="player-context" id="player-title">{lesson.title} · Étape {index + 1} sur {steps.length}</p>
          <div className="step-track" aria-hidden="true">{steps.map((_, i) => <span key={i} className={i < index ? "done" : i === index ? "here" : ""} />)}</div>
        </div>
        <div className="player-body">
          {step.type === "quiz"
            ? <QuizStep step={step} picked={picked} onChoose={choose} />
            : <StepBody step={step} onPractice={onPractice} />}
        </div>
        <div className="player-foot">
          <button className="ghost player-back" disabled={index === 0} onClick={() => setIndex(index - 1)}>Précédent</button>
          <button className="player-next" disabled={blocked} onClick={() => last ? onComplete() : setIndex(index + 1)}>
            {last ? "Terminer" : "Suivant"}<ArrowRight size={18} />
          </button>
        </div>
      </section>
    </div>
  );
}

function AuthModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState("register");
  const [form, setForm] = useState({ first_name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (event) => {
    event.preventDefault(); setError(""); setLoading(true);
    try { const user = await api(`/auth/${mode === "register" ? "register" : "login"}/`, { method: "POST", body: form }); onSuccess(user); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={22} /></button><p className="eyebrow">Votre espace Signs</p><h2 id="auth-title">{mode === "register" ? "Commencer gratuitement" : "Heureux de vous revoir"}</h2><p>{mode === "register" ? "Sauvegardez votre progression et reprenez sur tous vos appareils." : "Connectez-vous pour retrouver votre parcours."}</p><form onSubmit={submit}>{mode === "register" && <label>Prénom<input required autoComplete="given-name" value={form.first_name} onChange={(e) => setForm({...form, first_name:e.target.value})} /></label>}<label>Adresse email<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({...form, email:e.target.value})} /></label><label>Mot de passe<input required minLength={10} type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={form.password} onChange={(e) => setForm({...form, password:e.target.value})} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="auth-submit" disabled={loading}>{loading ? "Un instant…" : mode === "register" ? "Créer mon compte" : "Se connecter"}<ArrowRight size={18} /></button></form><button className="auth-switch" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>{mode === "register" ? "J’ai déjà un compte" : "Créer un nouveau compte"}</button></section></div>;
}

export function App() {
  const [active, setActive] = useState("accueil");
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [practiceLetter, setPracticeLetter] = useState(null);
  const [activeLesson, setActiveLesson] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [progress, setProgress] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [localDone, setLocalDone] = useState(readLocalProgress);
  // `standalone` = aucun backend joignable. C'est le cas de la demo statique
  // publiee sur GitHub Pages, et celui d'un Django arrete en developpement.
  // Tout ce qui ne dependait pas du serveur doit continuer de fonctionner ;
  // seules les fonctions de compte disparaissent, au lieu d'echouer.
  const [standalone, setStandalone] = useState(false);

  const refreshProgress = async () => { if (user) setProgress(await api("/progress/")); };
  useEffect(() => { api("/auth/me/").then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => {
    api("/courses/")
      .then((data) => setCatalog(data.courses.flatMap((course) => course.lessons)))
      // Sans catalogue de secours, la demo affichait un parcours vide : les
      // lecons sont embarquees dans le bundle, la progression reste locale.
      .catch(() => { setCatalog(FALLBACK_LESSONS); setStandalone(true); });
  }, []);
  useEffect(() => { if (user) api("/progress/").then(setProgress).catch(() => {}); else setProgress(null); }, [user]);
  // A la connexion, on remonte ce qui a ete termine hors compte plutot que de
  // le perdre en silence. Une fois transmis, le relais local est vide.
  useEffect(() => {
    if (!user) return;
    const pending = readLocalProgress();
    if (!pending.length) return;
    (async () => {
      for (const lessonId of pending) {
        try {
          await api(`/progress/${lessonId}/`, { method: "PATCH", body: { status: "completed", current_step: 3, score: 100, mastery: 0.8 } });
        } catch { /* lecon inconnue du serveur : on l'ignore sans bloquer les autres */ }
      }
      clearLocalProgress();
      setLocalDone([]);
      api("/progress/").then(setProgress).catch(() => {});
    })();
  }, [user]);

  // Sans compte, la progression vient du stockage local : le parcours doit
  // s'ouvrir et se retenir sans inscription. Des qu'un compte existe, le
  // serveur redevient seul juge.
  const lessons = useMemo(() => {
    const byLesson = new Map((progress?.lessons || []).map((entry) => [entry.lesson.id, entry]));
    return catalog.map((lesson) => ({
      ...lesson,
      progress: user
        ? byLesson.get(lesson.id) || null
        : localDone.includes(lesson.id) ? { status: "completed" } : null,
    }));
  }, [catalog, progress, user, localDone]);
  const currentIndex = useMemo(() => {
    const idx = lessons.findIndex((lesson) => lessonStatus(lesson) !== "completed");
    return idx === -1 ? Math.max(0, lessons.length - 1) : idx;
  }, [lessons]);
  const current = lessons[currentIndex] || null;

  const logout = async () => { await api("/auth/logout/", { method: "POST" }); setUser(null); setActive("accueil"); };
  const recordAttempt = async (correct) => {
    if (!user || !activeLesson?.id) return;
    try { await api("/attempts/", { method: "POST", body: { lesson_id: activeLesson.id, kind: "quiz", correct, duration_seconds: 8 } }); } catch { /* silencieux : le quiz reste jouable hors-ligne */ }
  };
  const completeLesson = async () => {
    if (!user) {
      if (activeLesson?.id) setLocalDone(markLocalCompleted(activeLesson.id));
      setActiveLesson(null);
      return;
    }
    if (activeLesson?.id) { await api(`/progress/${activeLesson.id}/`, { method: "PATCH", body: { status: "completed", current_step: 3, score: 100, mastery: 0.8 } }); await refreshProgress(); }
    setActiveLesson(null);
  };
  const goToCamera = (letter = null) => { setActiveLesson(null); setPracticeLetter(letter); setActive("camera"); };

  const screen = active === "accueil"
    ? <Dashboard onNavigate={setActive} onOpenLesson={setActiveLesson} user={user} summary={progress?.summary} onAuth={standalone ? null : () => setAuthOpen(true)} lessons={lessons} current={current} currentIndex={currentIndex} />
    : active === "apprendre" ? <Learn lessons={lessons} currentIndex={currentIndex} onOpenLesson={setActiveLesson} />
    : active === "explorer" ? <Explore onPractice={goToCamera} />
    : active === "camera" ? <CameraPractice initialLetter={practiceLetter} />
    : active === "apropos" ? <About onNavigate={setActive} />
    : <Profile user={user} summary={progress?.summary} onAuth={standalone ? null : () => setAuthOpen(true)} onLogout={logout} standalone={standalone} />;

  return (
    <div className={`app-shell ${collapsed ? "nav-collapsed" : ""}`}>
      <button className="menu-button" onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu"><List size={24} /></button>
      <Sidebar active={active} onNavigate={setActive} open={menuOpen} onClose={() => setMenuOpen(false)} collapsed={collapsed} onToggleCollapse={() => setCollapsed(!collapsed)} streak={user ? (progress?.summary?.streak_days ?? 0) : null} />
      <main>{screen}</main>
      {menuOpen && <button className="menu-scrim" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu" />}
      {activeLesson && <LessonPlayer lesson={activeLesson} onClose={() => setActiveLesson(null)} onComplete={completeLesson} onPractice={(letter) => goToCamera(letter)} onAttempt={recordAttempt} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSuccess={(account) => { setUser(account); setAuthOpen(false); }} />}
    </div>
  );
}
