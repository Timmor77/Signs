// Contenu des lecons, indexe par le `slug` du catalogue (seed_content.py cote
// serveur, catalog.js cote client).
import { LETTERS, STATIC_ORDER, similarLetters } from "./letters.js";

// --- Quiz visuels. Deterministes : l'ordre des reponses ne bouge pas entre
// deux affichages d'une meme lecon. ---

function shuffled(letter, count) {
  const options = [letter, ...similarLetters(letter).slice(0, count - 1)];
  const shift = letter.charCodeAt(0) % options.length;
  return [...options.slice(shift), ...options.slice(0, shift)];
}

// Une main est montree, quelle est la lettre ?
const readSign = (letter) => ({ type: "quiz", kind: "lire", letter, options: shuffled(letter, 4), prompt: "Quelle est cette lettre ?", explain: LETTERS[letter].detail });
// Une lettre est donnee, quelle est la bonne main ?
const findSign = (letter) => ({ type: "quiz", kind: "trouver", letter, options: shuffled(letter, 4), prompt: `Où est la lettre ${letter} ?`, explain: LETTERS[letter].detail });

function moving(letters) {
  const [letter] = letters.filter((item) => LETTERS[item].dynamic);
  const still = "Formez chaque lettre devant la caméra. Tenez la pose un instant pour la valider";
  return letter ? `${still}. Pour le ${letter}, faites le geste en entier.` : `${still}.`;
}

function alphabetLesson(letters, { title, body, compare = [], quiz }) {
  return [
    { type: "read", title, body, spell: letters.join("") },
    ...letters.map((letter) => ({ type: "letter", letter })),
    ...compare.map((group) => ({ type: "compare", ...group })),
    { type: "practice", letters, title: "À vous de signer", body: moving(letters) },
    ...quiz,
  ];
}

export const LESSON_CONTENT = {
  "bienvenue-lsf": [
    {
      type: "read",
      title: "Une langue à part entière",
      spell: "LSF",
      body: [
        "La langue des signes française (LSF) a sa propre grammaire. Ce n’est pas du français traduit geste par geste.",
        "Elle passe par les mains, le regard, l’expression du visage et l’espace devant soi. Depuis la loi du 11 février 2005, elle est reconnue en France « comme une langue à part entière ».",
      ],
    },
    {
      type: "read",
      title: "Une longue histoire",
      spell: "PARIS",
      body: [
        "Vers 1760, l’abbé Charles-Michel de l’Épée ouvre à Paris une école gratuite pour les enfants sourds et fait entrer les signes dans l’enseignement.",
        "En 1880, le congrès de Milan impose la méthode orale. Les signes sont écartés des écoles pendant près d’un siècle.",
      ],
    },
    {
      type: "read",
      title: "Épeler avec la main",
      spell: "MILAN",
      body: [
        "L’alphabet manuel, ou dactylologie, sert à épeler un prénom, un lieu ou un mot qui n’a pas encore de signe.",
        "Chaque pays a le sien. Sur internet, beaucoup de tableaux montrent l’alphabet américain : le T, le H ou le X n’y ont pas la même forme qu’en LSF.",
      ],
    },
    {
      type: "quiz",
      kind: "texte",
      prompt: "La LSF, c’est avant tout…",
      options: ["une langue avec sa propre grammaire", "du français traduit mot à mot en gestes", "la même langue dans tous les pays"],
      answer: 0,
      explain: "Chaque pays a sa langue des signes, et la grammaire de la LSF est indépendante de celle du français.",
    },
    {
      type: "quiz",
      kind: "texte",
      prompt: "À quoi sert l’alphabet manuel ?",
      options: ["À remplacer tous les signes", "À épeler un prénom, un lieu ou un mot sans signe", "À compter"],
      answer: 1,
      explain: "La dactylologie complète la LSF. Dans une conversation, on signe surtout des mots entiers.",
    },
  ],
  "premiers-gestes": [
    {
      type: "read",
      title: "Bien se placer",
      body: [
        "Faites face à votre interlocuteur, épaules détendues. La main qui épelle se place devant l’épaule, coude près du corps.",
        "La paume regarde la personne en face, sauf pour quelques lettres comme le M, le N ou le Q.",
      ],
    },
    {
      type: "read",
      title: "Une seule main, toujours la même",
      spell: "MAIN",
      body: [
        "On épelle avec sa main dominante. Si vous êtes gaucher, indiquez-le dans la page Progrès : tous les modèles seront inversés.",
        "Gardez la main immobile entre deux lettres. Seuls les doigts changent de forme, et un mouvement léger sépare deux lettres identiques.",
      ],
    },
    {
      type: "read",
      title: "Le bon cadrage",
      body: [
        "Devant la caméra, montrez la main entière, poignet compris, à une cinquantaine de centimètres.",
        "Un fond uni et une lumière de face aident la reconnaissance. L’image s’affiche en miroir : reproduisez le modèle comme devant une glace.",
      ],
    },
    {
      type: "quiz",
      kind: "texte",
      prompt: "Avec quelle main épelle-t-on ?",
      options: ["Les deux à la fois", "Toujours la droite", "Sa main dominante"],
      answer: 2,
      explain: "Droitier ou gaucher, on garde la même main du début à la fin du mot.",
    },
  ],
  "formes-base": [
    {
      type: "read",
      title: "Quatre choses à observer",
      body: [
        "Un signe se décrit par la forme de la main, son emplacement, son orientation et son mouvement.",
        "Pour l’alphabet, la forme compte le plus. Commençons par trois formes simples : le poing, la main à plat et la main arrondie.",
      ],
    },
    { type: "letter", letter: "S" },
    { type: "letter", letter: "B" },
    { type: "letter", letter: "C" },
    { type: "practice", letters: ["S", "B", "C"], title: "Vos trois premières formes", body: "Formez chaque lettre devant la caméra. Tenez la pose un instant pour la valider." },
    readSign("B"),
    findSign("C"),
  ],
  "alphabet-lsf": [
    {
      type: "read",
      title: "Les 26 lettres",
      spell: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
      body: [
        "Sur les 26 lettres, 23 sont immobiles : on tient la forme un instant.",
        "J, P et Z demandent un mouvement. La main 3D vous montre le geste, et la caméra le suit étape par étape.",
      ],
    },
    { type: "compare", letters: ["D", "G", "L"], title: "Un index dressé, trois lettres", text: "Le pouce fait toute la différence : en rond avec les autres doigts (D), collé à l’index (G) ou écarté (L)." },
    { type: "practice", letters: ["L", "V", "Y"], title: "Trois lettres faciles à lire", body: "Ces formes sont très nettes pour la caméra. Idéal pour la prendre en main." },
    readSign("L"),
    findSign("V"),
    readSign("Y"),
  ],
  "lettres-a-f": alphabetLesson(["A", "B", "C", "D", "E", "F"], {
    title: "De A à F",
    body: ["Prenez le temps de sentir la position de chaque doigt. Vous pouvez faire tourner la main pour la voir de côté.", "Le C et le D se montrent de profil."],
    compare: [{ letters: ["A", "E"], title: "A ou E ?", text: "Poing fermé et pouce écarté pour le A. Pour le E, la main reste entrouverte, en griffe." }],
    quiz: [readSign("D"), findSign("E"), readSign("A"), findSign("F")],
  }),
  "lettres-g-l": alphabetLesson(["G", "H", "I", "J", "K", "L"], {
    title: "De G à L",
    body: ["Le H est une forme propre à la LSF : index et auriculaire dressés.", "Le J est la première lettre en mouvement. Suivez la main, elle rejoue le geste en boucle."],
    compare: [{ letters: ["G", "L"], title: "G ou L ?", text: "Le pouce reste contre l’index pour le G, il s’ouvre à angle droit pour le L." }],
    quiz: [readSign("H"), findSign("K"), readSign("G"), findSign("I")],
  }),
  "lettres-m-r": alphabetLesson(["M", "N", "O", "P", "Q", "R"], {
    title: "De M à R",
    body: ["M et N se signent sur le côté, le dos de la main vers la caméra.", "Le P et le Q regardent vers le sol."],
    compare: [{ letters: ["M", "N"], title: "M ou N ?", text: "Même orientation. Le N ne garde que l’index et le majeur tendus." }],
    quiz: [readSign("N"), findSign("Q"), readSign("R"), findSign("O")],
  }),
  "lettres-s-z": alphabetLesson(["S", "T", "U", "V", "W", "X", "Y", "Z"], {
    title: "De S à Z",
    body: ["La dernière série réunit les lettres les plus faciles à confondre.", "Le X se fait avec deux doigts en crochet, et le Z se trace dans l’air."],
    compare: [
      { letters: ["F", "T"], title: "F ou T ?", text: "Tout se joue au pouce : à l’extérieur de l’index pour le F, du côté de la paume pour le T." },
      { letters: ["U", "R", "V"], title: "U, R ou V ?", text: "Index et majeur parallèles pour le U, croisés pour le R, écartés pour le V." },
    ],
    quiz: [readSign("T"), findSign("X"), readSign("U"), findSign("W"), readSign("S")],
  }),
  nombres: [
    {
      type: "read",
      title: "On compte à partir du pouce",
      body: [
        "En LSF, « un » se fait avec le pouce, pas avec l’index. Deux ajoute l’index, trois ajoute le majeur.",
        "La caméra ne reconnaît que les lettres pour l’instant : ces cartes se travaillent à l’œil.",
      ],
    },
    ...[1, 2, 3, 4, 5].map((number) => ({ type: "number", number: String(number) })),
    {
      type: "read",
      title: "De six à neuf",
      body: [
        "Une main pleine vaut cinq, l’autre ajoute le reste. Six se montre avec une main ouverte et un pouce tendu, sept avec une main ouverte et un « deux ».",
        "Certains tableaux donnent une forme à une seule main. Pour les voir signées en vidéo, consultez le dictionnaire Elix.",
      ],
      link: { label: "Ouvrir le dictionnaire Elix", url: "https://dico.elix-lsf.fr/" },
    },
    { type: "quiz", kind: "nombre", number: "1", options: ["2", "1", "4", "3"], prompt: "Où est le chiffre 1 ?", explain: numberNote(1) },
    { type: "quiz", kind: "nombre", number: "4", options: ["3", "5", "4", "2"], prompt: "Où est le chiffre 4 ?", explain: numberNote(4) },
  ],
  "se-presenter": [
    {
      type: "read",
      title: "Épeler son prénom",
      spellName: true,
      body: [
        "Se présenter commence souvent par là : on épelle son prénom, lettre après lettre.",
        "Cherchez la régularité plutôt que la vitesse. Une lettre nette vaut mieux que trois lettres floues.",
      ],
    },
    { type: "word", title: "Votre prénom", body: "Écrivez-le, regardez la main l’épeler, puis signez-le à votre tour." },
  ],
  vocabulaire: [
    {
      type: "read",
      title: "Enchaîner les lettres",
      spell: "SALUT",
      body: [
        "Épeler un mot, c’est passer d’une forme à l’autre sans relâcher la main entre deux lettres.",
        "Choisissez un mot court et répétez-le jusqu’à ne plus réfléchir à chaque lettre.",
      ],
    },
    { type: "words", title: "Choisissez un mot", words: ["SALUT", "MERCI", "CAFE", "AMI", "LUNE", "BRAVO", "ECOLE", "MUSIQUE"], body: "Signez-le devant la caméra, du début à la fin." },
    { type: "quiz", kind: "mot", word: "AMI", options: ["AMI", "SKI", "ANE"], answer: 0, prompt: "Quel mot est épelé ?", explain: "A, M, I." },
    { type: "quiz", kind: "mot", word: "LUNE", options: ["LIRE", "DUNE", "LUNE"], answer: 2, prompt: "Quel mot est épelé ?", explain: "L, U, N, E. Avec un D, le pouce ferait un rond avec les autres doigts." },
    { type: "quiz", kind: "mot", word: "CAFE", options: ["CAGE", "CAFE", "CAVE"], answer: 1, prompt: "Quel mot est épelé ?", explain: "C, A, F, E." },
  ],
  revision: [
    { type: "read", title: "Les paires à ne pas confondre", spell: "FTURVMN", body: ["Huit questions sur les lettres qui se ressemblent le plus, puis une série de mémoire à la caméra."] },
    readSign("F"), readSign("R"), findSign("U"), findSign("T"), readSign("K"), findSign("D"), readSign("M"), findSign("S"),
    { type: "practice", letters: ["F", "T", "U", "R", "V", "M", "N"], memory: true, title: "De mémoire", body: "Le modèle est caché. Retrouvez chaque forme, et affichez-le seulement si vous bloquez." },
  ],
};

function numberNote(number) {
  return number === 1 ? "Le pouce compte en premier. L’index levé est la forme américaine." : "Les quatre doigts sont tendus et le pouce se replie dans la paume.";
}

export const lessonContent = (slug) => LESSON_CONTENT[slug] ?? null;
export { STATIC_ORDER };
