// Les illustrations du site, composees avec la main 3D de l'application : les
// signes y sont donc justes, et suivent la main si elle change.
//
// http://localhost:4173/illustrations/ les affiche et les exporte. Rien de ce
// dossier n'est publie ; les images retenues sont dans public/illustrations/.
import { EYE, euler, handJoints, placer } from "../src/hand/kinematics.js";
import { LETTER_POSES, NUMBER_POSES, REST } from "../src/hand/poses.js";
// Un moteur par couleur de manche : le suffixe donne une copie du module.
import * as white from "../src/hand/renderer.js";
import * as navy from "../src/hand/renderer.js?manche=nuit";
import * as aqua from "../src/hand/renderer.js?manche=turquoise";

const C = { night: "#17307f", deep: "#101f57", blue: "#3d56a5", turquoise: "#23b5af", aqua: "#84d8d3", yellow: "#ffc93d", mist: "#eef3fb", white: "#ffffff" };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
Object.assign(navy.HAND_COLORS, { uSleeve: rgb("#2a48a6"), uSleeveShade: rgb(C.deep) });
Object.assign(aqua.HAND_COLORS, { uSleeve: rgb("#4fd0c9"), uSleeveShade: rgb("#127f7a") });
const SLEEVES = { white, navy, aqua };
const SHARP = 2;
const VERTICAL = [0, 0.9, 0.1];

// Une main, son centre en (x, y). `size` : pixels par unite (une paume vaut 1).
// Rend la position a l'ecran des 21 points de la main.
function hand(g, { sign, x, y, size = 400, yaw = 0, pitch = 0, roll = 0, left = false, sleeve = "white", short = false, shadow = 1 }) {
  const { width, height } = g.canvas;
  const pose = LETTER_POSES[sign] ?? NUMBER_POSES[sign] ?? REST;
  const view = euler(yaw, pitch, roll);
  const place = placer({ pose, view, pivot: VERTICAL, mirrored: left });
  const flat = handJoints(pose).map((joint) => { const [px, py, pz] = place(joint); const near = EYE / (EYE - pz); return [px * near, py * near]; });
  const middle = (axis) => (Math.min(...flat.map((p) => p[axis])) + Math.max(...flat.map((p) => p[axis]))) / 2;
  const cx = middle(0) - (x - width / 2) / size;
  const cy = middle(1) - (height / 2 - y) / size;
  const source = SLEEVES[sleeve].getRenderer().draw({
    pose, view, pivot: VERTICAL, width: width * SHARP, height: height * SHARP, span: Math.min(width, height) / size,
    center: [left ? -cx : cx, cy], mirrored: left, short, keep: true,
  });
  g.save();
  if (shadow) Object.assign(g, { shadowColor: `rgb(16 31 87 / ${0.32 * shadow})`, shadowBlur: size * 0.09, shadowOffsetX: size * 0.075, shadowOffsetY: size * 0.09 });
  g.imageSmoothingQuality = "high";
  g.drawImage(source, 0, 0, width, height);
  g.restore();
  return flat.map(([px, py]) => [width / 2 + (px - cx) * size, height / 2 - (py - cy) * size]);
}

const box = (g, x, y, w, h, r, color) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = color; g.fill(); };
const disc = (g, x, y, r, color) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); };
function stroke(g, points, width, color) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  Object.assign(g, { lineWidth: width, strokeStyle: color, lineCap: "round", lineJoin: "round" });
  g.stroke();
}
function letter(g, text, x, y, size, color, align = "center") {
  Object.assign(g, { font: `800 ${size}px "Bricolage Grotesque Variable"`, textAlign: align, textBaseline: "alphabetic", fillStyle: color });
  g.fillText(text, x, y);
}
// Dessine a l'interieur d'une forme arrondie, qui coupe la manche.
function inside(g, [x, y, w, h, r], color, draw) {
  g.save();
  box(g, x, y, w, h, r, color);
  g.clip();
  draw();
  g.restore();
}
function tilted(g, x, y, degrees, draw) {
  g.save();
  g.translate(x, y);
  g.rotate((degrees * Math.PI) / 180);
  g.translate(-x, -y);
  draw();
  g.restore();
}
const lifted = (g, draw) => {
  g.save();
  Object.assign(g, { shadowColor: "rgb(16 31 87 / .28)", shadowBlur: 50, shadowOffsetX: 16, shadowOffsetY: 26 });
  draw();
  g.restore();
};

const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];

export const SCENES = {
  lsf: {
    title: "L, S, F",
    back: C.mist,
    draw(g) {
      [["L", 90, 200, C.turquoise, "white"], ["S", 570, 80, C.night, "aqua"], ["F", 1050, 260, C.turquoise, "navy"]].forEach(([sign, x, top, color, sleeve]) => {
        inside(g, [x, top, 460, 1500, 230], color, () => {
          letter(g, sign, x + 230, top + 300, 250, C.white);
          hand(g, { sign, x: x + 230, y: top + 610, size: 228, sleeve });
        });
      });
    },
  },
  camera: {
    title: "La caméra lit la main",
    back: C.turquoise,
    draw(g) {
      g.translate(0, 50);
      lifted(g, () => box(g, 240, 110, 1120, 800, 70, C.deep));
      inside(g, [282, 152, 1036, 716, 36], "#2a48a6", () => {
        const points = hand(g, { sign: "V", x: 800, y: 480, size: 262 });
        for (const bone of BONES) stroke(g, bone.map((i) => points[i]), 7, C.white);
        points.forEach(([x, y]) => { disc(g, x, y, 14, C.white); disc(g, x, y, 8, C.night); });
      });
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, y] = [800 + sx * 270, 480 + sy * 270];
        stroke(g, [[x - sx * 80, y], [x, y], [x, y - sy * 80]], 20, C.yellow);
      }
      box(g, 110, 900, 1380, 84, [14, 14, 60, 60], C.white);
      box(g, 660, 900, 280, 30, [0, 0, 20, 20], "#cfdaee");
      lifted(g, () => disc(g, 1310, 190, 118, C.yellow));
      stroke(g, [[1258, 194], [1296, 232], [1366, 150]], 30, C.night);
    },
  },
  "vie-privee": {
    title: "Votre image reste chez vous",
    back: C.night,
    draw(g) {
      g.beginPath();
      g.moveTo(545, 640);
      g.lineTo(545, 385);
      g.arc(800, 385, 255, Math.PI, 0);
      g.lineTo(1055, 640);
      Object.assign(g, { lineWidth: 112, strokeStyle: C.white, lineCap: "butt" });
      g.stroke();
      lifted(g, () => box(g, 360, 500, 880, 620, 130, C.turquoise));
      inside(g, [360, 500, 880, 620, 130], C.turquoise, () => hand(g, { sign: "5", x: 800, y: 785, size: 222 }));
    },
  },
  revisions: {
    title: "Réviser de mémoire",
    back: C.turquoise,
    draw(g) {
      const card = (sign, x, y, angle, color, side, known) => tilted(g, x, y, angle, () => {
        const [left, top] = [x - 270, y - 390];
        lifted(g, () => box(g, left, top, 540, 780, 76, color));
        inside(g, [left, top, 540, 780, 76], color, () => {
          hand(g, { sign, x: x + side * 60, y: y + 50, size: 235, sleeve: color === C.white ? "navy" : "white" });
          letter(g, sign, x + (side || -1) * 215, top + 170, 160, color === C.white ? C.night : C.white, side > 0 ? "right" : "left");
          for (let i = 0; known && i < 5; i += 1) box(g, left + 280 + i * 44, top + 62, 26, 58, 13, i < known ? C.yellow : C.blue);
        });
      });
      card("A", 385, 650, -14, C.white, -1);
      card("U", 1215, 650, 14, C.white, 1);
      card("V", 800, 590, 0, C.night, 0, 3);
    },
  },
  applaudir: {
    title: "Applaudir en LSF",
    back: C.night,
    draw(g) {
      const colors = [C.yellow, C.turquoise, C.white, C.aqua];
      for (let i = 0; i < 34; i += 1) {
        const angle = Math.PI * (1.02 + (0.96 * i) / 33);
        const from = 660 + ((i * 97) % 5) * 46;
        const long = 40 + ((i * 53) % 4) * 26;
        const at = (r) => [800 + Math.cos(angle) * r * 1.12, 930 + Math.sin(angle) * r];
        stroke(g, [at(from), at(from + long)], 26, colors[(i * 7) % 4]);
      }
      hand(g, { x: 455, y: 660, size: 300, roll: -6, yaw: 16, left: true });
      hand(g, { x: 1145, y: 660, size: 300, roll: -6, yaw: 16 });
    },
  },
  compter: {
    title: "Compter de un à cinq",
    size: [2400, 1200],
    back: C.night,
    draw(g) {
      for (let i = 0; i < 5; i += 1) {
        const [x, top] = [70 + i * 458, 430 - i * 90];
        inside(g, [x, top, 428, 1600, 214], i % 2 ? C.turquoise : "#2a48a6", () => {
          letter(g, String(i + 1), x + 214, top + 250, 210, C.white);
          hand(g, { sign: String(i + 1), x: x + 214, y: top + 510, size: 218 });
        });
      }
    },
  },
  miroir: {
    title: "Comme dans un miroir",
    back: C.turquoise,
    draw(g) {
      lifted(g, () => box(g, 700, 70, 800, 1060, 400, C.white));
      inside(g, [736, 106, 728, 988, 364], C.night, () => {
        stroke(g, [[700, 560], [1180, 80]], 90, "#2a48a6");
        stroke(g, [[800, 700], [1420, 80]], 34, "#2a48a6");
        hand(g, { sign: "Y", x: 1100, y: 540, size: 290 });
      });
      hand(g, { sign: "Y", x: 400, y: 680, size: 350, left: true, yaw: 180 });
    },
  },
  mouvement: {
    title: "Le Z se trace dans l'air",
    back: C.night,
    draw(g) {
      const path = [[430, 170], [1090, 170], [430, 560], [1090, 560]];
      ["#24479a", "#218b9f", C.turquoise].forEach((color, i) => stroke(g, [path[i], path[i + 1]], 120, color));
      const [tipX, tipY] = hand(document.createElement("canvas").getContext("2d"), { sign: "Z", x: 0, y: 0, size: 350 })[8];
      hand(g, { sign: "Z", x: 1090 - tipX, y: 560 - tipY, size: 350 });
    },
  },
  conversation: {
    title: "Deux mains qui se parlent",
    back: C.mist,
    draw(g) {
      const bubble = (x, y, w, h, color, tail, draw) => {
        lifted(g, () => {
          g.beginPath();
          g.roundRect(x, y, w, h, 170);
          g.fillStyle = color;
          g.fill();
        });
        g.beginPath();
        tail.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
        g.closePath();
        Object.assign(g, { fillStyle: color, strokeStyle: color, lineWidth: 40, lineJoin: "round" });
        g.fill();
        g.stroke();
        inside(g, [x, y, w, h, 170], color, draw);
      };
      bubble(90, 80, 760, 760, C.night, [[210, 760], [380, 800], [170, 960]], () => hand(g, { sign: "O", x: 450, y: 410, size: 290 }));
      bubble(750, 330, 760, 760, C.turquoise, [[1390, 1000], [1220, 1060], [1430, 1160]], () => hand(g, { sign: "K", x: 1130, y: 670, size: 290, sleeve: "navy" }));
    },
  },
  bravo: {
    title: "B, R, A, V, O",
    size: [2400, 1200],
    back: C.turquoise,
    draw(g) {
      [["B", 270, 590, -4, "white"], ["R", 690, 500, 3, "navy"], ["A", 1170, 640, -2, "white"], ["V", 1690, 500, -3, "navy"], ["O", 2120, 600, 3, "white"]]
        .forEach(([sign, x, y, roll, sleeve]) => hand(g, { sign, x, y, roll, size: 345, sleeve }));
    },
  },
};

export function paint(name) {
  const { size = [1600, 1200], back, draw } = SCENES[name];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = size;
  const g = canvas.getContext("2d");
  box(g, 0, 0, ...size, 0, back);
  draw(g);
  return canvas;
}
