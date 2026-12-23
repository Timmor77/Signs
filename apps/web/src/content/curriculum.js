// Contenu des lecons, indexe par le `slug` du catalogue (seed_content.py cote
// serveur, catalog.js cote client).
//
// Une seule structure pour les deux langues : seuls les textes changent. Changer
// de langue au milieu d'une lecon garde donc l'etape, les reponses et le score.
import { bilingual } from "../i18n.js";
import { isDynamic } from "../recognition/staticAlphabet.js";
import { LETTERS, similarLetters } from "./letters.js";

// --- Quiz visuels. Deterministes : l'ordre des reponses ne bouge pas entre
// deux affichages d'une meme lecon. ---

function shuffled(letter, count) {
  const options = [letter, ...similarLetters(letter).slice(0, count - 1)];
  const shift = letter.charCodeAt(0) % options.length;
  return [...options.slice(shift), ...options.slice(0, shift)];
}

const detailOf = (letter) => ({ fr: LETTERS.fr[letter].detail, en: LETTERS.en[letter].detail });

// Une main est montree, quelle est la lettre ?
const readSign = (letter) => ({ type: "quiz", kind: "lire", letter, options: shuffled(letter, 4), prompt: { fr: "Quelle est cette lettre ?", en: "Which letter is this?" }, explain: detailOf(letter) });
// Une lettre est donnee, quelle est la bonne main ?
const findSign = (letter) => ({ type: "quiz", kind: "trouver", letter, options: shuffled(letter, 4), prompt: { fr: `Où est la lettre ${letter} ?`, en: `Which hand shows ${letter}?` }, explain: detailOf(letter) });

const HOLD_EACH = { fr: "Formez chaque lettre devant la caméra. Tenez la pose un instant pour la valider.", en: "Form each letter in front of the camera. Hold it for a moment to validate it." };
const WHICH_WORD = { fr: "Quel mot est épelé ?", en: "Which word is being spelled?" };

function howToPractice(letters) {
  const letter = letters.find(isDynamic);
  return letter ? { fr: `${HOLD_EACH.fr} Pour le ${letter}, faites le geste en entier.`, en: `${HOLD_EACH.en} For ${letter}, make the whole movement.` } : HOLD_EACH;
}

function alphabetLesson(letters, { title, body, compare = [], quiz }) {
  return [
    { type: "read", title, body, spell: letters.join("") },
    ...letters.map((letter) => ({ type: "letter", letter })),
    ...compare.map((group) => ({ type: "compare", ...group })),
    { type: "practice", letters, title: { fr: "À vous de signer", en: "Your turn to sign" }, body: howToPractice(letters) },
    ...quiz,
  ];
}

// LESSON_CONTENT.fr["bienvenue-lsf"], LESSON_CONTENT.en["bienvenue-lsf"]…
export const LESSON_CONTENT = bilingual({
  "bienvenue-lsf": [
    {
      type: "read",
      title: { fr: "Une langue à part entière", en: "A language in its own right" },
      spell: "LSF",
      body: [
        { fr: "La langue des signes française (LSF) a sa propre grammaire. Ce n’est pas du français traduit geste par geste.", en: "French Sign Language (LSF, for langue des signes française) has its own grammar. It is not French translated gesture by gesture." },
        { fr: "Elle passe par les mains, le regard, l’expression du visage et l’espace devant soi. Depuis la loi du 11 février 2005, elle est reconnue en France « comme une langue à part entière ».", en: "It uses the hands, the eyes, facial expression and the space in front of the signer. French law has recognised it as a language in its own right since 11 February 2005." },
      ],
    },
    {
      type: "read",
      title: { fr: "Une longue histoire", en: "A long history" },
      spell: "PARIS",
      body: [
        { fr: "Vers 1760, l’abbé Charles-Michel de l’Épée ouvre à Paris une école gratuite pour les enfants sourds et fait entrer les signes dans l’enseignement.", en: "Around 1760, a priest named Charles-Michel de l’Épée opened a free school for deaf children in Paris and brought signs into the classroom." },
        { fr: "En 1880, le congrès de Milan impose la méthode orale. Les signes sont écartés des écoles pendant près d’un siècle.", en: "In 1880, the Milan congress imposed speech-only teaching. Signs were kept out of schools for nearly a century." },
      ],
    },
    {
      type: "read",
      title: { fr: "Épeler avec la main", en: "Spelling by hand" },
      spell: "MILAN",
      body: [
        { fr: "L’alphabet manuel, ou dactylologie, sert à épeler un prénom, un lieu ou un mot qui n’a pas encore de signe.", en: "The manual alphabet, or fingerspelling, is used to spell a name, a place or a word that has no sign yet." },
        { fr: "Chaque pays a le sien. Sur internet, beaucoup de tableaux montrent l’alphabet américain : le T, le H ou le X n’y ont pas la même forme qu’en LSF.", en: "Each country has its own. Many charts online show the American alphabet, where T, H and X do not have the same shape as in LSF." },
      ],
    },
    {
      type: "quiz",
      kind: "texte",
      prompt: { fr: "La LSF, c’est avant tout…", en: "LSF is first and foremost…" },
      options: [
        { fr: "une langue avec sa propre grammaire", en: "a language with its own grammar" },
        { fr: "du français traduit mot à mot en gestes", en: "French translated word for word into gestures" },
        { fr: "la même langue dans tous les pays", en: "the same language in every country" },
      ],
      answer: 0,
      explain: { fr: "Chaque pays a sa langue des signes, et la grammaire de la LSF est indépendante de celle du français.", en: "Each country has its own sign language, and LSF grammar is independent of French grammar." },
    },
    {
      type: "quiz",
      kind: "texte",
      prompt: { fr: "À quoi sert l’alphabet manuel ?", en: "What is the manual alphabet for?" },
      options: [
        { fr: "À remplacer tous les signes", en: "Replacing every sign" },
        { fr: "À épeler un prénom, un lieu ou un mot sans signe", en: "Spelling a name, a place or a word without a sign" },
        { fr: "À compter", en: "Counting" },
      ],
      answer: 1,
      explain: { fr: "La dactylologie complète la LSF. Dans une conversation, on signe surtout des mots entiers.", en: "Fingerspelling supplements LSF. In a conversation, people mostly sign whole words." },
    },
  ],
  "premiers-gestes": [
    {
      type: "read",
      title: { fr: "Bien se placer", en: "Finding your position" },
      body: [
        { fr: "Faites face à votre interlocuteur, épaules détendues. La main qui épelle se place devant l’épaule, coude près du corps.", en: "Face the person you are talking to, shoulders relaxed. Hold your spelling hand in front of your shoulder, elbow close to your body." },
        { fr: "La paume regarde la personne en face, sauf pour quelques lettres comme le M, le N ou le Q.", en: "Your palm faces the other person, except for a few letters such as M, N and Q." },
      ],
    },
    {
      type: "read",
      title: { fr: "Une seule main, toujours la même", en: "One hand, always the same one" },
      spell: { fr: "MAIN", en: "HAND" },
      body: [
        { fr: "On épelle avec sa main dominante. Si vous êtes gaucher, indiquez-le dans la page Progrès : tous les modèles seront inversés.", en: "Spell with your dominant hand. If you are left-handed, say so on the Progress page: every model will be mirrored." },
        { fr: "Gardez la main immobile entre deux lettres. Seuls les doigts changent de forme, et un mouvement léger sépare deux lettres identiques.", en: "Keep your hand still between letters. Only the fingers change shape, and a slight movement separates two identical letters." },
      ],
    },
    {
      type: "read",
      title: { fr: "Le bon cadrage", en: "Framing your hand" },
      body: [
        { fr: "Devant la caméra, montrez la main entière, poignet compris, à une cinquantaine de centimètres.", en: "Show the camera your whole hand, wrist included, from about 50 centimetres away." },
        { fr: "Un fond uni et une lumière de face aident la reconnaissance. L’image s’affiche en miroir : reproduisez le modèle comme devant une glace.", en: "A plain background and light from the front help recognition. The picture is mirrored: copy the model as if you were looking in a mirror." },
      ],
    },
    {
      type: "quiz",
      kind: "texte",
      prompt: { fr: "Avec quelle main épelle-t-on ?", en: "Which hand do you spell with?" },
      options: [
        { fr: "Les deux à la fois", en: "Both at once" },
        { fr: "Toujours la droite", en: "Always the right one" },
        { fr: "Sa main dominante", en: "Your dominant hand" },
      ],
      answer: 2,
      explain: { fr: "Droitier ou gaucher, on garde la même main du début à la fin du mot.", en: "Right-handed or left-handed, keep the same hand from the start of the word to the end." },
    },
  ],
  "formes-base": [
    {
      type: "read",
      title: { fr: "Quatre choses à observer", en: "Four things to look for" },
      body: [
        { fr: "Un signe se décrit par la forme de la main, son emplacement, son orientation et son mouvement.", en: "A sign is described by the shape of the hand, where it is, which way it faces and how it moves." },
        { fr: "Pour l’alphabet, la forme compte le plus. Commençons par trois formes simples : le poing, la main à plat et la main arrondie.", en: "For the alphabet, shape matters most. Let’s start with three simple shapes: the fist, the flat hand and the rounded hand." },
      ],
    },
    { type: "letter", letter: "S" },
    { type: "letter", letter: "B" },
    { type: "letter", letter: "C" },
    { type: "practice", letters: ["S", "B", "C"], title: { fr: "Vos trois premières formes", en: "Your first three shapes" }, body: HOLD_EACH },
    readSign("B"),
    findSign("C"),
  ],
  "alphabet-lsf": [
    {
      type: "read",
      title: { fr: "Les 26 lettres", en: "The 26 letters" },
      spell: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
      body: [
        { fr: "Sur les 26 lettres, 23 sont immobiles : on tient la forme un instant.", en: "Of the 26 letters, 23 are still: you hold the shape for a moment." },
        { fr: "J, P et Z demandent un mouvement. La main 3D vous montre le geste, et la caméra le suit étape par étape.", en: "J, P and Z are made with a movement. The 3D hand shows it to you, and the camera follows it step by step." },
      ],
    },
    {
      type: "compare",
      letters: ["D", "G", "L"],
      title: { fr: "Un index dressé, trois lettres", en: "One raised index finger, three letters" },
      text: { fr: "Le pouce fait toute la différence : en rond avec les autres doigts (D), collé à l’index (G) ou écarté (L).", en: "The thumb makes all the difference: in a ring with the other fingers (D), against the index finger (G) or away from it (L)." },
    },
    {
      type: "practice",
      letters: ["L", "V", "Y"],
      title: { fr: "Trois lettres faciles à lire", en: "Three letters that are easy to read" },
      body: { fr: "Ces formes sont très nettes pour la caméra. Idéal pour la prendre en main.", en: "These shapes are very clear to the camera, so they are a good way to get used to it." },
    },
    readSign("L"),
    findSign("V"),
    readSign("Y"),
  ],
  "lettres-a-f": alphabetLesson(["A", "B", "C", "D", "E", "F"], {
    title: { fr: "De A à F", en: "From A to F" },
    body: [
      { fr: "Prenez le temps de sentir la position de chaque doigt. Vous pouvez faire tourner la main pour la voir de côté.", en: "Take the time to feel where each finger goes. You can turn the hand to see it from the side." },
      { fr: "Le C et le D se montrent de profil.", en: "C and D are shown in profile." },
    ],
    compare: [{ letters: ["A", "E"], title: { fr: "A ou E ?", en: "A or E?" }, text: { fr: "Poing fermé et pouce écarté pour le A. Pour le E, la main reste entrouverte, en griffe.", en: "Closed fist and thumb out to the side for A. For E, the hand stays half open, like a claw." } }],
    quiz: [readSign("D"), findSign("E"), readSign("A"), findSign("F")],
  }),
  "lettres-g-l": alphabetLesson(["G", "H", "I", "J", "K", "L"], {
    title: { fr: "De G à L", en: "From G to L" },
    body: [
      { fr: "Le H est une forme propre à la LSF : index et auriculaire dressés.", en: "H is a shape specific to LSF: index and little fingers up." },
      { fr: "Le J est la première lettre en mouvement. Suivez la main, elle rejoue le geste en boucle.", en: "J is the first moving letter. Follow the hand, which repeats the movement in a loop." },
    ],
    compare: [{ letters: ["G", "L"], title: { fr: "G ou L ?", en: "G or L?" }, text: { fr: "Le pouce reste contre l’index pour le G, il s’ouvre à angle droit pour le L.", en: "The thumb stays against the index finger for G and opens at a right angle for L." } }],
    quiz: [readSign("H"), findSign("K"), readSign("G"), findSign("I")],
  }),
  "lettres-m-r": alphabetLesson(["M", "N", "O", "P", "Q", "R"], {
    title: { fr: "De M à R", en: "From M to R" },
    body: [
      { fr: "M et N se signent sur le côté, le dos de la main vers la caméra.", en: "M and N point sideways, with the back of the hand facing the camera." },
      { fr: "Le P et le Q regardent vers le sol.", en: "P and Q point at the floor." },
    ],
    compare: [{ letters: ["M", "N"], title: { fr: "M ou N ?", en: "M or N?" }, text: { fr: "Même orientation. Le N ne garde que l’index et le majeur tendus.", en: "Same direction. N keeps only the index and middle fingers straight." } }],
    quiz: [readSign("N"), findSign("Q"), readSign("R"), findSign("O")],
  }),
  "lettres-s-z": alphabetLesson(["S", "T", "U", "V", "W", "X", "Y", "Z"], {
    title: { fr: "De S à Z", en: "From S to Z" },
    body: [
      { fr: "La dernière série réunit les lettres les plus faciles à confondre.", en: "The last set has the letters that are easiest to mix up." },
      { fr: "Le X se fait avec deux doigts en crochet, et le Z se trace dans l’air.", en: "X uses two hooked fingers, and Z is drawn in the air." },
    ],
    compare: [
      { letters: ["F", "T"], title: { fr: "F ou T ?", en: "F or T?" }, text: { fr: "Tout se joue au pouce : à l’extérieur de l’index pour le F, du côté de la paume pour le T.", en: "It all comes down to the thumb: on the outer side of the index finger for F, on the palm side for T." } },
      { letters: ["U", "R", "V"], title: { fr: "U, R ou V ?", en: "U, R or V?" }, text: { fr: "Index et majeur parallèles pour le U, croisés pour le R, écartés pour le V.", en: "Index and middle fingers parallel for U, crossed for R, spread for V." } },
    ],
    quiz: [readSign("T"), findSign("X"), readSign("U"), findSign("W"), readSign("S")],
  }),
  nombres: [
    {
      type: "read",
      title: { fr: "On compte à partir du pouce", en: "Counting starts with the thumb" },
      body: [
        { fr: "En LSF, « un » se fait avec le pouce, pas avec l’index. Deux ajoute l’index, trois ajoute le majeur.", en: "In LSF, “one” is made with the thumb, not the index finger. Two adds the index finger, three adds the middle finger." },
        { fr: "La caméra ne reconnaît que les lettres pour l’instant : ces cartes se travaillent à l’œil.", en: "The camera only recognises letters for now, so practise these cards by eye." },
      ],
    },
    ...[1, 2, 3, 4, 5].map((number) => ({ type: "number", number: String(number) })),
    {
      type: "read",
      title: { fr: "De six à neuf", en: "From six to nine" },
      body: [
        { fr: "Une main pleine vaut cinq, l’autre ajoute le reste. Six se montre avec une main ouverte et un pouce tendu, sept avec une main ouverte et un « deux ».", en: "One open hand counts as five and the other adds the rest. Six is an open hand and a thumb, seven is an open hand and a “two”." },
        { fr: "Certains tableaux donnent une forme à une seule main. Pour les voir signées en vidéo, consultez le dictionnaire Elix.", en: "Some charts give a one-handed form. To see these numbers signed on video, look them up in Elix, an LSF dictionary in French." },
      ],
      link: { label: { fr: "Ouvrir le dictionnaire Elix", en: "Open the Elix dictionary" }, url: "https://dico.elix-lsf.fr/" },
    },
    { type: "quiz", kind: "nombre", number: "1", options: ["2", "1", "4", "3"], prompt: { fr: "Où est le chiffre 1 ?", en: "Which hand shows 1?" }, explain: { fr: "Le pouce compte en premier. L’index levé est la forme américaine.", en: "The thumb counts first. A raised index finger is the American form." } },
    { type: "quiz", kind: "nombre", number: "4", options: ["3", "5", "4", "2"], prompt: { fr: "Où est le chiffre 4 ?", en: "Which hand shows 4?" }, explain: { fr: "Les quatre doigts sont tendus et le pouce se replie dans la paume.", en: "The four fingers are straight and the thumb folds into the palm." } },
  ],
  "se-presenter": [
    {
      type: "read",
      title: { fr: "Épeler son prénom", en: "Spelling your name" },
      spellName: true,
      body: [
        { fr: "Se présenter commence souvent par là : on épelle son prénom, lettre après lettre.", en: "Introducing yourself often starts here: you spell your first name, letter by letter." },
        { fr: "Cherchez la régularité plutôt que la vitesse. Une lettre nette vaut mieux que trois lettres floues.", en: "Aim for a steady rhythm rather than speed. One clear letter is better than three blurry ones." },
      ],
    },
    { type: "word", title: { fr: "Votre prénom", en: "Your first name" }, body: { fr: "Écrivez-le, regardez la main l’épeler, puis signez-le à votre tour.", en: "Type it, watch the hand spell it, then sign it yourself." } },
  ],
  // On epelle des mots francais dans les deux langues : ce sont ceux qu'on
  // rencontre en LSF. En anglais, leur sens est donne a cote.
  vocabulaire: [
    {
      type: "read",
      title: { fr: "Enchaîner les lettres", en: "Linking the letters" },
      spell: "SALUT",
      body: [
        { fr: "Épeler un mot, c’est passer d’une forme à l’autre sans relâcher la main entre deux lettres.", en: "Spelling a word means going from one shape to the next without relaxing your hand in between." },
        { fr: "Choisissez un mot court et répétez-le jusqu’à ne plus réfléchir à chaque lettre.", en: "Pick a short word and repeat it until you no longer think about each letter. LSF signers spell in French, so the words here are French." },
      ],
    },
    {
      type: "words",
      title: { fr: "Choisissez un mot", en: "Pick a French word" },
      words: [
        { word: "SALUT", meaning: { fr: "", en: "hi" } },
        { word: "MERCI", meaning: { fr: "", en: "thank you" } },
        { word: "CAFE", meaning: { fr: "", en: "coffee" } },
        { word: "AMI", meaning: { fr: "", en: "friend" } },
        { word: "LUNE", meaning: { fr: "", en: "moon" } },
        { word: "BRAVO", meaning: { fr: "", en: "well done" } },
        { word: "ECOLE", meaning: { fr: "", en: "school" } },
        { word: "MUSIQUE", meaning: { fr: "", en: "music" } },
      ],
      body: { fr: "Signez-le devant la caméra, du début à la fin.", en: "Sign it in front of the camera, from start to finish." },
    },
    { type: "quiz", kind: "mot", word: "AMI", options: ["AMI", "SKI", "ANE"], answer: 0, prompt: WHICH_WORD, explain: { fr: "A, M, I.", en: "A, M, I: “friend” in French." } },
    { type: "quiz", kind: "mot", word: "LUNE", options: ["LIRE", "DUNE", "LUNE"], answer: 2, prompt: WHICH_WORD, explain: { fr: "L, U, N, E. Avec un D, le pouce ferait un rond avec les autres doigts.", en: "L, U, N, E: “moon” in French. For a D, the thumb would make a ring with the other fingers." } },
    { type: "quiz", kind: "mot", word: "CAFE", options: ["CAGE", "CAFE", "CAVE"], answer: 1, prompt: WHICH_WORD, explain: { fr: "C, A, F, E.", en: "C, A, F, E: café, “coffee” in French." } },
  ],
  revision: [
    {
      type: "read",
      title: { fr: "Les paires à ne pas confondre", en: "Pairs that are easy to confuse" },
      spell: "FTURVMN",
      body: [{ fr: "Huit questions sur les lettres qui se ressemblent le plus, puis une série de mémoire à la caméra.", en: "Eight questions on the letters that look most alike, then a round from memory on camera." }],
    },
    readSign("F"), readSign("R"), findSign("U"), findSign("T"), readSign("K"), findSign("D"), readSign("M"), findSign("S"),
    {
      type: "practice",
      letters: ["F", "T", "U", "R", "V", "M", "N"],
      memory: true,
      title: { fr: "De mémoire", en: "From memory" },
      body: { fr: "Le modèle est caché. Retrouvez chaque forme, et affichez-le seulement si vous bloquez.", en: "The model is hidden. Recall each shape, and only show the model if you get stuck." },
    },
  ],
});

export const lessonContent = (slug, language) => LESSON_CONTENT[language][slug] ?? null;
