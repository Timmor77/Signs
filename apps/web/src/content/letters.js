// Les 26 lettres de l'alphabet manuel de la LSF.
//
// Attention aux tableaux trouves en ligne : beaucoup montrent l'alphabet
// americain (ASL). G, H, J, M, N, T et X y sont differents. Les descriptions
// ci-dessous suivent les photos de Clairette et l'article « French manual
// alphabet » de Wikipedia (Padden et Gunsauls, 2003), et decrivent la main
// telle que le modele de reconnaissance l'attend.

export const LETTERS = {
  A: { tip: "Poing fermé, pouce écarté sur le côté.", detail: "Les quatre doigts sont repliés dans la paume et le pouce s’écarte vers l’extérieur. C’est lui qui distingue le A du S." },
  B: { tip: "Doigts tendus et serrés, pouce replié sur la paume.", detail: "Les quatre doigts pointent vers le haut, collés les uns aux autres. Le pouce se couche devant la paume." },
  C: { tip: "Main de profil, arrondie comme pour tenir un verre.", detail: "Tournez la main de profil : les doigts courbés et le pouce dessinent un C bien ouvert, sans se toucher." },
  D: { tip: "Index dressé, les autres doigts font un rond avec le pouce.", detail: "Montrez la main de profil pour que le rond soit visible. De face, la caméra le confond avec un H." },
  E: { tip: "Doigts repliés en griffe, pouce replié à côté.", detail: "Le bout des doigts descend vers la paume, ongles visibles, sans fermer le poing." },
  F: { tip: "L’index touche le pouce, les trois autres doigts s’écartent.", detail: "Le pouce se place du côté extérieur de l’index. Majeur, annulaire et auriculaire restent tendus et écartés." },
  G: { tip: "Index dressé, pouce collé à sa base.", detail: "Les trois autres doigts sont repliés. Gardez le pouce contre l’index : s’il s’écarte, c’est un L." },
  H: { tip: "Index et auriculaire dressés.", detail: "Le pouce retient le majeur et l’annulaire repliés. C’est une forme propre à la LSF, très différente du H américain." },
  I: { tip: "Auriculaire dressé, poing fermé.", detail: "Seul le petit doigt se lève. Le pouce se pose sur les doigts repliés." },
  J: { tip: "Pouce et auriculaire écartés, la main pivote.", detail: "Partez de la forme du Y, puis faites pivoter le poignet pour relever le petit doigt.", dynamic: true },
  K: { tip: "Index et majeur levés, le pouce entre les deux.", detail: "Le bout du pouce se cale entre l’index et le majeur, qui s’avance légèrement." },
  L: { tip: "Index dressé, pouce à angle droit.", detail: "L’index et le pouce dessinent un L bien net. Les autres doigts sont repliés." },
  M: { tip: "Main à plat sur le côté, doigts serrés.", detail: "Les doigts pointent sur le côté et le dos de la main fait face à la caméra." },
  N: { tip: "Index et majeur à plat sur le côté.", detail: "Même position que le M, avec seulement l’index et le majeur tendus. Les autres doigts se replient." },
  O: { tip: "Main de profil, les doigts rejoignent le pouce.", detail: "Tous les doigts se courbent jusqu’à toucher le pouce, en un rond fermé." },
  P: { tip: "La forme du K, qui bascule vers le bas.", detail: "Formez un K, puis basculez le poignet pour pointer les doigts vers le sol.", dynamic: true },
  Q: { tip: "Index et pouce pointés vers le sol.", detail: "La main se renverse. L’index et le pouce descendent côte à côte, les autres doigts restent repliés." },
  R: { tip: "Index et majeur croisés.", detail: "Le majeur passe derrière l’index, les deux doigts vers le haut. S’ils restent parallèles, c’est un U." },
  S: { tip: "Poing fermé, pouce devant les doigts.", detail: "Serrez le poing et posez le pouce en travers des doigts repliés." },
  T: { tip: "Comme le F, avec le pouce du côté de la paume.", detail: "Le pouce passe devant l’index, côté paume. Les trois autres doigts restent tendus et écartés." },
  U: { tip: "Index et majeur tendus côte à côte.", detail: "Les deux doigts restent parallèles, vers le haut : ni croisés comme le R, ni écartés comme le V." },
  V: { tip: "Index et majeur écartés en V.", detail: "Les deux doigts s’ouvrent nettement. Le pouce retient les autres doigts repliés." },
  W: { tip: "Trois doigts écartés.", detail: "Index, majeur et annulaire sont tendus et écartés. Le pouce retient l’auriculaire." },
  X: { tip: "Index et majeur pliés en crochet.", detail: "Partez du V et pliez les deux doigts. Le X américain, lui, n’utilise que l’index." },
  Y: { tip: "Pouce et auriculaire écartés.", detail: "Les trois doigts du milieu sont repliés, le pouce et le petit doigt s’ouvrent en grand." },
  Z: { tip: "L’index trace un Z dans l’air.", detail: "Index dressé, dessinez la lettre devant vous en trois traits.", dynamic: true },
};

export const STATIC_ORDER = Object.keys(LETTERS).filter((letter) => !LETTERS[letter].dynamic);

// Les lettres qu'on confond, et ce qui les separe. Sert a l'ecran de
// comparaison comme au choix des mauvaises reponses des quiz.
export const LOOKALIKES = [
  { letters: ["F", "T"], text: "Tout se joue au pouce : à l’extérieur de l’index pour le F, du côté de la paume pour le T." },
  { letters: ["U", "R", "V"], text: "Index et majeur parallèles pour le U, croisés pour le R, écartés pour le V." },
  { letters: ["D", "G", "L"], text: "L’index est toujours dressé. Le pouce fait un rond avec les autres doigts (D), se colle à l’index (G) ou s’en écarte (L)." },
  { letters: ["M", "N"], text: "Même orientation, main à plat sur le côté. Le N ne garde que l’index et le majeur." },
  { letters: ["A", "S", "E"], text: "Pouce écarté pour le A, posé devant les doigts pour le S. Le E garde la main entrouverte, en griffe." },
  { letters: ["C", "O"], text: "Le C reste ouvert. Le O se ferme : les doigts touchent le pouce." },
  { letters: ["K", "V", "X"], text: "Le pouce se glisse entre les doigts pour le K. Les doigts sont droits pour le V, en crochet pour le X." },
  { letters: ["I", "Y", "J"], text: "Le I ne lève que l’auriculaire. Le Y ajoute le pouce, et le J fait pivoter cette même main." },
];

const NEIGHBOURS = {
  A: "SEY", B: "WUM", C: "ODE", D: "GLO", E: "SOA", F: "TKW", G: "LDZ", H: "YIV", I: "YHJ", J: "YIH", K: "VUX", L: "GDY", M: "NBU",
  N: "MUQ", O: "CDE", P: "QKN", Q: "PNG", R: "UVK", S: "AEI", T: "FKD", U: "RVN", V: "UKX", W: "VBF", X: "VKE", Y: "IJA", Z: "GDL",
};
export const similarLetters = (letter) => NEIGHBOURS[letter].split("");

// Les nombres de 1 a 5. En LSF on compte a partir du pouce, pas de l.index.
export const NUMBERS = {
  1: { title: "Un", detail: "Le pouce seul est tendu, les autres doigts restent repliés. L’index levé pour dire « un » est la forme américaine." },
  2: { title: "Deux", detail: "Le pouce et l’index sont tendus." },
  3: { title: "Trois", detail: "On ajoute le majeur : pouce, index et majeur tendus et écartés." },
  4: { title: "Quatre", detail: "Le pouce se replie dans la paume et les quatre autres doigts se tendent." },
  5: { title: "Cinq", detail: "La main est ouverte, tous les doigts écartés." },
};

export const PHOTO_CREDIT = "Photo : Clairette, Wikimedia Commons, CC\u00a0BY\u2011SA";

// La main 3D est celle de l'apprenant, vue dans un miroir. Les photos de C, O et
// Q montrent la main gauche dans ce miroir, les 23 autres la main droite.
const LEFT_HAND_PHOTOS = "COQ";
export function photoCaption(letter, hand) {
  const same = LEFT_HAND_PHOTOS.includes(letter) === (hand === "gauche");
  return same ? PHOTO_CREDIT : `Cette photo montre l’autre main : le signe est le même, inversé. ${PHOTO_CREDIT}`;
}

export function letterPhoto(letter) {
  // Relatif a la base du site : « / » en local, « /Signs/ » sur GitHub Pages.
  return `${import.meta.env?.BASE_URL ?? "/"}alphabet/${letter.toLowerCase()}.jpg`;
}
