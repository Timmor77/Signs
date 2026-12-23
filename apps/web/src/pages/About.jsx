import { Hand } from "../hand/Hand.jsx";
import { href } from "../router.js";

export function About() {
  return (
    <section className="page about">
      <h1>À propos</h1>
      <p className="lead">Signs aide à apprendre l’alphabet manuel de la langue des signes française. Vous formez une lettre devant votre webcam, et votre navigateur vous dit si c’est la bonne.</p>

      <h2 className="section-title">Comment la caméra lit votre main</h2>
      <ol className="how">
        <li><strong>Repérer</strong><p>MediaPipe place 21 points sur les articulations de la main, image par image.</p></li>
        <li><strong>Lire</strong><p>Un petit réseau de neurones de 147 Ko compare la forme de ces points aux 23 lettres immobiles.</p></li>
        <li><strong>Expliquer</strong><p>Si la lettre n’est pas la bonne, chaque doigt est comparé à la pose attendue pour vous dire lequel corriger.</p></li>
      </ol>
      <p>Tout s’exécute sur votre appareil. Aucune image n’est envoyée, enregistrée ou utilisée pour l’entraînement.</p>

      <section className="limits">
        <div>
          <h2>Ce qu’il faut savoir</h2>
          <p>Le modèle a appris sur les mains de deux personnes. Retirées à tour de rôle de l’entraînement, elles donnent une estimation de <strong>90,2&nbsp;% de lettres justes</strong> sur une main inconnue. C’est une estimation sur peu de monde, pas une garantie.</p>
          <p>Les hésitations les plus fréquentes&nbsp;: R et U, F et T. Si la caméra se trompe alors que votre main ressemble au modèle, fiez-vous au modèle.</p>
          <p>J, P et Z demandent un mouvement que la caméra ne vérifie pas encore. Et l’alphabet n’est qu’une petite partie de la LSF&nbsp;: pour aller plus loin, rien ne remplace un cours avec une personne sourde.</p>
        </div>
        <Hand sign="R" turnable />
      </section>

      <h2 className="section-title">Crédits</h2>
      <ul className="credits">
        <li><strong>Photos de l’alphabet</strong> Clairette, Wikimedia Commons, CC BY-SA. Elles ont servi de référence aux mains 3D.</li>
        <li><strong>Couleurs</strong> Inspirées du drapeau sourd créé par l’artiste Arnaud Balard&nbsp;: bleu nuit, turquoise et jaune.</li>
        <li><strong>Détection de la main</strong> MediaPipe Hand Landmarker (Google), Apache 2.0.</li>
        <li><strong>Caractère</strong> Bricolage Grotesque, de Mathieu Triay, SIL OFL 1.1.</li>
        <li><strong>Code et modèle</strong> Licence AGPL-3.0&nbsp;: réutilisables, à condition de publier vos modifications.</li>
      </ul>
      <div className="actions">
        <a className="button" href={href("camera")}>Essayer la caméra</a>
        <a className="button is-outline" href="https://github.com/Timmor77/Signs" target="_blank" rel="noreferrer">Voir le code source</a>
      </div>
    </section>
  );
}
