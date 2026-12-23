// Les textes de l'interface, ecran par ecran. Lecons et lettres : src/content/.
// Conseils pendant la seance : src/recognition/coach.js.
//
// `\u00a0` : espace insecable, pour que « ? », « : » et « % » ne passent jamais
// seuls a la ligne.
import { bilingual } from "./i18n.js";

const plural = (count, one, many) => `${count} ${count > 1 ? many : one}`;
const englishPlural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const twoDigits = (value) => String(value).padStart(2, "0");
const hoursAndMinutes = (seconds) => {
  const total = Math.round(seconds / 60);
  return [Math.floor(total / 60), total % 60];
};

export const TEXTS = bilingual({
  site: {
    description: { fr: "Signs est un projet libre pour apprendre l’alphabet de la langue des signes française.", en: "Signs is an open source project for learning the French Sign Language alphabet." },
    home: { fr: "Signs, accueil", en: "Signs, home" },
    navigation: { fr: "Navigation principale", en: "Main navigation" },
    language: { fr: "Langue", en: "Language" },
    skip: { fr: "Aller au contenu", en: "Skip to content" },
    credits: { fr: "À propos et crédits", en: "About and credits" },
    source: { fr: "Code source", en: "Source code" },
    dueLetters: { fr: (count) => `${plural(count, "lettre", "lettres")} à revoir`, en: (count) => `${englishPlural(count, "letter")} to review` },
  },

  menu: {
    lecons: { fr: "Leçons", en: "Lessons" },
    alphabet: { fr: "Alphabet", en: "Alphabet" },
    camera: { fr: "Caméra", en: "Camera" },
    progres: { fr: "Progrès", en: "Progress" },
  },

  // Titre de l'onglet, par page.
  titles: {
    accueil: { fr: "Apprendre l’alphabet de la LSF", en: "Learn the French Sign Language alphabet" },
    lecons: { fr: "Leçons", en: "Lessons" },
    lecon: { fr: "Leçon", en: "Lesson" },
    alphabet: { fr: "Alphabet", en: "Alphabet" },
    camera: { fr: "Caméra", en: "Camera" },
    progres: { fr: "Progrès", en: "Progress" },
    apropos: { fr: "À propos", en: "About" },
    missing: { fr: "Page introuvable", en: "Page not found" },
  },

  missing: {
    title: { fr: "Cette page n’existe pas", en: "This page does not exist" },
    lead: { fr: "L’adresse a peut-être changé.", en: "The address may have changed." },
    back: { fr: "Revenir à l’accueil", en: "Back to the home page" },
  },

  home: {
    title: { fr: "Épelez votre prénom du bout des doigts", en: "Spell your name with one hand" },
    lead: { fr: "Regardez la main former chaque lettre, puis signez à votre tour\u00a0: la caméra vous dit si c’est juste.", en: "Watch the hand form each letter, then sign it yourself: the camera tells you if you got it right." },
    field: { fr: "Écrivez un prénom ou un mot", en: "Type a name or a word" },
    // Epele par la main tant que le champ est vide.
    example: { fr: "Bonjour", en: "Hello" },
    sign: { fr: "Le signer à la caméra", en: "Sign it on camera" },
    progress: { fr: "Votre progression", en: "Your progress" },
    position: { fr: (position, count) => `Leçon ${position} sur ${count}`, en: (position, count) => `Lesson ${position} of ${count}` },
    done: { fr: "Parcours terminé", en: "Course completed" },
    doneTitle: { fr: "Entretenez votre alphabet", en: "Keep your alphabet fresh" },
    doneLead: { fr: "Une série de mémoire, à votre rythme", en: "A round from memory, at your own pace" },
    resume: { fr: "Reprendre la leçon", en: "Resume the lesson" },
    begin: { fr: "Commencer", en: "Start" },
    beginLesson: { fr: "Commencer la leçon", en: "Start the lesson" },
    review: { fr: "Lancer une révision", en: "Start a review" },
    known: { fr: (count) => `${plural(count, "lettre", "lettres")} sur 26`, en: (count) => `${count} of 26 letters` },
    unknown: { fr: "L’alphabet se colore à mesure que vous apprenez", en: "The alphabet fills with colour as you learn" },
    due: { fr: (count) => `${count} à revoir aujourd’hui`, en: (count) => `${count} to review today` },
    shapes: { fr: "Voir les 26 formes de main", en: "See all 26 handshapes" },
    privacyTitle: { fr: "Votre image reste chez vous", en: "Your video stays with you" },
    privacy: { fr: "La reconnaissance tourne dans votre navigateur. Aucune photo ni vidéo ne part sur internet, et vous pouvez tout faire sans compte.", en: "Recognition runs in your browser. No photo or video is sent over the internet, and you can do everything without an account." },
    how: { fr: "Comment ça marche", en: "How it works" },
  },

  path: {
    title: { fr: "Leçons", en: "Lessons" },
    lead: { fr: "Douze leçons courtes, dans l’ordre qui nous semble le plus simple. Rien n’est verrouillé\u00a0: commencez où vous voulez.", en: "Twelve short lessons, in the order we think is easiest. Nothing is locked: start wherever you like." },
    chapters: {
      basics: { fr: "Prendre ses marques", en: "Getting started" },
      letters: { fr: "Les 26 lettres", en: "The 26 letters" },
      use: { fr: "S’en servir", en: "Putting it to use" },
      others: { fr: "Et aussi", en: "More lessons" },
    },
    done: { fr: "Terminée", en: "Completed" },
    started: { fr: "En cours", en: "In progress" },
    minutes: { fr: (count) => `${count} min`, en: (count) => `${count} min` },
  },

  alphabet: {
    title: { fr: "Alphabet", en: "Alphabet" },
    lead: { fr: "Les mains sont montrées comme dans un miroir. Ouvrez une lettre pour la faire tourner.", en: "The hands are shown as in a mirror. Open a letter to turn it around." },
    colours: { fr: "Couleurs", en: "Colours" },
    // Cles : les niveaux rendus par letterLevel() dans progress.js.
    levels: {
      nouvelle: { fr: "à découvrir", en: "new" },
      "en-cours": { fr: "en cours", en: "in progress" },
      sue: { fr: "sue", en: "learned" },
    },
    legend: {
      nouvelle: { fr: "Lettre à découvrir", en: "New letter" },
      "en-cours": { fr: "Lettre en cours", en: "Letter in progress" },
      sue: { fr: "Lettre sue", en: "Learned letter" },
      moving: { fr: "Lettre en mouvement", en: "Moving letter" },
    },
    pairs: { fr: "À ne pas confondre", en: "Easy to confuse" },
    letter: { fr: (letter) => `Lettre ${letter}`, en: (letter) => `Letter ${letter}` },
    turn: { fr: "Faites glisser pour tourner la main", en: "Drag to turn the hand" },
    previous: { fr: (letter) => `Lettre précédente, ${letter}`, en: (letter) => `Previous letter, ${letter}` },
    next: { fr: (letter) => `Lettre suivante, ${letter}`, en: (letter) => `Next letter, ${letter}` },
    all: { fr: "Tout l’alphabet", en: "Full alphabet" },
    moving: { fr: "C’est une lettre en mouvement. La caméra ne sait pas encore la vérifier.", en: "This letter moves. The camera cannot check it yet." },
    sign: { fr: (letter) => `Signer le ${letter} à la caméra`, en: (letter) => `Sign ${letter} on camera` },
    photo: { fr: (letter) => `Photo de la lettre ${letter} en LSF`, en: (letter) => `Photo of the letter ${letter} in LSF` },
  },

  studio: {
    word: { fr: (word) => `Signez ${word}`, en: (word) => `Sign ${word}` },
    review: { fr: "Révision de mémoire", en: "Review from memory" },
    free: { fr: "Entraînement libre", en: "Free practice" },
    freeTab: { fr: "Libre", en: "Free" },
    reviewTab: { fr: "Révision", en: "Review" },
    field: { fr: "Un mot à épeler", en: "A word to spell" },
    fieldLabel: { fr: "Mot à épeler", en: "Word to spell" },
    spell: { fr: "Épeler", en: "Spell" },
    home: { fr: "Retour à l’accueil", en: "Back to the home page" },
  },

  session: {
    letters: { fr: "Lettres de la série", en: "Letters in this round" },
    validated: { fr: (letter) => `${letter} validée`, en: (letter) => `${letter} validated` },
    video: { fr: "Image de votre caméra, en miroir", en: "Your camera, mirrored" },
    rate: { fr: (count) => `${count} images/s`, en: (count) => `${count} fps` },
    ready: { fr: "Prêt à signer\u00a0?", en: "Ready to sign?" },
    privacy: { fr: "L’image est analysée sur votre appareil. Elle n’est ni envoyée, ni enregistrée.", en: "The video is analysed on your device. It is never sent or recorded." },
    opening: { fr: "Ouverture…", en: "Opening…" },
    retry: { fr: "Réessayer", en: "Try again" },
    open: { fr: "Activer la caméra", en: "Turn on the camera" },
    failed: { fr: "La reconnaissance n’a pas pu se charger. Vérifiez votre connexion.", en: "Recognition could not load. Check your connection." },
    reload: { fr: "Recharger", en: "Reload" },
    loading: { fr: "Préparation de la reconnaissance", en: "Getting recognition ready" },
    loadingDetail: { fr: "Quelques secondes la première fois.", en: "This takes a few seconds the first time." },
    moving: { fr: (letter) => `Le ${letter} est en mouvement`, en: (letter) => `${letter} is a moving letter` },
    movingDetail: { fr: "Imitez la main, puis passez à la suivante.", en: "Copy the hand, then go on to the next letter." },
    model: { fr: "Lettre à signer", en: "Letter to sign" },
    hideModel: { fr: "Cacher le modèle", en: "Hide the model" },
    seeModel: { fr: "Voir le modèle", en: "See the model" },
    showModel: { fr: "Montrer le modèle", en: "Show the model" },
    nextLetter: { fr: "Lettre suivante", en: "Next letter" },
    skip: { fr: "Passer", en: "Skip" },
    otherHand: {
      droite: { fr: "Vous signez de la main droite\u00a0?", en: "Signing with your right hand?" },
      gauche: { fr: "Vous signez de la main gauche\u00a0?", en: "Signing with your left hand?" },
    },
    flip: { fr: "Inverser le modèle", en: "Mirror the model" },
    reading: { fr: "Ce que lit la caméra", en: "What the camera reads" },
    percent: { fr: (value) => `${value}\u00a0%`, en: (value) => `${value}%` },
    fingersOk: { fr: "Les quatre doigts sont bien placés", en: "All four fingers are in place" },
    fingersWrong: { fr: (names) => `À corriger\u00a0: ${names}`, en: (names) => `To correct: ${names}` },

    won: { fr: (letter) => `${letter}, c’est validé`, en: (letter) => `${letter}, validated` },
    lost: { fr: "Main perdue de vue", en: "Lost sight of your hand" },
    lostDetail: { fr: "Ouvrez la main à plat une seconde, elle sera reprise.", en: "Open your hand flat for a second and it will be picked up again." },
    noHand: { fr: "Montrez votre main", en: "Show your hand" },
    noHandDetail: { fr: "Entière dans l’image, poignet compris.", en: "All of it in the picture, wrist included." },
    right: { fr: "C’est la bonne lettre", en: "That’s the right letter" },
    rightDetail: { fr: "Tenez la pose.", en: "Hold it." },
    almost: { fr: "Presque", en: "Almost" },
    almostDetail: { fr: "Marquez davantage la forme.", en: "Make the shape clearer." },
    wrong: { fr: (letter) => `Je lis un ${letter}`, en: (letter) => `That reads as ${letter}` },
    wrongHidden: { fr: "Affichez le modèle si vous bloquez.", en: "Show the model if you get stuck." },
    wrongDetail: { fr: "Comparez avec le modèle, doigt par doigt.", en: "Compare with the model, finger by finger." },

    summary: { fr: (count) => (count > 1 ? `${count} lettres validées` : count ? "Lettre validée" : "Série terminée"), en: (count) => (count > 1 ? `${count} letters validated` : count ? "Letter validated" : "Round finished") },
    spelled: { fr: (word) => `${word}, épelé en entier`, en: (word) => `${word}, spelled in full` },
    seen: { fr: "vue", en: "seen" },
    skipped: { fr: "passée", en: "skipped" },
    seconds: { fr: (value) => `${value.toFixed(1).replace(".", ",")}\u00a0s`, en: (value) => `${value.toFixed(1)}\u00a0s` },
    comeBack: { fr: "Les lettres passées reviendront dans vos révisions.", en: "Skipped letters will come back in your reviews." },
    again: { fr: "Recommencer", en: "Start again" },
    finish: { fr: "Terminer", en: "Finish" },

    errors: {
      NotAllowedError: {
        title: { fr: "La caméra est bloquée", en: "The camera is blocked" },
        detail: { fr: "Autorisez-la dans la barre d’adresse du navigateur, puis réessayez.", en: "Allow it from your browser’s address bar, then try again." },
      },
      NotFoundError: {
        title: { fr: "Aucune caméra trouvée", en: "No camera found" },
        detail: { fr: "Branchez une webcam, ou ouvrez cette page sur un téléphone.", en: "Plug in a webcam, or open this page on a phone." },
      },
      NotReadableError: {
        title: { fr: "La caméra est déjà utilisée", en: "The camera is already in use" },
        detail: { fr: "Fermez l’application qui s’en sert (visio, autre onglet), puis réessayez.", en: "Close the app that is using it (video call, another tab), then try again." },
      },
      insecure: {
        title: { fr: "Connexion non sécurisée", en: "Connection not secure" },
        detail: { fr: "Le navigateur n’ouvre la caméra qu’en HTTPS ou sur localhost.", en: "The browser only opens the camera over HTTPS or on localhost." },
      },
    },
  },

  lesson: {
    missing: { fr: "Leçon introuvable", en: "Lesson not found" },
    missingLead: { fr: "Elle a peut-être été renommée.", en: "It may have been renamed." },
    seeAll: { fr: "Voir toutes les leçons", en: "See all lessons" },
    quit: { fr: "Quitter la leçon", en: "Leave the lesson" },
    step: { fr: (step, count) => `Étape ${step} sur ${count}`, en: (step, count) => `Step ${step} of ${count}` },
    finished: { fr: "Leçon terminée", en: "Lesson completed" },
    score: { fr: (title, score, count) => `${title}\u00a0: ${plural(score, "bonne réponse", "bonnes réponses")} sur ${count}.`, en: (title, score, count) => `${title}: ${score} out of ${count} correct.` },
    following: { fr: "Leçon suivante", en: "Next lesson" },
    separator: { fr: "\u00a0: ", en: ": " },
    all: { fr: "Toutes les leçons", en: "All lessons" },
    previous: { fr: "Précédent", en: "Back" },
    next: { fr: "Continuer", en: "Continue" },
    skip: { fr: "Passer cette étape", en: "Skip this step" },
    end: { fr: "Terminer la leçon", en: "Finish the lesson" },
    carryOn: { fr: "Continuer la leçon", en: "Continue the lesson" },
    in3d: { fr: "Voir en 3D", en: "See in 3D" },
    asPhoto: { fr: "Voir la photo", en: "See the photo" },
    moving: { fr: "La caméra ne sait pas encore vérifier cette lettre. Entraînez-vous en suivant la main.", en: "The camera cannot check this letter yet. Practise by following the hand." },
    number: { fr: (number) => `Chiffre ${number}`, en: (number) => `Number ${number}` },
    letters: { fr: (count) => plural(count, "lettre", "lettres"), en: (count) => englishPlural(count, "letter") },
    name: { fr: "Votre prénom", en: "Your first name" },
    exampleName: { fr: "Camille", en: "Camille" },
    sign: { fr: "Le signer à la caméra", en: "Sign it on camera" },
    toRecognise: { fr: "Main à reconnaître", en: "Hand to recognise" },
    choice: { fr: (rank) => `Proposition ${rank}`, en: (rank) => `Option ${rank}` },
    right: { fr: "Exact.", en: "Correct." },
    wrong: { fr: "Pas encore.", en: "Not quite." },
  },

  speller: {
    hidden: { fr: (rank) => `Lettre ${rank} du mot`, en: (rank) => `Letter ${rank} of the word` },
    replay: { fr: (rank) => `Revoir la lettre ${rank}`, en: (rank) => `See letter ${rank} again` },
    show: { fr: (letter) => `Montrer la lettre ${letter}`, en: (letter) => `Show the letter ${letter}` },
  },

  hand: {
    open: { fr: "Main ouverte", en: "Open hand" },
    letter: { fr: (letter) => `Main formant la lettre ${letter}`, en: (letter) => `Hand forming the letter ${letter}` },
    number: { fr: (number) => `Main formant le chiffre ${number}`, en: (number) => `Hand forming the number ${number}` },
    turn: { fr: "Flèches du clavier pour la faire tourner.", en: "Use the arrow keys to turn it." },
    applause: { fr: "Applaudissements en langue des signes\u00a0: deux mains ouvertes qui pivotent", en: "Applause in sign language: two open hands twisting back and forth" },
  },

  progress: {
    title: { fr: "Progrès", en: "Progress" },
    fresh: { fr: "Aucune lettre pour l’instant", en: "No letters yet" },
    freshLead: { fr: "Signez une première lettre devant la caméra, ou commencez une leçon. Chaque lettre apprise reviendra au bon moment.", en: "Sign your first letter in front of the camera, or start a lesson. Each letter you learn will come back at the right time." },
    freshAction: { fr: "Commencer la première leçon", en: "Start the first lesson" },
    due: { fr: (count) => `${plural(count, "lettre", "lettres")} à revoir aujourd’hui`, en: (count) => `${englishPlural(count, "letter")} to review today` },
    dueLead: { fr: "Une lettre revient après 1, 3, 7, 14 puis 30 jours, tant que vous la retrouvez de mémoire.", en: "A letter comes back after 1, 3, 7, 14, then 30 days, as long as you recall it from memory." },
    dueAction: { fr: "Réviser de mémoire", en: "Review from memory" },
    upToDate: { fr: "Rien à revoir aujourd’hui", en: "Nothing to review today" },
    upToDateLead: { fr: "Vos lettres reviendront dans les prochains jours. Vous pouvez aussi vous entraîner librement.", en: "Your letters will come back over the next few days. You can also practise freely." },
    upToDateAction: { fr: "S’entraîner librement", en: "Practise freely" },
    streak: { fr: (count) => `${plural(count, "jour", "jours")} de suite`, en: (count) => `${englishPlural(count, "day")} in a row` },
    lastDays: { fr: "Vos 28 derniers jours", en: "Your last 28 days" },
    calendar: { fr: (count) => `${plural(count, "jour", "jours")} de pratique sur les 28 derniers`, en: (count) => `${englishPlural(count, "day")} of practice in the last 28` },
    // `seconds` de pratique en tout.
    total: {
      fr: (seconds) => {
        const [hours, minutes] = hoursAndMinutes(seconds);
        return `${seconds < 60 ? "Moins d’une minute" : hours ? `${hours} h ${twoDigits(minutes)}` : `${minutes} min`} de pratique en tout`;
      },
      en: (seconds) => {
        const [hours, minutes] = hoursAndMinutes(seconds);
        return `${seconds < 60 ? "Less than a minute" : hours ? `${hours} h ${minutes} min` : `${minutes} min`} of practice in total`;
      },
    },
    noTotal: { fr: "Votre première séance s’affichera ici.", en: "Your first session will show up here." },
    letters: { fr: "Vos lettres", en: "Your letters" },
    count: { fr: (known, learning, left) => `${plural(known, "sue", "sues")}, ${learning} en cours, ${left} à découvrir.`, en: (known, learning, left) => `${known} learned, ${learning} in progress, ${left} new.` },
    settings: { fr: "Réglages", en: "Settings" },
    hand: { fr: "Main qui épelle", en: "Spelling hand" },
    hands: {
      droite: { fr: "Main droite", en: "Right hand" },
      gauche: { fr: "Main gauche", en: "Left hand" },
    },
    handLead: { fr: "Tous les modèles s’inversent pour rester dans le bon sens.", en: "Every model is mirrored to match the hand you use." },
    account: { fr: "Compte", en: "Account" },
    signedIn: { fr: "Votre progression est enregistrée sur votre compte.", en: "Your progress is saved to your account." },
    signedOut: { fr: "Facultatif. Un compte garde votre progression d’un appareil à l’autre.", en: "Optional. An account keeps your progress across devices." },
    syncFailed: { fr: "La synchronisation a échoué. Votre progression reste sur cet appareil et repartira à la prochaine séance.", en: "Syncing failed. Your progress is still on this device and will be sent again next session." },
    signOut: { fr: "Se déconnecter", en: "Sign out" },
    signUp: { fr: "Créer un compte", en: "Create an account" },
    data: { fr: "Données", en: "Data" },
    dataLead: { fr: "Votre progression est enregistrée dans ce navigateur, et nulle part ailleurs.", en: "Your progress is saved in this browser and nowhere else." },
    erase: { fr: "Effacer ma progression", en: "Erase my progress" },
    eraseTitle: { fr: "Effacer votre progression\u00a0?", en: "Erase your progress?" },
    eraseLead: { fr: "Vos leçons, vos lettres et vos séances seront supprimées de ce navigateur. C’est définitif.", en: "Your lessons, letters and sessions will be deleted from this browser. This cannot be undone." },
    keep: { fr: "Garder", en: "Keep it" },
  },

  account: {
    close: { fr: "Fermer", en: "Close" },
    create: { fr: "Créer un compte", en: "Create an account" },
    signIn: { fr: "Se connecter", en: "Sign in" },
    createLead: { fr: "Votre progression actuelle sera reprise, et vous la retrouverez sur vos autres appareils.", en: "Your current progress will be kept, and you will find it on your other devices." },
    signInLead: { fr: "Retrouvez votre progression sur cet appareil.", en: "Get your progress back on this device." },
    firstName: { fr: "Prénom", en: "First name" },
    email: { fr: "Adresse e-mail", en: "Email address" },
    password: { fr: "Mot de passe", en: "Password" },
    passwordHint: { fr: "Au moins 10 caractères.", en: "At least 10 characters." },
    wait: { fr: "Un instant…", en: "One moment…" },
    submit: { fr: "Créer mon compte", en: "Create my account" },
    haveOne: { fr: "J’ai déjà un compte", en: "I already have an account" },
    haveNone: { fr: "Je n’ai pas de compte", en: "I don’t have an account" },
    failed: { fr: "Une erreur est survenue. Réessayez dans un instant.", en: "Something went wrong. Try again in a moment." },
  },

  about: {
    title: { fr: "À propos", en: "About" },
    lead: { fr: "Signs aide à apprendre l’alphabet manuel de la langue des signes française. Vous formez une lettre devant votre webcam, et votre navigateur vous dit si c’est la bonne.", en: "Signs helps you learn the manual alphabet of French Sign Language (LSF). You form a letter in front of your webcam, and your browser tells you if it is the right one." },
    howTitle: { fr: "Comment la caméra lit votre main", en: "How the camera reads your hand" },
    how: [
      { title: { fr: "Repérer", en: "Locate" }, text: { fr: "MediaPipe place 21 points sur les articulations de la main, image par image.", en: "MediaPipe places 21 points on the joints of your hand, frame by frame." } },
      { title: { fr: "Lire", en: "Read" }, text: { fr: "Un petit réseau de neurones de 147 Ko compare la forme de ces points aux 23 lettres immobiles.", en: "A small 147 KB neural network compares the shape of those points with the 23 still letters." } },
      { title: { fr: "Expliquer", en: "Explain" }, text: { fr: "Si la lettre n’est pas la bonne, chaque doigt est comparé à la pose attendue pour vous dire lequel corriger.", en: "If the letter is wrong, each finger is compared with the expected pose to tell you which one to correct." } },
    ],
    local: { fr: "Tout s’exécute sur votre appareil. Aucune image n’est envoyée, enregistrée ou utilisée pour l’entraînement.", en: "Everything runs on your device. No image is sent, recorded or used for training." },
    limitsTitle: { fr: "Ce qu’il faut savoir", en: "What to keep in mind" },
    // Avant, en gras, apres.
    accuracy: [
      { fr: "Le modèle a appris sur les mains de deux personnes. Retirées à tour de rôle de l’entraînement, elles donnent une estimation de ", en: "The model learned from two people’s hands. Leaving each of them out of training in turn gives an estimate of " },
      { fr: "90,2\u00a0% de lettres justes", en: "90.2% of letters read correctly" },
      { fr: " sur une main inconnue. C’est une estimation sur peu de monde, pas une garantie.", en: " on an unknown hand. This is an estimate from very few people, not a guarantee." },
    ],
    confusions: { fr: "Les hésitations les plus fréquentes\u00a0: R et U, F et T. Si la caméra se trompe alors que votre main ressemble au modèle, fiez-vous au modèle.", en: "It hesitates most often between R and U, and between F and T. If the camera gets it wrong while your hand looks like the model, trust the model." },
    scope: { fr: "J, P et Z demandent un mouvement que la caméra ne vérifie pas encore. Et l’alphabet n’est qu’une petite partie de la LSF\u00a0: pour aller plus loin, rien ne remplace un cours avec une personne sourde.", en: "J, P and Z need a movement the camera does not check yet. And the alphabet is only a small part of LSF: to go further, nothing replaces a class with a deaf teacher." },
    creditsTitle: { fr: "Crédits", en: "Credits" },
    credits: [
      { title: { fr: "Photos de l’alphabet", en: "Alphabet photos" }, text: { fr: "Clairette, Wikimedia Commons, CC BY-SA. Elles ont servi de référence aux mains 3D.", en: "Clairette, Wikimedia Commons, CC BY-SA. They were the reference for the 3D hands." } },
      { title: { fr: "Couleurs", en: "Colours" }, text: { fr: "Inspirées du drapeau sourd créé par l’artiste Arnaud Balard\u00a0: bleu nuit, turquoise et jaune.", en: "Inspired by the Deaf flag designed by the artist Arnaud Balard: navy blue, turquoise and yellow." } },
      { title: { fr: "Détection de la main", en: "Hand detection" }, text: { fr: "MediaPipe Hand Landmarker (Google), Apache 2.0.", en: "MediaPipe Hand Landmarker (Google), Apache 2.0." } },
      { title: { fr: "Caractère", en: "Typeface" }, text: { fr: "Bricolage Grotesque, de Mathieu Triay, SIL OFL 1.1.", en: "Bricolage Grotesque, by Mathieu Triay, SIL OFL 1.1." } },
      { title: { fr: "Code et modèle", en: "Code and model" }, text: { fr: "Licence AGPL-3.0\u00a0: réutilisables, à condition de publier vos modifications.", en: "AGPL-3.0 licence: free to reuse, as long as you publish your changes." } },
    ],
    tryIt: { fr: "Essayer la caméra", en: "Try the camera" },
    source: { fr: "Voir le code source", en: "View the source code" },
  },

  // Messages de la console, pour qui ouvre les outils de developpement.
  console: {
    workerStopped: { fr: "Worker interrompu", en: "Worker stopped" },
    noWorker: { fr: "Reconnaissance en worker impossible, repli sur la page", en: "Recognition cannot run in a worker, falling back to the page" },
    loadFailed: { fr: "Chargement de la reconnaissance impossible", en: "Recognition could not load" },
    readFailed: { fr: "Lecture de l’image impossible", en: "Could not read the frame" },
  },
});
