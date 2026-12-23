// Deux langues, sans dependance. Chaque texte s'ecrit { fr: "…", en: "…" }, les
// deux versions cote a cote ; `bilingual` en tire un jeu complet par langue.
// tests/i18n.test.mjs echoue si une version manque.

export const LANGUAGES = ["fr", "en"];

const supported = (code) => {
  const short = String(code ?? "").slice(0, 2).toLowerCase();
  return LANGUAGES.includes(short) ? short : null;
};

// Le lien (?lang=en) passe avant le choix memorise, qui passe avant le navigateur.
export function pickLanguage({ search = "", saved, browser } = {}) {
  return supported(new URLSearchParams(search).get("lang")) ?? supported(saved) ?? (supported(browser) === "fr" ? "fr" : "en");
}

// L'adresse a afficher apres un changement de langue. Sans ?lang= dans le lien
// d'origine, elle ne change pas : la preference memorisee suffit.
export function withLanguage(address, language) {
  const url = new URL(address);
  if (url.searchParams.has("lang")) url.searchParams.set("lang", language);
  return url.href;
}

export function localize(value, language) {
  if (Array.isArray(value)) return value.map((item) => localize(item, language));
  if (!value || typeof value !== "object") return value;
  if (LANGUAGES.some((code) => code in value)) return value[language];
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localize(item, language)]));
}

export const bilingual = (value) => Object.fromEntries(LANGUAGES.map((language) => [language, localize(value, language)]));
