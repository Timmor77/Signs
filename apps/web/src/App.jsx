import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpenText, ChartBar, HandWaving, VideoCamera } from "@phosphor-icons/react";
import { connect, currentUser, loadCatalog, push, signOut } from "./account.js";
import { AuthDialog } from "./components/AuthDialog.jsx";
import { LanguageSwitch } from "./components/LanguageSwitch.jsx";
import { FALLBACK_LESSONS, localizeLessons } from "./content/catalog.js";
import { About } from "./pages/About.jsx";
import { Alphabet, LetterPage } from "./pages/Alphabet.jsx";
import { Home } from "./pages/Home.jsx";
import { LessonPage } from "./pages/Lesson.jsx";
import { PathPage } from "./pages/Path.jsx";
import { ProgressPage } from "./pages/Progress.jsx";
import { Studio } from "./pages/Studio.jsx";
import { dueLetters } from "./progress.js";
import { href, parseHash, useHash } from "./router.js";
import { useStore, useTexts } from "./store.js";

const NAVIGATION = [
  { page: "lecons", icon: BookOpenText },
  { page: "alphabet", icon: HandWaving },
  { page: "camera", icon: VideoCamera },
  { page: "progres", icon: ChartBar },
];

export function Logo() {
  return (
    <svg className="logo-mark" viewBox="-3 0 32 32" aria-hidden="true">
      <rect className="logo-thumb" x="1.6" y="15" width="5" height="13" rx="2.5" transform="rotate(-20 4 28)" />
      <rect x="9" y="8" width="5" height="20" rx="2.5" /><rect x="16" y="3" width="5" height="25" rx="2.5" /><rect x="23" y="7" width="5" height="21" rx="2.5" />
    </svg>
  );
}

function Navigation({ page, due }) {
  const t = useTexts();
  return (
    <nav className="nav" aria-label={t.site.navigation}>
      {NAVIGATION.map(({ page: target, icon: Icon }) => {
        const active = page === target || (page === "lecon" && target === "lecons");
        return (
          <a key={target} href={href(target)} aria-current={active ? "page" : undefined}>
            <Icon size={22} weight={active ? "fill" : "regular"} aria-hidden="true" />
            <span>{t.menu[target]}</span>
            {target === "progres" && due > 0 && <b className="badge" aria-label={t.site.dueLetters(due)}>{due}</b>}
          </a>
        );
      })}
    </nav>
  );
}

function NotFound() {
  const t = useTexts().missing;
  return (
    <section className="page">
      <h1>{t.title}</h1>
      <p className="lead">{t.lead}</p>
      <a className="button" href={href()}>{t.back}</a>
    </section>
  );
}

export function App() {
  const route = parseHash(useHash());
  const { progress, owner, language } = useStore();
  const t = useTexts();
  const [catalog, setCatalog] = useState({ lessons: FALLBACK_LESSONS, online: false });
  const [user, setUser] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const synced = useRef(null);
  const main = useRef(null);

  const signIn = useCallback(async (account, lessons) => {
    try {
      await connect(account, lessons);
      setSyncFailed(false);
    } catch {
      setSyncFailed(true);
    }
    setUser(account);
  }, []);

  useEffect(() => {
    (async () => {
      const loaded = await loadCatalog();
      setCatalog(loaded);
      if (!loaded.online) return;
      const account = await currentUser();
      if (account) await signIn(account, loaded.lessons);
    })();
  }, [signIn]);

  // Chaque changement part au serveur, regroupe sur une courte fenetre. En cas
  // d'echec, `synced` ne bouge pas : l'envoi suivant reprend tout le retard.
  useEffect(() => {
    if (!user || owner !== user.id) { synced.current = null; return undefined; }
    if (!synced.current) { synced.current = progress; return undefined; }
    if (synced.current === progress) return undefined;
    const timer = window.setTimeout(() => {
      push(progress, synced.current, catalog.lessons)
        .then(() => { synced.current = progress; setSyncFailed(false); })
        .catch(() => setSyncFailed(true));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [progress, user, owner, catalog.lessons]);

  // L'onglet et les lecteurs d'ecran suivent l'ecran affiche et sa langue.
  const letter = route.page === "alphabet" ? route.params[0]?.toUpperCase() : null;
  const title = letter ? t.alphabet.letter(letter) : t.titles[route.page] ?? t.titles.missing;
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${title} — Signs`;
  }, [title, language]);

  // Changer d'ecran remonte en haut ; changer de langue ne deplace rien.
  const screen = `${route.page}/${route.params.join("/")}`;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [screen]);

  const due = useMemo(() => dueLetters(progress).length, [progress]);
  const immersive = route.page === "lecon";
  const lessons = useMemo(() => localizeLessons(catalog.lessons, language), [catalog.lessons, language]);
  const account = catalog.online ? {
    user,
    syncFailed,
    open: () => setAuthOpen(true),
    close: () => signOut().then(() => setUser(null)).catch(() => setSyncFailed(true)),
  } : null;

  const pages = {
    accueil: () => <Home lessons={lessons} />,
    lecons: () => <PathPage lessons={lessons} />,
    lecon: () => <LessonPage key={route.params[0]} lessons={lessons} slug={route.params[0]} />,
    alphabet: () => (route.params[0] ? <LetterPage letter={route.params[0].toUpperCase()} /> : <Alphabet />),
    camera: () => <Studio key={screen} mode={route.params[0]} value={route.params[1]} />,
    progres: () => <ProgressPage account={account} />,
    apropos: () => <About />,
  };

  return (
    <div className={`app ${immersive ? "is-immersive" : ""}`}>
      <a className="skip-link" href="#contenu" onClick={(event) => { event.preventDefault(); main.current?.focus(); }}>{t.site.skip}</a>
      {!immersive && (
        <header className="top">
          <a className="logo" href={href()} aria-label={t.site.home}><Logo /><span>Signs</span></a>
          <Navigation page={route.page} due={due} />
          <LanguageSwitch />
        </header>
      )}
      <main id="contenu" ref={main} tabIndex={-1}>{(pages[route.page] ?? (() => <NotFound />))()}</main>
      {!immersive && (
        <footer className="foot">
          <p>{t.site.description}</p>
          <ul>
            <li><a href={href("apropos")}>{t.site.credits}</a></li>
            <li><a href="https://github.com/Timmor77/Signs" target="_blank" rel="noreferrer">{t.site.source}</a></li>
          </ul>
        </footer>
      )}
      {authOpen && <AuthDialog onClose={() => setAuthOpen(false)} onSuccess={async (value) => { await signIn(value, catalog.lessons); setAuthOpen(false); }} />}
    </div>
  );
}
