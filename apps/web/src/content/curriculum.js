// Contenu pédagogique — source de vérité unique du curriculum.
//
// Le catalogue (titres, durées, ordre) vient du backend (`GET /api/courses/`) ;
// ce module fournit le *contenu* de chaque leçon, indexé par le `slug` du
// backend. Les slugs sont donc le contrat entre les deux — voir seed_content.py.
//
// Les descriptions de configuration décrivent la main telle que le
// reconnaisseur l'attend (mêmes données que l'entraînement), et servent aussi
// de légende à la page caméra. Ne pas les dupliquer ailleurs.

export const LETTERS = {
  A: { tip: "Poing fermé, pouce le long de l’index.", detail: "Le pouce reste collé sur le côté de l’index, jamais rentré dans la paume." },
  B: { tip: "Doigts tendus et serrés, pouce replié sur la paume.", detail: "Les quatre doigts pointent vers le haut, bien serrés ; le pouce se plie devant la paume." },
  C: { tip: "La main dessine un arc, comme pour tenir un verre.", detail: "Pouce et doigts forment un C ouvert, sans se toucher." },
  D: { tip: "Index vers le haut, les autres doigts touchent le pouce.", detail: "Seul l’index est dressé ; majeur, annulaire et auriculaire se rejoignent sur le pouce." },
  E: { tip: "Doigts repliés, bouts posés contre le pouce.", detail: "Les doigts se recourbent vers la paume, leurs bouts touchant le pouce replié." },
  F: { tip: "Pouce et index se touchent, les autres doigts tendus.", detail: "Index et pouce forment un rond ; les trois autres doigts restent tendus et écartés." },
  G: { tip: "Index et pouce à l’horizontale, main de profil.", detail: "La main est de profil, index et pouce parallèles pointant sur le côté." },
  H: { tip: "Index et majeur tendus ensemble, à l’horizontale.", detail: "Deux doigts serrés pointent sur le côté, main de profil." },
  I: { tip: "Auriculaire vers le haut, poing fermé.", detail: "Seul le petit doigt se dresse ; le reste forme un poing." },
  J: { tip: "Comme I, puis l’auriculaire trace un J en l’air.", detail: "J commence comme la lettre I, puis dessine la courbe du J — c’est une lettre en mouvement.", dynamic: true },
  K: { tip: "Index et majeur écartés, pouce entre les deux.", detail: "Index et majeur en V vers le haut, le pouce vient se placer entre les deux." },
  L: { tip: "Index vers le haut, pouce ouvert sur le côté.", detail: "Index et pouce forment un angle droit, un L bien net." },
  M: { tip: "Trois doigts repliés sur le pouce.", detail: "Le pouce passe sous trois doigts qui le recouvrent — à distinguer du N, qui n’en couvre que deux." },
  N: { tip: "Deux doigts repliés sur le pouce.", detail: "Comme le M, mais index et majeur seulement passent par-dessus le pouce." },
  O: { tip: "Les doigts forment un cercle avec le pouce.", detail: "Tous les doigts se courbent pour rejoindre le pouce en un O fermé." },
  P: { tip: "Comme K, mais orientée vers le bas.", detail: "P reprend la forme du K dirigée vers le bas, avec un léger mouvement — lettre dynamique.", dynamic: true },
  Q: { tip: "Comme G, mais dirigée vers le bas.", detail: "Index et pouce pointent vers le sol, main de profil." },
  R: { tip: "Index et majeur croisés.", detail: "Les deux doigts se croisent l’un sur l’autre, dressés vers le haut — à distinguer du U, où ils restent parallèles." },
  S: { tip: "Poing fermé, pouce devant les doigts.", detail: "Poing serré, le pouce passe devant les doigts repliés." },
  T: { tip: "Pouce glissé entre index et majeur.", detail: "Le poing se ferme et le pouce se glisse entre l’index et le majeur." },
  U: { tip: "Index et majeur tendus et serrés, vers le haut.", detail: "Deux doigts collés pointent vers le haut — contrairement au R ils ne se croisent pas, contrairement au V ils restent serrés." },
  V: { tip: "Index et majeur écartés en V.", detail: "Le classique signe de la victoire, deux doigts bien écartés." },
  W: { tip: "Trois doigts écartés en W.", detail: "Index, majeur et annulaire tendus et écartés." },
  X: { tip: "Index plié en crochet.", detail: "Seul l’index se dresse puis se plie en crochet ; le reste est fermé." },
  Y: { tip: "Pouce et auriculaire écartés, le reste fermé.", detail: "Le pouce et le petit doigt s’écartent, comme le geste « appelle-moi »." },
  Z: { tip: "L’index trace un Z en l’air.", detail: "Z se dessine dans l’espace avec l’index — lettre en mouvement.", dynamic: true },
};

export const STATIC_ORDER = Object.keys(LETTERS).filter((l) => !LETTERS[l].dynamic);

// Illustrations optionnelles de l'alphabet. Voir public/alphabet/README.md :
// déposez a.jpg … z.jpg puis passez ce drapeau à true — les fiches lettres
// afficheront la photo au lieu de la plaque typographique.
export const ALPHABET_IMAGES_READY = true;
export const ALPHABET_IMAGE_CREDIT = "Illustration : Clairette · Wikimedia Commons · CC BY-SA";
export function letterImagePath(letter) {
  // Relatif a la base du site : « / » en local, « /Signs/ » sur GitHub Pages.
  return `${import.meta.env.BASE_URL}alphabet/${letter.toLowerCase()}.jpg`;
}

// Les nombres se signent d'une seule main, paume vers l'interlocuteur. Les
// formes 0 à 5 sont intuitives (on lève les doigts) ; 6 à 10 ont des
// configurations dédiées. La caméra ne reconnaît pas encore les nombres.
export const NUMBERS = [
  { glyph: "0", title: "Le zéro", detail: "La main forme un cercle fermé, doigts joints contre le pouce — comme la lettre O." },
  { glyph: "1", title: "Le chiffre 1", detail: "L’index se lève, les autres doigts repliés, paume tournée vers la personne." },
  { glyph: "2", title: "Le chiffre 2", detail: "Index et majeur levés ; la paume reste face à l’interlocuteur." },
  { glyph: "3", title: "Le chiffre 3", detail: "Trois doigts levés — on continue à compter naturellement." },
  { glyph: "4", title: "Le chiffre 4", detail: "Quatre doigts levés, le pouce replié dans la paume." },
  { glyph: "5", title: "Le chiffre 5", detail: "La main ouverte, les cinq doigts écartés." },
];

// --- Générateurs de quiz déterministes (options stables entre deux rendus) ---

function pick(list, from, offsets) {
  const i = from.indexOf(list);
  return offsets.map((o) => from.filter((l) => l !== list)[(i + o) % (from.length - 1)]);
}

function descriptionQuiz(letter) {
  const distractors = pick(letter, STATIC_ORDER, [2, 9, 15]);
  const options = distractors.map((l) => ({ text: LETTERS[l].tip, correct: false }));
  options.splice(letter.charCodeAt(0) % 4, 0, { text: LETTERS[letter].tip, correct: true });
  return {
    type: "quiz",
    prompt: `Quelle main correspond à la lettre « ${letter} » ?`,
    options,
    explain: `${letter} — ${LETTERS[letter].detail}`,
  };
}

function identifyQuiz(letter) {
  const distractors = pick(letter, STATIC_ORDER, [4, 11, 18]);
  const options = distractors.map((l) => ({ text: l, correct: false }));
  options.splice((letter.charCodeAt(0) + 1) % 4, 0, { text: letter, correct: true });
  return {
    type: "quiz",
    hint: LETTERS[letter].tip,
    prompt: "Quelle lettre forme-t-on ainsi ?",
    options,
    explain: `C’est la lettre ${letter}. ${LETTERS[letter].detail}`,
  };
}

function alphabetLesson(letters, intro) {
  const usable = letters.filter((l) => !LETTERS[l].dynamic);
  return {
    steps: [
      { type: "read", tag: "Aperçu", title: `Les lettres ${letters[0]} à ${letters.at(-1)}`, body: intro },
      ...letters.map((l) => ({ type: "letter", letter: l })),
      {
        type: "practice",
        letters: usable,
        title: "À vous de signer",
        body: "Ouvrez la caméra et formez chaque lettre jusqu’à la validation. La reconnaissance tourne à 100 % dans votre navigateur.",
      },
      descriptionQuiz(usable[0]),
      identifyQuiz(usable[Math.min(3, usable.length - 1)]),
    ],
  };
}

// --- Le curriculum, indexé par slug backend ---

export const LESSON_CONTENT = {
  "bienvenue-lsf": {
    steps: [
      {
        type: "read",
        tag: "Culture",
        title: "Bienvenue en Langue des Signes Française",
        body: [
          "La LSF est une langue à part entière, avec sa propre grammaire et sa propre syntaxe — ce n’est pas du français traduit geste par geste.",
          "Utilisée par la communauté sourde en France, elle est reconnue comme langue officielle depuis 2005. On l’apprend par les mains, le regard, l’espace et les expressions du visage.",
        ],
      },
      {
        type: "read",
        tag: "Histoire",
        title: "Une langue, une longue histoire",
        body: [
          "Vers 1760, l’abbé Charles-Michel de l’Épée fonde à Paris la première école publique et gratuite pour enfants sourds, et fait entrer les signes dans l’enseignement.",
          "En 1880, le congrès de Milan impose la méthode orale et écarte la langue des signes des écoles pendant près d’un siècle. En France, la loi du 11 février 2005 reconnaît enfin la LSF comme une langue à part entière.",
        ],
      },
      {
        type: "read",
        tag: "Point de départ",
        title: "La dactylologie",
        body: [
          "L’alphabet manuel — la dactylologie — permet d’épeler un prénom, un lieu ou un mot qui n’a pas encore de signe.",
          "C’est la base idéale pour commencer : précise, sans mouvement du corps, et parfaite pour prendre confiance. C’est ce que cette application vous fait pratiquer en direct.",
        ],
      },
      {
        type: "quiz",
        prompt: "La LSF, c’est avant tout…",
        options: [
          { text: "une langue à part entière, avec sa propre grammaire", correct: true },
          { text: "du français traduit mot à mot en gestes", correct: false },
          { text: "une méthode de communication universelle à tous les pays", correct: false },
        ],
        explain: "Chaque pays a sa langue des signes ; la LSF a sa grammaire propre, indépendante du français.",
      },
    ],
  },
  "premiers-gestes": {
    steps: [
      {
        type: "read",
        tag: "Posture",
        title: "Se placer dans l’espace",
        body: [
          "Faites face à votre interlocuteur, épaules détendues. Les mains signent dans un espace naturel, devant le buste et jusqu’au visage.",
          "Inutile de forcer ou de tendre le bras : un geste clair et posé se lit bien mieux qu’un geste rapide.",
        ],
      },
      {
        type: "read",
        tag: "Le regard",
        title: "Regarder, c’est parler",
        body: [
          "En LSF, le regard porte du sens : il indique de qui ou de quoi on parle, et maintient le contact.",
          "Quand vous vous entraînez à la caméra, gardez la main bien dans le cadre, paume vers l’objectif.",
        ],
      },
      {
        type: "quiz",
        prompt: "Où se déroulent la plupart des signes ?",
        options: [
          { text: "Dans l’espace devant le buste et le visage", correct: true },
          { text: "Le plus loin possible du corps", correct: false },
          { text: "Uniquement au niveau de la taille", correct: false },
        ],
        explain: "L’espace de signation naturel se situe devant vous, du buste au visage.",
      },
    ],
  },
  "formes-base": {
    steps: [
      {
        type: "read",
        tag: "Fondamentaux",
        title: "La configuration de la main",
        body: [
          "Un signe se construit sur quatre paramètres : la configuration (la forme de la main), son emplacement, son orientation et son mouvement.",
          "L’alphabet manuel travaille surtout la configuration : chaque lettre est une forme précise à mémoriser. Commençons par trois formes de base.",
        ],
      },
      { type: "letter", letter: "A" },
      { type: "letter", letter: "B" },
      { type: "letter", letter: "C" },
      identifyQuiz("B"),
    ],
  },
  "alphabet-lsf": {
    steps: [
      {
        type: "read",
        tag: "Vue d’ensemble",
        title: "Les 26 lettres de la main",
        body: [
          "L’alphabet manuel compte 26 lettres. 23 d’entre elles sont statiques : une forme fixe qu’on tient un instant.",
          "Trois lettres — J, P et Z — demandent un mouvement. Elles arriveront avec le modèle temporel ; pour l’instant, on se concentre sur les 23 statiques, que la caméra sait valider.",
        ],
      },
      {
        type: "practice",
        letters: STATIC_ORDER,
        title: "Essayez l’alphabet en direct",
        body: "La caméra reconnaît les 23 lettres statiques localement. Formez-en quelques-unes pour prendre la main.",
      },
      descriptionQuiz("A"),
      identifyQuiz("L"),
    ],
  },
  "lettres-a-f": alphabetLesson(["A", "B", "C", "D", "E", "F"], [
    "Six lettres pour démarrer. Prenez le temps de sentir la position de chaque doigt avant de passer à la caméra.",
    "Attention au A : le pouce longe l’index, il ne se cache pas dans la paume.",
  ]),
  "lettres-g-l": alphabetLesson(["G", "H", "I", "J", "K", "L"], [
    "Deux lettres de profil (G, H), deux formes verticales (I, L) et le K. Le J, lui, se trace en mouvement : on l’observe ici, la caméra le validera plus tard.",
  ]),
  "lettres-m-r": alphabetLesson(["M", "N", "O", "P", "Q", "R"], [
    "M et N se ressemblent : comptez les doigts posés sur le pouce (trois pour M, deux pour N). Le P demande un mouvement et sera validé plus tard.",
  ]),
  "lettres-s-z": alphabetLesson(["S", "T", "U", "V", "W", "X", "Y", "Z"], [
    "La dernière ligne droite. Surveillez le trio U / V / R : serrés et droits pour U, écartés pour V, croisés pour R. Le Z se trace en l’air.",
  ]),
  nombres: {
    steps: [
      {
        type: "read",
        tag: "Compter",
        title: "Les nombres en LSF",
        body: [
          "Les nombres se signent d’une seule main, la paume tournée vers la personne à qui l’on parle. De 0 à 5, c’est intuitif : on lève les doigts.",
          "Au-delà (6 à 10, puis les dizaines), des configurations dédiées prennent le relais. La caméra reconnaît pour l’instant l’alphabet ; ces cartes sont là pour l’œil et la mémoire.",
        ],
      },
      ...NUMBERS.map((n) => ({ type: "sign", glyph: n.glyph, eyebrow: "Nombre", title: n.title, detail: n.detail })),
      {
        type: "quiz",
        prompt: "Comment signe-t-on le chiffre 5 ?",
        options: [
          { text: "La main ouverte, les cinq doigts écartés", correct: true },
          { text: "Le poing fermé, pouce devant", correct: false },
          { text: "L’index et le majeur croisés", correct: false },
        ],
        explain: "De 1 à 5, on lève simplement le nombre de doigts correspondant, paume vers l’avant.",
      },
    ],
  },
  "se-presenter": {
    steps: [
      {
        type: "read",
        tag: "Mise en pratique",
        title: "Épeler son prénom",
        body: [
          "Se présenter commence souvent par épeler son prénom en dactylologie — exactement ce que vous venez d’apprendre.",
          "Enchaînez les lettres de votre prénom, lettre après lettre, sans précipitation. C’est le meilleur exercice pour ancrer l’alphabet.",
        ],
      },
      {
        type: "practice",
        letters: STATIC_ORDER,
        title: "Épelez votre prénom",
        body: "Ouvrez la caméra et formez les lettres de votre prénom l’une après l’autre.",
      },
    ],
  },
  vocabulaire: {
    steps: [
      {
        type: "read",
        tag: "Aperçu",
        title: "Quelques signes du quotidien",
        body: [
          "Au-delà de l’alphabet, la LSF possède des milliers de signes lexicaux : « bonjour », « merci », « oui », « non »…",
          "La reconnaissance de cette application est centrée sur l’alphabet manuel. Le vocabulaire lexical fera l’objet d’un module dédié — cette leçon en pose l’intention.",
        ],
      },
    ],
  },
  revision: {
    steps: [
      {
        type: "read",
        tag: "Révision",
        title: "On consolide",
        body: ["Un petit tour de contrôle sur ce que vous avez appris, puis une session libre à la caméra."],
      },
      identifyQuiz("C"),
      descriptionQuiz("R"),
      identifyQuiz("U"),
      descriptionQuiz("F"),
      {
        type: "practice",
        letters: STATIC_ORDER,
        title: "Session libre",
        body: "Enchaînez les lettres de votre choix à la caméra pour verrouiller vos acquis.",
      },
    ],
  },
};

export function lessonContent(slug) {
  return LESSON_CONTENT[slug]?.steps ?? null;
}
