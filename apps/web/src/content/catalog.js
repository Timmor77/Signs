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
  { id: 1, slug: "bienvenue-lsf", title: "Bienvenue en LSF", subtitle: "Comprendre la langue et sa culture", duration_minutes: 8, order: 1 },
  { id: 2, slug: "premiers-gestes", title: "Premiers gestes", subtitle: "Posture, regard et espace", duration_minutes: 10, order: 2 },
  { id: 3, slug: "formes-base", title: "Formes de base", subtitle: "Préparer sa main avec précision", duration_minutes: 10, order: 3 },
  { id: 4, slug: "alphabet-lsf", title: "Alphabet LSF", subtitle: "Les formes de main essentielles", duration_minutes: 12, order: 4 },
  { id: 5, slug: "lettres-a-f", title: "Lettres A à F", subtitle: "Observer puis reproduire", duration_minutes: 12, order: 5 },
  { id: 6, slug: "lettres-g-l", title: "Lettres G à L", subtitle: "Gagner en fluidité", duration_minutes: 12, order: 6 },
  { id: 7, slug: "lettres-m-r", title: "Lettres M à R", subtitle: "Affiner les positions", duration_minutes: 12, order: 7 },
  { id: 8, slug: "lettres-s-z", title: "Lettres S à Z", subtitle: "Maîtriser l’alphabet", duration_minutes: 14, order: 8 },
  { id: 9, slug: "nombres", title: "Nombres essentiels", subtitle: "Compter et quantifier", duration_minutes: 12, order: 9 },
  { id: 10, slug: "se-presenter", title: "Se présenter", subtitle: "Nom, âge et informations simples", duration_minutes: 15, order: 10 },
  { id: 11, slug: "vocabulaire", title: "Vocabulaire quotidien", subtitle: "Les signes les plus utiles", duration_minutes: 18, order: 11 },
  { id: 12, slug: "revision", title: "Révision guidée", subtitle: "Consolider les acquis", duration_minutes: 10, order: 12 },
];
