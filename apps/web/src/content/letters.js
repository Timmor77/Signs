// Les 26 lettres de l'alphabet manuel de la LSF.
//
// Attention aux tableaux trouves en ligne : beaucoup montrent l'alphabet
// americain (ASL). G, H, J, M, N, T et X y sont differents. Les descriptions
// ci-dessous suivent les photos de Clairette et l'article « French manual
// alphabet » de Wikipedia (Padden et Gunsauls, 2003), et decrivent la main
// telle que le modele de reconnaissance l'attend.
import { bilingual } from "../i18n.js";

// LETTERS.fr.A, LETTERS.en.A…
export const LETTERS = bilingual({
  A: {
    tip: { fr: "Poing fermé, pouce écarté sur le côté.", en: "Closed fist, thumb out to the side." },
    detail: { fr: "Les quatre doigts sont repliés dans la paume et le pouce s’écarte vers l’extérieur. C’est lui qui distingue le A du S.", en: "The four fingers fold into the palm and the thumb moves away from the hand. The thumb is what separates A from S." },
  },
  B: {
    tip: { fr: "Doigts tendus et serrés, pouce replié sur la paume.", en: "Fingers straight and together, thumb folded over the palm." },
    detail: { fr: "Les quatre doigts pointent vers le haut, collés les uns aux autres. Le pouce se couche devant la paume.", en: "All four fingers point up, pressed against each other. The thumb lies across the front of the palm." },
  },
  C: {
    tip: { fr: "Main de profil, arrondie comme pour tenir un verre.", en: "Hand in profile, rounded as if holding a glass." },
    detail: { fr: "Tournez la main de profil : les doigts courbés et le pouce dessinent un C bien ouvert, sans se toucher.", en: "Turn your hand to show its side: the curved fingers and the thumb draw a wide-open C without touching." },
  },
  D: {
    tip: { fr: "Index dressé, les autres doigts font un rond avec le pouce.", en: "Index finger up, the other fingers make a ring with the thumb." },
    detail: { fr: "Montrez la main de profil pour que le rond soit visible. De face, la caméra le confond avec un H.", en: "Show your hand in profile so the ring is visible. From the front, the camera mistakes it for an H." },
  },
  E: {
    tip: { fr: "Doigts repliés en griffe, pouce replié à côté.", en: "Fingers bent like claws, thumb folded in beside them." },
    detail: { fr: "Le bout des doigts descend vers la paume, ongles visibles, sans fermer le poing.", en: "The fingertips come down towards the palm, nails showing, without closing into a fist." },
  },
  F: {
    tip: { fr: "L’index touche le pouce, les trois autres doigts s’écartent.", en: "Index finger touching the thumb, the other three fingers spread." },
    detail: { fr: "Le pouce se place du côté extérieur de l’index. Majeur, annulaire et auriculaire restent tendus et écartés.", en: "The thumb goes on the outer side of the index finger. The middle, ring and little fingers stay straight and spread." },
  },
  G: {
    tip: { fr: "Index dressé, pouce collé à sa base.", en: "Index finger up, thumb against its base." },
    detail: { fr: "Les trois autres doigts sont repliés. Gardez le pouce contre l’index : s’il s’écarte, c’est un L.", en: "The other three fingers are folded. Keep the thumb against the index finger: if it moves away, you get an L." },
  },
  H: {
    tip: { fr: "Index et auriculaire dressés.", en: "Index and little fingers up." },
    detail: { fr: "Le pouce retient le majeur et l’annulaire repliés. C’est une forme propre à la LSF, très différente du H américain.", en: "The thumb holds down the middle and ring fingers. This shape is specific to LSF and very different from the American H." },
  },
  I: {
    tip: { fr: "Auriculaire dressé, poing fermé.", en: "Little finger up, fist closed." },
    detail: { fr: "Seul le petit doigt se lève. Le pouce se pose sur les doigts repliés.", en: "Only the little finger is raised. The thumb rests on the folded fingers." },
  },
  J: {
    tip: { fr: "Pouce et auriculaire écartés, la main pivote.", en: "Thumb and little finger out, the hand pivots." },
    detail: { fr: "Partez de la forme du Y, puis faites pivoter le poignet pour relever le petit doigt.", en: "Start from the Y shape, then turn your wrist to bring the little finger up." },
    dynamic: true,
  },
  K: {
    tip: { fr: "Index et majeur levés, le pouce entre les deux.", en: "Index and middle fingers up, thumb between them." },
    detail: { fr: "Le bout du pouce se cale entre l’index et le majeur, qui s’avance légèrement.", en: "The tip of the thumb fits between the index finger and the middle finger, which leans slightly forward." },
  },
  L: {
    tip: { fr: "Index dressé, pouce à angle droit.", en: "Index finger up, thumb at a right angle." },
    detail: { fr: "L’index et le pouce dessinent un L bien net. Les autres doigts sont repliés.", en: "The index finger and thumb draw a clear L. The other fingers are folded." },
  },
  M: {
    tip: { fr: "Main à plat sur le côté, doigts serrés.", en: "Flat hand pointing sideways, fingers together." },
    detail: { fr: "Les doigts pointent sur le côté et le dos de la main fait face à la caméra.", en: "The fingers point to the side and the back of the hand faces the camera." },
  },
  N: {
    tip: { fr: "Index et majeur à plat sur le côté.", en: "Index and middle fingers flat, pointing sideways." },
    detail: { fr: "Même position que le M, avec seulement l’index et le majeur tendus. Les autres doigts se replient.", en: "Same position as M, with only the index and middle fingers straight. The other fingers fold in." },
  },
  O: {
    tip: { fr: "Main de profil, les doigts rejoignent le pouce.", en: "Hand in profile, fingers meeting the thumb." },
    detail: { fr: "Tous les doigts se courbent jusqu’à toucher le pouce, en un rond fermé.", en: "All the fingers curve until they touch the thumb, making a closed ring." },
  },
  P: {
    tip: { fr: "La forme du K, qui bascule vers le bas.", en: "The K shape, tipped downwards." },
    detail: { fr: "Formez un K, puis basculez le poignet pour pointer les doigts vers le sol.", en: "Form a K, then drop your wrist so the fingers point at the floor." },
    dynamic: true,
  },
  Q: {
    tip: { fr: "Index et pouce pointés vers le sol.", en: "Index finger and thumb pointing at the floor." },
    detail: { fr: "La main se renverse. L’index et le pouce descendent côte à côte, les autres doigts restent repliés.", en: "The hand turns upside down. The index finger and thumb point down side by side, the other fingers stay folded." },
  },
  R: {
    tip: { fr: "Index et majeur croisés.", en: "Index and middle fingers crossed." },
    detail: { fr: "Le majeur passe derrière l’index, les deux doigts vers le haut. S’ils restent parallèles, c’est un U.", en: "The middle finger goes behind the index finger, both pointing up. If they stay parallel, you get a U." },
  },
  S: {
    tip: { fr: "Poing fermé, pouce devant les doigts.", en: "Closed fist, thumb in front of the fingers." },
    detail: { fr: "Serrez le poing et posez le pouce en travers des doigts repliés.", en: "Make a fist and lay the thumb across the folded fingers." },
  },
  T: {
    tip: { fr: "Comme le F, avec le pouce du côté de la paume.", en: "Like F, with the thumb on the palm side." },
    detail: { fr: "Le pouce passe devant l’index, côté paume. Les trois autres doigts restent tendus et écartés.", en: "The thumb goes in front of the index finger, on the palm side. The other three fingers stay straight and spread." },
  },
  U: {
    tip: { fr: "Index et majeur tendus côte à côte.", en: "Index and middle fingers straight, side by side." },
    detail: { fr: "Les deux doigts restent parallèles, vers le haut : ni croisés comme le R, ni écartés comme le V.", en: "The two fingers stay parallel, pointing up: not crossed as in R, not spread as in V." },
  },
  V: {
    tip: { fr: "Index et majeur écartés en V.", en: "Index and middle fingers spread in a V." },
    detail: { fr: "Les deux doigts s’ouvrent nettement. Le pouce retient les autres doigts repliés.", en: "The two fingers are clearly apart. The thumb holds down the other fingers." },
  },
  W: {
    tip: { fr: "Trois doigts écartés.", en: "Three fingers spread." },
    detail: { fr: "Index, majeur et annulaire sont tendus et écartés. Le pouce retient l’auriculaire.", en: "The index, middle and ring fingers are straight and spread. The thumb holds down the little finger." },
  },
  X: {
    tip: { fr: "Index et majeur pliés en crochet.", en: "Index and middle fingers bent into hooks." },
    detail: { fr: "Partez du V et pliez les deux doigts. Le X américain, lui, n’utilise que l’index.", en: "Start from V and bend both fingers. The American X only uses the index finger." },
  },
  Y: {
    tip: { fr: "Pouce et auriculaire écartés.", en: "Thumb and little finger spread apart." },
    detail: { fr: "Les trois doigts du milieu sont repliés, le pouce et le petit doigt s’ouvrent en grand.", en: "The three fingers in between are folded, the thumb and little finger open wide." },
  },
  Z: {
    tip: { fr: "L’index trace un Z dans l’air.", en: "The index finger draws a Z in the air." },
    detail: { fr: "Index dressé, dessinez la lettre devant vous en trois traits.", en: "With your index finger up, draw the letter in front of you in three strokes." },
    dynamic: true,
  },
});

export const STATIC_ORDER = Object.keys(LETTERS.fr).filter((letter) => !LETTERS.fr[letter].dynamic);

// Les lettres qu'on confond, et ce qui les separe. Sert a l'ecran de
// comparaison comme au choix des mauvaises reponses des quiz.
export const LOOKALIKES = bilingual([
  { letters: ["F", "T"], text: { fr: "Tout se joue au pouce : à l’extérieur de l’index pour le F, du côté de la paume pour le T.", en: "It all comes down to the thumb: on the outer side of the index finger for F, on the palm side for T." } },
  { letters: ["U", "R", "V"], text: { fr: "Index et majeur parallèles pour le U, croisés pour le R, écartés pour le V.", en: "Index and middle fingers parallel for U, crossed for R, spread for V." } },
  { letters: ["D", "G", "L"], text: { fr: "L’index est toujours dressé. Le pouce fait un rond avec les autres doigts (D), se colle à l’index (G) ou s’en écarte (L).", en: "The index finger is always up. The thumb makes a ring with the other fingers (D), sits against the index finger (G) or moves away from it (L)." } },
  { letters: ["M", "N"], text: { fr: "Même orientation, main à plat sur le côté. Le N ne garde que l’index et le majeur.", en: "Same direction, flat hand pointing sideways. N keeps only the index and middle fingers." } },
  { letters: ["A", "S", "E"], text: { fr: "Pouce écarté pour le A, posé devant les doigts pour le S. Le E garde la main entrouverte, en griffe.", en: "Thumb out to the side for A, in front of the fingers for S. E keeps the hand half open, like a claw." } },
  { letters: ["C", "O"], text: { fr: "Le C reste ouvert. Le O se ferme : les doigts touchent le pouce.", en: "C stays open. O closes: the fingers touch the thumb." } },
  { letters: ["K", "V", "X"], text: { fr: "Le pouce se glisse entre les doigts pour le K. Les doigts sont droits pour le V, en crochet pour le X.", en: "The thumb slips between the fingers for K. The fingers are straight for V, hooked for X." } },
  { letters: ["I", "Y", "J"], text: { fr: "Le I ne lève que l’auriculaire. Le Y ajoute le pouce, et le J fait pivoter cette même main.", en: "I raises only the little finger. Y adds the thumb, and J turns that same hand." } },
]);

const NEIGHBOURS = {
  A: "SEY", B: "WUM", C: "ODE", D: "GLO", E: "SOA", F: "TKW", G: "LDZ", H: "YIV", I: "YHJ", J: "YIH", K: "VUX", L: "GDY", M: "NBU",
  N: "MUQ", O: "CDE", P: "QKN", Q: "PNG", R: "UVK", S: "AEI", T: "FKD", U: "RVN", V: "UKX", W: "VBF", X: "VKE", Y: "IJA", Z: "GDL",
};
export const similarLetters = (letter) => NEIGHBOURS[letter].split("");

// Les nombres de 1 a 5. En LSF on compte a partir du pouce, pas de l.index.
export const NUMBERS = bilingual({
  1: { title: { fr: "Un", en: "One" }, detail: { fr: "Le pouce seul est tendu, les autres doigts restent repliés. L’index levé pour dire « un » est la forme américaine.", en: "Only the thumb is out, the other fingers stay folded. Raising the index finger for “one” is the American form." } },
  2: { title: { fr: "Deux", en: "Two" }, detail: { fr: "Le pouce et l’index sont tendus.", en: "The thumb and index finger are out." } },
  3: { title: { fr: "Trois", en: "Three" }, detail: { fr: "On ajoute le majeur : pouce, index et majeur tendus et écartés.", en: "Add the middle finger: thumb, index and middle fingers straight and spread." } },
  4: { title: { fr: "Quatre", en: "Four" }, detail: { fr: "Le pouce se replie dans la paume et les quatre autres doigts se tendent.", en: "The thumb folds into the palm and the other four fingers straighten." } },
  5: { title: { fr: "Cinq", en: "Five" }, detail: { fr: "La main est ouverte, tous les doigts écartés.", en: "The hand is open, all fingers spread." } },
});

export const PHOTO_TEXTS = bilingual({
  credit: { fr: "Photo : Clairette, Wikimedia Commons, CC\u00a0BY\u2011SA", en: "Photo: Clairette, Wikimedia Commons, CC\u00a0BY\u2011SA" },
  otherHand: { fr: "Cette photo montre l’autre main : le signe est le même, inversé.", en: "This photo shows the other hand: same sign, mirrored." },
});

// La main 3D est celle de l'apprenant, vue dans un miroir. Les photos de C, O et
// Q montrent la main gauche dans ce miroir, les 23 autres la main droite.
const LEFT_HAND_PHOTOS = "COQ";
export function photoCaption(letter, hand, language) {
  const { credit, otherHand } = PHOTO_TEXTS[language];
  const same = LEFT_HAND_PHOTOS.includes(letter) === (hand === "gauche");
  return same ? credit : `${otherHand} ${credit}`;
}

export function letterPhoto(letter) {
  // Relatif a la base du site : « / » en local, « /Signs/ » sur GitHub Pages.
  return `${import.meta.env?.BASE_URL ?? "/"}alphabet/${letter.toLowerCase()}.jpg`;
}
