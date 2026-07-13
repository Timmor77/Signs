import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Camera,
  ChartDonut,
  Check,
  Clock,
  Compass,
  House,
  List,
  MagnifyingGlass,
  Play,
  Repeat,
  UserCircle,
  X,
} from "@phosphor-icons/react";
import { api } from "./api";

const NAV_ITEMS = [
  { id: "accueil", label: "Accueil", icon: House },
  { id: "apprendre", label: "Apprendre", icon: BookOpen },
  { id: "explorer", label: "Explorer", icon: Compass },
  { id: "camera", label: "Caméra", icon: Camera },
  { id: "profil", label: "Profil", icon: UserCircle },
];

const lessons = [
  ["01", "Bienvenue en LSF", "Comprendre la langue et sa culture", true],
  ["02", "Premiers gestes", "Posture, regard et espace", true],
  ["03", "Formes de base", "Préparer sa main avec précision", true],
  ["04", "Alphabet LSF", "Les formes de main essentielles", false],
  ["05", "Lettres A à F", "Observer puis reproduire", false],
  ["06", "Lettres G à L", "Gagner en fluidité", false],
];

function Sidebar({ active, onNavigate, open, onClose }) {
  return (
    <aside className={`sidebar ${open ? "is-open" : ""}`} aria-label="Navigation principale">
      <button className="mobile-close" onClick={onClose} aria-label="Fermer le menu"><X size={22} /></button>
      <button className="brand" onClick={() => onNavigate("accueil")} aria-label="Signes, accueil">
        <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
        <span>Signes</span>
      </button>
      <nav>
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={active === id ? "active" : ""} onClick={() => { onNavigate(id); onClose(); }}>
            <Icon size={22} weight={active === id ? "fill" : "regular"} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className="streak"><span>3</span><p>jours de<br />régularité</p></div>
        <button className="collapse" aria-label="Réduire la navigation"><ArrowRight size={17} /></button>
      </div>
    </aside>
  );
}

function Dashboard({ onNavigate, onLesson, user, summary, onAuth }) {
  const name = user?.first_name || "Alex";
  return (
    <section className="dashboard page-enter">
      <header className="topbar">
        <div><p>{user ? `Bonjour ${name}` : "Mode découverte"}</p><span>{user ? "Ravi de vous revoir." : "Votre progression reste sur cet appareil."}</span></div>
        {user ? <button className="avatar" onClick={() => onNavigate("profil")} aria-label="Ouvrir le profil">{name[0].toUpperCase()}</button> : <button className="auth-link" onClick={onAuth}>Créer mon compte</button>}
      </header>

      <div className="lesson-hero">
        <div className="hero-copy">
          <p className="eyebrow">Aujourd’hui</p>
          <div className="motion-line" aria-hidden="true"><i /></div>
          <p className="lesson-count">Leçon 4 sur 12</p>
          <h1>Alphabet <span>LSF</span></h1>
          <h2>Les formes de main essentielles</h2>
          <div className="progress" aria-label="Progression : leçon 4 sur 12">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => <span key={n} className={n <= 4 ? "done" : ""}>{n < 4 ? <Check size={12} weight="bold" /> : n}</span>)}
          </div>
          <div className="primary-row">
            <button className="primary" onClick={onLesson}><Play size={21} weight="fill" />Continuer <ArrowRight size={20} /></button>
            <span><Clock size={19} /> Environ 12 min</span>
          </div>
          <div className="quick-actions">
            <button onClick={() => onNavigate("apprendre")}><Repeat size={22} /><span><strong>{summary?.due_reviews ?? 8} signes à revoir</strong><small>Révisions du jour</small></span><ArrowRight size={20} /></button>
            <button onClick={() => onNavigate("camera")}><Camera size={22} /><span><strong>Séance caméra</strong><small>S’entraîner en direct</small></span><ArrowRight size={20} /></button>
          </div>
        </div>
        <div className="hero-visual" aria-label="Deux mains réalisant des signes">
          <img src="/hero-hands.png" alt="Mains réalisant une forme de l’alphabet LSF" />
          <div className="blue-plane" aria-hidden="true" />
          <div className="coral-dot" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

function Learn({ onLesson }) {
  return <section className="content-page page-enter"><p className="eyebrow">Votre parcours</p><h1>Apprendre, à votre rythme.</h1><p className="lead">Un parcours structuré pour comprendre, observer et pratiquer la LSF avec confiance.</p><div className="lesson-list">{lessons.map(([n, title, text, complete], i) => <button key={n} onClick={i === 3 ? onLesson : undefined} className={i === 3 ? "current" : ""}><span className="lesson-number">{complete ? <Check size={18} /> : n}</span><span><strong>{title}</strong><small>{text}</small></span><span className="lesson-state">{complete ? "Terminé" : i === 3 ? "Continuer" : "À venir"}</span></button>)}</div></section>;
}

function Explore() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const [query, setQuery] = useState("");
  return <section className="content-page page-enter"><p className="eyebrow">Dictionnaire</p><h1>Explorer les signes.</h1><p className="lead">Retrouvez rapidement une lettre ou un mot et observez chaque mouvement.</p><label className="search"><MagnifyingGlass size={21} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un signe…" /></label><div className="alphabet-grid">{alphabet.filter(l => l.toLowerCase().includes(query.toLowerCase())).map((l, i) => <button key={l} style={{ "--delay": `${i * 20}ms` }}><span>{l}</span><small>Voir le signe</small></button>)}</div></section>;
}

function CameraPractice() {
  const [state, setState] = useState("idle");
  const start = async () => {
    try { setState("loading"); const stream = await navigator.mediaDevices.getUserMedia({ video: true }); const video = document.querySelector("#practice-video"); video.srcObject = stream; setState("live"); }
    catch { setState("denied"); }
  };
  useEffect(() => () => { const video = document.querySelector("#practice-video"); video?.srcObject?.getTracks().forEach(t => t.stop()); }, []);
  return <section className="content-page camera-page page-enter"><p className="eyebrow">Pratique caméra</p><h1>À vous de signer.</h1><p className="lead">Votre image reste sur cet appareil. Positionnez votre main dans le cadre, puis reproduisez la lettre.</p><div className="camera-stage"><video id="practice-video" autoPlay playsInline muted /><div className={`camera-empty ${state === "live" ? "hidden" : ""}`}><Camera size={38} /><strong>{state === "denied" ? "Accès à la caméra refusé" : "Caméra prête quand vous l’êtes"}</strong><span>{state === "denied" ? "Autorisez la caméra dans votre navigateur puis réessayez." : "Aucune image n’est envoyée ou enregistrée."}</span><button onClick={start} disabled={state === "loading"}>{state === "loading" ? "Connexion…" : state === "denied" ? "Réessayer" : "Activer la caméra"}</button></div><div className="hand-guide" aria-hidden="true" /></div><div className="camera-tip"><span className="letter">L</span><div><strong>Formez la lettre L</strong><small>Index vers le haut, pouce ouvert sur le côté.</small></div></div></section>;
}

function Profile({ user, summary, onAuth, onLogout }) {
  if (!user) return <section className="content-page page-enter"><p className="eyebrow">Votre espace</p><h1>Gardez votre progression.</h1><p className="lead">Créez gratuitement un compte pour retrouver vos leçons, vos révisions et vos résultats sur tous vos appareils.</p><button className="primary profile-auth" onClick={onAuth}>Créer mon compte <ArrowRight size={19} /></button></section>;
  const seconds = summary?.practice_seconds || 0;
  const duration = `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60).toString().padStart(2, "0")}`;
  return <section className="content-page page-enter"><p className="eyebrow">Votre espace</p><h1>Profil & progression.</h1><p className="lead">Retrouvez vos habitudes d’apprentissage et adaptez l’expérience à vos besoins.</p><div className="profile-summary"><div className="profile-initial">{(user.first_name || user.email)[0].toUpperCase()}</div><div><h2>{user.first_name || "Apprenant Signes"}</h2><p>{user.email} · Niveau {user.level === "beginner" ? "débutant" : user.level}</p></div></div><div className="stats"><div><ChartDonut size={28} /><strong>{summary?.completion_percent ?? 0}%</strong><span>du parcours terminé</span></div><div><BookOpen size={28} /><strong>{summary?.mastered_signs ?? 0}</strong><span>signes maîtrisés</span></div><div><Clock size={28} /><strong>{duration}</strong><span>de pratique</span></div></div><div className="profile-buttons"><button className="settings-button">Gérer mes préférences <ArrowRight size={19} /></button><button className="logout-button" onClick={onLogout}>Se déconnecter</button></div></section>;
}

function LessonModal({ onClose, onComplete }) {
  const [step, setStep] = useState(1);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="lesson-modal" role="dialog" aria-modal="true" aria-labelledby="lesson-title"><button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={22} /></button><p className="eyebrow">Alphabet LSF · Étape {step} sur 3</p><h2 id="lesson-title">La forme de la lettre L</h2><p>Observez l’angle entre l’index et le pouce. Les autres doigts restent repliés sans tension.</p><div className="lesson-demo"><img src="/hero-hands.png" alt="Démonstration de la lettre L en LSF" /></div><div className="modal-actions"><span>{step === 1 ? "Observer" : step === 2 ? "Comprendre" : "Pratiquer"}</span><button onClick={() => step < 3 ? setStep(step + 1) : onComplete()}>{step < 3 ? "Étape suivante" : "Terminer"}<ArrowRight size={18} /></button></div></section></div>;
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
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="modal-close" onClick={onClose} aria-label="Fermer"><X size={22} /></button><p className="eyebrow">Votre espace Signes</p><h2 id="auth-title">{mode === "register" ? "Commencer gratuitement" : "Heureux de vous revoir"}</h2><p>{mode === "register" ? "Sauvegardez votre progression et reprenez sur tous vos appareils." : "Connectez-vous pour retrouver votre parcours."}</p><form onSubmit={submit}>{mode === "register" && <label>Prénom<input required autoComplete="given-name" value={form.first_name} onChange={(e) => setForm({...form, first_name:e.target.value})} /></label>}<label>Adresse email<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({...form, email:e.target.value})} /></label><label>Mot de passe<input required minLength={10} type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={form.password} onChange={(e) => setForm({...form, password:e.target.value})} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="auth-submit" disabled={loading}>{loading ? "Un instant…" : mode === "register" ? "Créer mon compte" : "Se connecter"}<ArrowRight size={18} /></button></form><button className="auth-switch" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>{mode === "register" ? "J’ai déjà un compte" : "Créer un nouveau compte"}</button></section></div>;
}

export function App() {
  const [active, setActive] = useState("accueil");
  const [menuOpen, setMenuOpen] = useState(false);
  const [lessonOpen, setLessonOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [progress, setProgress] = useState(null);
  const refreshProgress = async () => { if (user) setProgress(await api("/progress/")); };
  useEffect(() => { api("/auth/me/").then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => { if (user) api("/progress/").then(setProgress).catch(() => {}); else setProgress(null); }, [user]);
  const logout = async () => { await api("/auth/logout/", { method: "POST" }); setUser(null); setActive("accueil"); };
  const completeLesson = async () => {
    const lessonId = progress?.lessons?.[3]?.lesson?.id;
    if (user && lessonId) { await api(`/progress/${lessonId}/`, { method: "PATCH", body: { status: "completed", current_step: 3, score: 100, mastery: 0.8 } }); await refreshProgress(); }
    setLessonOpen(false);
  };
  const screen = active === "accueil" ? <Dashboard onNavigate={setActive} onLesson={() => setLessonOpen(true)} user={user} summary={progress?.summary} onAuth={() => setAuthOpen(true)} /> : active === "apprendre" ? <Learn onLesson={() => setLessonOpen(true)} /> : active === "explorer" ? <Explore /> : active === "camera" ? <CameraPractice /> : <Profile user={user} summary={progress?.summary} onAuth={() => setAuthOpen(true)} onLogout={logout} />;
  return <div className="app-shell"><button className="menu-button" onClick={() => setMenuOpen(true)} aria-label="Ouvrir le menu"><List size={24} /></button><Sidebar active={active} onNavigate={setActive} open={menuOpen} onClose={() => setMenuOpen(false)} /><main>{screen}</main>{menuOpen && <button className="menu-scrim" onClick={() => setMenuOpen(false)} aria-label="Fermer le menu" />}{lessonOpen && <LessonModal onClose={() => setLessonOpen(false)} onComplete={completeLesson} />}{authOpen && <AuthModal onClose={() => setAuthOpen(false)} onSuccess={(account) => { setUser(account); setAuthOpen(false); }} />}</div>;
}
