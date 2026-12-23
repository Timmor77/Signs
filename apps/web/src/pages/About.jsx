import { Hand } from "../hand/Hand.jsx";
import { href } from "../router.js";
import { useTexts } from "../store.js";

export function About() {
  const t = useTexts().about;
  const [before, accuracy, after] = t.accuracy;
  return (
    <section className="page about">
      <h1>{t.title}</h1>
      <p className="lead">{t.lead}</p>

      <h2 className="section-title">{t.howTitle}</h2>
      <ol className="how">{t.how.map(({ title, text }) => <li key={title}><strong>{title}</strong><p>{text}</p></li>)}</ol>
      <p>{t.local}</p>

      <section className="limits">
        <div>
          <h2>{t.limitsTitle}</h2>
          <p>{before}<strong>{accuracy}</strong>{after}</p>
          <p>{t.confusions}</p>
          <p>{t.scope}</p>
        </div>
        <Hand sign="R" turnable />
      </section>

      <h2 className="section-title">{t.creditsTitle}</h2>
      <ul className="credits">{t.credits.map(({ title, text }) => <li key={title}><strong>{title}</strong> {text}</li>)}</ul>
      <div className="actions">
        <a className="button" href={href("camera")}>{t.tryIt}</a>
        <a className="button is-outline" href="https://github.com/Timmor77/Signs" target="_blank" rel="noreferrer">{t.source}</a>
      </div>
    </section>
  );
}
