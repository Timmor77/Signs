// L'interface existe en francais et en anglais. Un texte ajoute dans une seule
// langue, ou ecrit en dur dans un composant, doit faire echouer ces tests.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { ENGLISH_TITLES, FALLBACK_LESSONS, localizeLessons } from "../src/content/catalog.js";
import { LESSON_CONTENT } from "../src/content/curriculum.js";
import { LETTERS, LOOKALIKES, NUMBERS, PHOTO_TEXTS } from "../src/content/letters.js";
import { bilingual, pickLanguage, withLanguage } from "../src/i18n.js";
import { COACH } from "../src/recognition/coach.js";
import { MOTION_STEPS, MOTION_TIPS } from "../src/recognition/motion.js";
import { TEXTS } from "../src/texts.js";

const FRENCH_TITLES = Object.fromEntries(FALLBACK_LESSONS.map(({ slug, title, subtitle }) => [slug, { title, subtitle }]));
const EVERYTHING = { TEXTS, LETTERS, LOOKALIKES, NUMBERS, PHOTO_TEXTS, LESSON_CONTENT, COACH, MOTION_STEPS, MOTION_TIPS, titres: { fr: FRENCH_TITLES, en: ENGLISH_TITLES } };

// « home.title » → texte ou fonction, a toute profondeur.
const flatten = (value, path) => (value && typeof value === "object"
  ? Object.entries(value).flatMap(([key, item]) => flatten(item, `${path}.${key}`))
  : [[path, value]]);
const entries = (language) => new Map(Object.entries(EVERYTHING).flatMap(([name, texts]) => flatten(texts[language], name)));
const [french, english] = [entries("fr"), entries("en")];

function missing(fr, en) {
  const kind = (map, key) => (map.get(key) == null ? "absent" : typeof map.get(key));
  return [...new Set([...fr.keys(), ...en.keys()])].filter((key) => kind(fr, key) !== kind(en, key) || kind(fr, key) === "absent");
}

test("chaque texte existe dans les deux langues", () => {
  assert.ok(french.size > 700, `${french.size} textes`);
  assert.deepEqual(missing(french, english), []);
});

test("un texte oublie dans une langue est repere", () => {
  const check = (value) => {
    const { fr, en } = bilingual(value);
    return missing(new Map(flatten(fr, "x")), new Map(flatten(en, "x")));
  };
  assert.deepEqual(check({ a: { fr: "oui", en: "yes" } }), []);
  assert.deepEqual(check({ a: { fr: "oui" }, b: [{ en: "yes" }] }), ["x.a", "x.b.0"]);
});

test("les fonctions prennent les memes arguments", () => {
  for (const [key, value] of french) if (typeof value === "function") assert.equal(value.length, english.get(key).length, key);
});

// Les textes, fonctions comprises, sans les donnees communes (lettres, adresses).
const ARGUMENTS = [["A", "B"], [1, 2, 3], [2, 1, 4], [4000]];
const spoken = (map) => [...map].filter(([key]) => !/\.(type|kind)$/.test(key)).flatMap(([key, value]) => {
  if (typeof value !== "function") return [[key, String(value)]];
  const calls = key.startsWith("COACH") ? [[["x"]], [["x", "y"]]] : ARGUMENTS;
  // Selon le texte, l'argument est une lettre ou un nombre : on garde les essais valides.
  const results = calls.flatMap((args) => { try { return [[key, String(value(...args))]]; } catch { return []; } });
  assert.ok(results.length, key);
  return results;
});

test("aucun texte francais en mode anglais, ni l'inverse", () => {
  // Noms propres, et « café » cite comme mot francais.
  const allowed = /Charles-Michel de l’Épée|langue des signes française|café/g;
  for (const [key, text] of spoken(english)) {
    assert.doesNotMatch(text.replace(allowed, ""), /[éèêàâîôûùçœÉÀÇ«»]|\b(le|la|les|une|des|du|est|et|vous|votre|avec|dans|sur|lettres?|doigts?|pouce)\b/i, key);
  }
  for (const [key, text] of spoken(french)) assert.doesNotMatch(text, /[“”]|\b(the|and|your|you|with|letters?|fingers?|thumb|is|of)\b/i, key);
});

test("en francais, pas d'espace simple avant une ponctuation double", () => {
  for (const [key, text] of spoken(french)) assert.doesNotMatch(text, / [:;?!»%]|« /, key);
});

test("les composants n'ecrivent aucun texte eux-memes", () => {
  const root = new URL("../src/", import.meta.url);
  for (const file of readdirSync(root, { recursive: true }).filter((name) => name.endsWith(".jsx") && !name.endsWith("LanguageSwitch.jsx"))) {
    const code = readFileSync(new URL(file, root), "utf8").replace(/^\s*\/\/.*$|\{\/\*.*?\*\/\}/gm, "");
    // Le nom du site est le seul mot commun aux deux langues.
    const written = [...code.matchAll(/(?:aria-label|placeholder|title|alt|label)="([^"]+)"|<\w+(?:\s[^<>]*)?>([^<>{}=;]*\p{L}{2}[^<>{}=;]*)</gu)].map((match) => (match[1] ?? match[2]).trim()).filter((text) => text !== "Signs");
    assert.deepEqual(written, [], file);
    assert.doesNotMatch(code, /[éèêàùçÉÀ’«»…]/, file);
  }
});

// Changer de langue au milieu d'une lecon garde l'etape, les reponses et le score.
test("une lecon a la meme structure dans les deux langues", () => {
  const structure = (language) => Object.entries(LESSON_CONTENT[language]).map(([slug, steps]) => [slug, steps.map(({ type, kind, letter, letters, number, word, answer, options, memory }) => ({
    type, kind, letter, letters, number, word, answer, memory, options: kind === "texte" ? options.length : options,
  }))]);
  assert.deepEqual(structure("en"), structure("fr"));
});

test("traduire le catalogue ne touche ni aux identifiants ni a l'ordre", () => {
  const identity = (lessons) => lessons.map(({ id, slug, order, duration_minutes: minutes }) => [id, slug, order, minutes]);
  assert.deepEqual(identity(localizeLessons(FALLBACK_LESSONS, "en")), identity(FALLBACK_LESSONS));
  assert.equal(localizeLessons(FALLBACK_LESSONS, "fr"), FALLBACK_LESSONS);
  // Une lecon ajoutee cote serveur, sans traduction, garde son titre.
  assert.equal(localizeLessons([{ slug: "inedite", title: "Inédite" }], "en")[0].title, "Inédite");
});

test("la langue vient du lien, puis du choix memorise, puis du navigateur", () => {
  assert.equal(pickLanguage({ search: "?lang=en", saved: "fr", browser: "fr-FR" }), "en");
  assert.equal(pickLanguage({ search: "?lang=FR", saved: "en", browser: "en-GB" }), "fr");
  assert.equal(pickLanguage({ search: "?lang=xx", saved: "fr", browser: "en-GB" }), "fr");
  assert.equal(pickLanguage({ saved: "abc", browser: "fr-CA" }), "fr");
  for (const browser of ["en-US", "de", "ru-RU", undefined]) assert.equal(pickLanguage({ browser }), "en");
});

test("le bouton met a jour ?lang= sans perdre la page", () => {
  assert.equal(withLanguage("https://timmor77.github.io/Signs/?lang=en#/alphabet/F", "fr"), "https://timmor77.github.io/Signs/?lang=fr#/alphabet/F");
  assert.equal(withLanguage("https://timmor77.github.io/Signs/#/camera/mot/LEA", "en"), "https://timmor77.github.io/Signs/#/camera/mot/LEA");
});

test("nombres et accords", () => {
  const { fr, en } = TEXTS;
  assert.deepEqual([fr.session.seconds(1.24), en.session.seconds(1.24)], ["1,2\u00a0s", "1.2\u00a0s"]);
  assert.deepEqual([fr.session.percent(85), en.session.percent(85)], ["85\u00a0%", "85%"]);
  assert.deepEqual([fr.progress.due(1), en.progress.due(1)], ["1 lettre à revoir aujourd’hui", "1 letter to review today"]);
  assert.deepEqual([fr.progress.streak(3), en.progress.streak(3)], ["3 jours de suite", "3 days in a row"]);
  assert.deepEqual([fr.progress.calendar(0), en.progress.calendar(0)], ["0 jour de pratique sur les 28 derniers", "0 days of practice in the last 28"]);
  assert.deepEqual([fr.progress.total(3900), en.progress.total(3900)], ["1 h 05 de pratique en tout", "1 h 5 min of practice in total"]);
  assert.deepEqual([fr.progress.total(7190), en.progress.total(30)], ["2 h 00 de pratique en tout", "Less than a minute of practice in total"]);
});
