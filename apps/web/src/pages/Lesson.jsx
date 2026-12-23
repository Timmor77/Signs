import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import { CameraSession } from "../components/CameraSession.jsx";
import { Speller } from "../components/Speller.jsx";
import { lessonContent } from "../content/curriculum.js";
import { LETTERS, NUMBERS, letterPhoto, photoCaption } from "../content/letters.js";
import { Applause, Hand } from "../hand/Hand.jsx";
import { addPractice, completeLesson, isDone, recordLetter, setLessonStep, toLetters } from "../progress.js";
import { href, navigate } from "../router.js";
import { getState, updatePreferences, updateProgress, useStore } from "../store.js";

function ReadStep({ step }) {
  const { preferences } = useStore();
  const own = step.spellName ? toLetters(preferences.name) : [];
  const spelled = own.length ? own : toLetters(step.spell ?? (step.spellName ? "CAMILLE" : ""), 26);
  return (
    <div className="step">
      <div className="step-view">{spelled.length ? <Speller letters={spelled} /> : <Hand turnable />}</div>
      <div className="step-text">
        <h1>{step.title}</h1>
        {step.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        {step.link && <a className="button is-outline" href={step.link.url} target="_blank" rel="noreferrer">{step.link.label}</a>}
      </div>
    </div>
  );
}

function LetterStep({ letter }) {
  const { preferences } = useStore();
  const [photo, setPhoto] = useState(false);
  useEffect(() => { setPhoto(false); }, [letter]);
  const info = LETTERS[letter];
  return (
    <div className="step">
      <div className="step-view">
        {photo ? <img className="step-photo" src={letterPhoto(letter)} alt={`Photo de la lettre ${letter} en LSF`} /> : <Hand sign={letter} turnable />}
        <button className="view-toggle" onClick={() => setPhoto(!photo)}>{photo ? "Voir en 3D" : "Voir la photo"}</button>
      </div>
      <div className="step-text">
        <h1 className="step-letter" aria-label={`Lettre ${letter}`}>{letter}</h1>
        <p className="letter-tip">{info.tip}</p>
        <p>{info.detail}</p>
        {info.dynamic && <p className="note">La caméra ne sait pas encore vérifier cette lettre. Entraînez-vous en suivant la main.</p>}
        {photo && <small>{photoCaption(letter, preferences.hand)}</small>}
      </div>
    </div>
  );
}

function NumberStep({ number }) {
  return (
    <div className="step">
      <div className="step-view"><Hand sign={number} turnable /></div>
      <div className="step-text">
        <h1 className="step-letter" aria-label={`Chiffre ${number}`}>{number}</h1>
        <p className="letter-tip">{NUMBERS[number].title}</p>
        <p>{NUMBERS[number].detail}</p>
      </div>
    </div>
  );
}

function CompareStep({ step }) {
  return (
    <div className="step is-compare">
      <div className="step-text"><h1>{step.title}</h1><p>{step.text}</p></div>
      <div className="compare-hands">{step.letters.map((letter) => <figure key={letter}><Hand sign={letter} turnable moving={false} /><figcaption>{letter}</figcaption></figure>)}</div>
    </div>
  );
}

function PracticeStep({ step, onNext }) {
  return (
    <div className="step is-practice">
      <div className="step-text"><h1>{step.title}</h1><p>{step.body}</p></div>
      <CameraSession letters={step.letters} memory={step.memory} onDone={onNext} doneLabel="Continuer la leçon" />
    </div>
  );
}

function WordStep({ step, onNext }) {
  const { preferences } = useStore();
  const [text, setText] = useState(preferences.name);
  const [word, setWord] = useState(null);
  const letters = toLetters(text);
  if (word) return <div className="step is-practice"><div className="step-text"><h1>{word.join("")}</h1></div><CameraSession letters={word} title={`${word.join("")}, épelé en entier`} onDone={onNext} doneLabel="Continuer la leçon" /></div>;
  if (step.type === "words") {
    return (
      <div className="step is-practice">
        <div className="step-text"><h1>{step.title}</h1><p>{step.body}</p></div>
        <ul className="word-list">{step.words.map((option) => <li key={option}><button onClick={() => setWord(toLetters(option))}><strong>{option}</strong><span>{option.length} lettres</span></button></li>)}</ul>
      </div>
    );
  }
  return (
    <div className="step">
      <div className="step-view"><Speller letters={letters.length ? letters : toLetters("CAMILLE")} /></div>
      <form className="step-text" onSubmit={(event) => { event.preventDefault(); if (letters.length) { updatePreferences({ name: text }); setWord(letters); } }}>
        <h1>{step.title}</h1>
        <p>{step.body}</p>
        <input className="big-input" value={text} onChange={(event) => setText(event.target.value)} maxLength={20} placeholder="Camille" aria-label="Votre prénom" autoComplete="given-name" spellCheck={false} />
        <button className="button" disabled={!letters.length}>Le signer à la caméra</button>
      </form>
    </div>
  );
}

const isRight = (step, choice) => (step.answer != null ? choice === step.answer : step.options[choice] === (step.letter ?? step.number));

function QuizStep({ step, picked, onPick }) {
  const answered = picked != null;
  const right = answered && isRight(step, picked);
  const visual = step.kind === "trouver" || step.kind === "nombre";
  // Sur telephone, l'explication peut tomber sous la barre du bas.
  const verdict = useRef(null);
  useEffect(() => { if (answered) verdict.current?.scrollIntoView({ block: "nearest" }); }, [answered]);
  return (
    <div className={`step is-quiz ${visual ? "is-visual" : ""}`}>
      {step.kind === "lire" && <div className="step-view"><Hand sign={step.letter} label="Main à reconnaître" moving={false} /></div>}
      {step.kind === "mot" && <div className="step-view"><Speller letters={toLetters(step.word)} secret={!answered} /></div>}
      <div className="step-text">
        <h1>{step.prompt}</h1>
        <div className={`answers ${visual ? "is-hands" : step.kind === "lire" ? "is-letters" : ""}`}>
          {step.options.map((option, i) => {
            const state = !answered ? "" : isRight(step, i) ? "is-right" : i === picked ? "is-wrong" : "is-off";
            return (
              <button key={option} className={state} disabled={answered} onClick={() => onPick(i)} aria-label={visual ? `Proposition ${i + 1}${answered ? ` : ${option}` : ""}` : undefined}>
                {visual ? <Hand sign={option} moving={false} label="" /> : null}
                {(!visual || answered) && <span>{option}</span>}
              </button>
            );
          })}
        </div>
        <p ref={verdict} className={`verdict ${answered ? (right ? "is-right" : "is-wrong") : ""}`} role="status">{answered && <><strong>{right ? "Exact." : "Pas encore."}</strong> {step.explain}</>}</p>
      </div>
    </div>
  );
}

function Finish({ lesson, next, score, questions }) {
  return (
    <div className="finish">
      <Applause />
      <h1>Leçon terminée</h1>
      <p>{lesson.title}{questions ? ` : ${score} bonne${score > 1 ? "s" : ""} réponse${score > 1 ? "s" : ""} sur ${questions}.` : "."}</p>
      <div className="actions">
        {next && <a className="button is-yellow" href={href("lecon", next.slug)}>Leçon suivante&nbsp;: {next.title}</a>}
        <a className="button is-ghost-light" href={href("lecons")}>Toutes les leçons</a>
      </div>
    </div>
  );
}

export function LessonPage({ lessons, slug }) {
  const lesson = lessons.find((item) => item.slug === slug);
  const steps = useMemo(() => lessonContent(slug), [slug]);
  const saved = getState().progress.lessons[slug]?.step ?? 0;
  const [index, setIndex] = useState(() => (steps ? Math.min(saved, steps.length - 1) : 0));
  const [answers, setAnswers] = useState({});
  const [finished, setFinished] = useState(false);
  const body = useRef(null);
  const started = useRef(performance.now());

  if (!lesson || !steps) {
    return <section className="page"><h1>Leçon introuvable</h1><p className="lead">Elle a peut-être été renommée.</p><a className="button" href={href("lecons")}>Voir toutes les leçons</a></section>;
  }

  const step = steps[index];
  const last = index === steps.length - 1;
  const questions = steps.filter((item) => item.type === "quiz").length;
  const score = Object.entries(answers).filter(([i, choice]) => isRight(steps[i], choice)).length;
  const locked = step.type === "quiz" && answers[index] == null;

  const go = (position) => {
    // Le temps passe sur une etape, plafonne pour ne pas compter une pause.
    const seconds = Math.min(180, (performance.now() - started.current) / 1000);
    started.current = performance.now();
    updateProgress((progress) => addPractice(position >= steps.length
      ? completeLesson(progress, slug, questions ? Math.round((score / questions) * 100) : 100)
      : setLessonStep(progress, slug, position), step.type === "practice" ? 0 : seconds));
    if (position >= steps.length) setFinished(true);
    else setIndex(position);
    window.scrollTo(0, 0);
    body.current?.focus({ preventScroll: true });
  };
  const pick = (choice) => {
    if (answers[index] != null) return;
    setAnswers({ ...answers, [index]: choice });
    if (step.letter) updateProgress((progress) => recordLetter(progress, step.letter, { success: isRight(step, choice), memory: true }));
  };

  const following = lessons.slice(lessons.indexOf(lesson) + 1).find((item) => !isDone(getState().progress, item.slug));
  const views = {
    read: () => <ReadStep step={step} />,
    letter: () => <LetterStep letter={step.letter} />,
    number: () => <NumberStep number={step.number} />,
    compare: () => <CompareStep step={step} />,
    practice: () => <PracticeStep step={step} onNext={() => go(index + 1)} />,
    word: () => <WordStep step={step} onNext={() => go(index + 1)} />,
    words: () => <WordStep step={step} onNext={() => go(index + 1)} />,
    quiz: () => <QuizStep step={step} picked={answers[index]} onPick={pick} />,
  };
  const camera = ["practice", "word", "words"].includes(step.type);

  return (
    <div className={`lesson ${finished ? "is-finished" : ""}`}>
      <header className="lesson-top">
        <button className="icon-button" onClick={() => navigate(href("lecons"))} aria-label="Quitter la leçon"><X size={22} aria-hidden="true" /></button>
        <div className="lesson-track" role="progressbar" aria-label={lesson.title} aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={finished ? steps.length : index + 1} aria-valuetext={finished ? "Leçon terminée" : `Étape ${index + 1} sur ${steps.length}`}>
          {steps.map((_, i) => <span key={i} className={finished || i < index ? "is-done" : i === index ? "is-now" : ""} />)}
        </div>
        <span className="lesson-title">{lesson.title}</span>
      </header>
      <div className="lesson-body" ref={body} tabIndex={-1}>
        {finished ? <Finish lesson={lesson} next={following} score={score} questions={questions} /> : <div key={index} className="step-frame">{views[step.type]()}</div>}
      </div>
      {!finished && (
        <footer className="lesson-foot">
          {index > 0 ? <button className="button is-outline" onClick={() => go(index - 1)}>Précédent</button> : <span />}
          <button className={`button ${camera ? "is-outline" : ""}`} disabled={locked} onClick={() => go(index + 1)}>{last ? "Terminer la leçon" : camera ? "Passer cette étape" : "Continuer"}</button>
        </footer>
      )}
    </div>
  );
}
