// Catalogue de secours, utilisé quand l'API est injoignable.
//
// La démo publiée sur GitHub Pages est purement statique : il n'y a pas de
// Django derrière. Sans cette liste, `/courses/` échouait et le parcours
// s'affichait vide — un site de démonstration sans aucune leçon. La
// reconnaissance, elle, tourne déjà entièrement dans le navigateur, donc tout
// le reste de l'expérience fonctionne sans serveur.
//
// La source de vérité pour la base de données reste
// apps/api/learning/management/commands/seed_content.py. Les deux listes
// doivent rester identiques : tests/test_catalog_fallback.py échoue sinon.
//
// Les `id` reprennent l'ordre du parcours, ce que produit un `seed_content`
// sur une base vierge. C'est ce qui permet à une progression enregistrée
// hors-ligne d'être remontée telle quelle au serveur à la connexion.
export const FALLBACK_LESSONS = [
  { id: 1, slug: "bienvenue-lsf", title: "Bienvenue en LSF", subtitle: "La langue et son histoire", duration_minutes: 4, order: 1 },
  { id: 2, slug: "premiers-gestes", title: "Premiers gestes", subtitle: "Se placer et bien cadrer sa main", duration_minutes: 3, order: 2 },
  { id: 3, slug: "formes-base", title: "Formes de base", subtitle: "Le poing, la main à plat, la main arrondie", duration_minutes: 5, order: 3 },
  { id: 4, slug: "alphabet-lsf", title: "Alphabet LSF", subtitle: "Vue d’ensemble des 26 lettres", duration_minutes: 5, order: 4 },
  { id: 5, slug: "lettres-a-f", title: "Lettres A à F", subtitle: "Dont deux lettres de profil", duration_minutes: 8, order: 5 },
  { id: 6, slug: "lettres-g-l", title: "Lettres G à L", subtitle: "Dont le H, propre à la LSF", duration_minutes: 8, order: 6 },
  { id: 7, slug: "lettres-m-r", title: "Lettres M à R", subtitle: "Changer l’orientation de la main", duration_minutes: 8, order: 7 },
  { id: 8, slug: "lettres-s-z", title: "Lettres S à Z", subtitle: "Les plus faciles à confondre", duration_minutes: 10, order: 8 },
  { id: 9, slug: "nombres", title: "Compter jusqu’à neuf", subtitle: "Le pouce d’abord", duration_minutes: 5, order: 9 },
  { id: 10, slug: "se-presenter", title: "Se présenter", subtitle: "Épeler son prénom", duration_minutes: 6, order: 10 },
  { id: 11, slug: "vocabulaire", title: "Épeler des mots", subtitle: "Enchaîner les lettres sans s’arrêter", duration_minutes: 8, order: 11 },
  { id: 12, slug: "revision", title: "Révision guidée", subtitle: "Les lettres qui se ressemblent", duration_minutes: 8, order: 12 },
];

// Titres anglais, par `slug`. Le serveur ne connait que les titres francais : la
// traduction se fait ici, que le catalogue vienne de Django ou de cette liste.
export const ENGLISH_TITLES = {
  "bienvenue-lsf": { title: "Welcome to LSF", subtitle: "The language and its history" },
  "premiers-gestes": { title: "First steps", subtitle: "Placing and framing your hand" },
  "formes-base": { title: "Basic shapes", subtitle: "Fist, flat hand, rounded hand" },
  "alphabet-lsf": { title: "The LSF alphabet", subtitle: "All 26 letters at a glance" },
  "lettres-a-f": { title: "Letters A to F", subtitle: "Including two shown in profile" },
  "lettres-g-l": { title: "Letters G to L", subtitle: "Including H, specific to LSF" },
  "lettres-m-r": { title: "Letters M to R", subtitle: "Changing which way the hand points" },
  "lettres-s-z": { title: "Letters S to Z", subtitle: "The easiest ones to mix up" },
  nombres: { title: "Counting to nine", subtitle: "The thumb comes first" },
  "se-presenter": { title: "Introducing yourself", subtitle: "Spelling your name" },
  vocabulaire: { title: "Spelling words", subtitle: "Linking letters without stopping" },
  revision: { title: "Guided review", subtitle: "Letters that look alike" },
};

export const localizeLessons = (lessons, language) => (language === "en" ? lessons.map((lesson) => ({ ...lesson, ...ENGLISH_TITLES[lesson.slug] })) : lessons);
