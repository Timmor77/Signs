import { LANGUAGES } from "../i18n.js";
import { setLanguage, useStore, useTexts } from "../store.js";

// Chaque langue garde son propre nom : on doit pouvoir retrouver la sienne
// depuis une page qu'on ne sait pas lire.
const NAMES = { fr: "Français", en: "English" };

export function LanguageSwitch() {
  const { language } = useStore();
  const t = useTexts().site;
  return (
    <div className="language" role="group" aria-label={t.language}>
      {LANGUAGES.map((code) => (
        <button key={code} lang={code} aria-label={NAMES[code]} aria-pressed={code === language} onClick={() => setLanguage(code)}>{code.toUpperCase()}</button>
      ))}
    </div>
  );
}
