// La peau de la main : une pose vers un maillage.
//
// Module pur (ni DOM ni WebGL), calcule sur le processeur. Deux techniques :
//
// - chaque doigt est un tube profile, balaye le long de ses os. Les profils
//   (largeur, dos, pulpe) donnent les articulations, les phalanges et le bout ;
//   aux plis, les anneaux s'ouvrent en eventail : arrondi dehors, pli dedans ;
// - la paume est un volume implicite (metacarpiens, eminences, coussinets,
//   palmures) que des rayons partis de son plan median vont toucher. Le bas de
//   chaque doigt est tire vers ce volume, d'ou un raccord sans couture.
//
// Les doigts restent des surfaces separees : la ou deux doigts se touchent, le
// tampon de profondeur trace le contact au pixel pres.

import { THUMB_NAIL, add, cross, dot, handJoints, scale, sub, unit } from "./kinematics.js";

export const PART = { sleeve: 0, palm: 1, finger: 2, thumb: 3 };
// position (3), normale (3), detail (4) : voir `renderer.js` pour leur lecture.
export const STRIDE = 10;

// --- Profils ---------------------------------------------------------------
// Cles [position le long du doigt, valeur] ; 1 : base, 2 : milieu, 3 : bout,
// 4 : extremite. Les valeurs multiplient le rayon du doigt.

const FINGER = {
  radii: [0.112, 0.115, 0.109, 0.096],
  start: 0.25,
  width: [[0.25, 0.3], [0.6, 0.62], [0.85, 0.84], [1, 0.94], [1.3, 1.02], [1.62, 0.97], [1.85, 0.985], [2.03, 1.01], [2.25, 0.95], [2.55, 0.915], [2.85, 0.92], [3.02, 0.92], [3.25, 0.875], [3.5, 0.86], [4, 0.8]],
  back: [[0.25, 0.45], [0.6, 0.76], [0.85, 0.94], [1, 0.99], [1.3, 0.94], [1.6, 0.86], [1.85, 0.9], [2, 0.97], [2.2, 0.88], [2.5, 0.8], [2.85, 0.81], [3, 0.83], [3.25, 0.74], [3.6, 0.68], [4, 0.6]],
  front: [[0.25, 0.2], [0.75, 0.55], [1, 0.86], [1.35, 1], [1.6, 1.02], [1.85, 0.93], [2, 0.87], [2.2, 0.93], [2.5, 0.95], [2.82, 0.86], [3, 0.8], [3.22, 0.88], [3.5, 0.89], [4, 0.76]],
  cap: 3.42,
};
const THUMB = {
  radii: [0.133],
  start: 0.3,
  width: [[0.3, 0.55], [0.6, 0.92], [0.85, 1.01], [1, 1.02], [1.3, 0.93], [1.6, 0.89], [1.88, 0.95], [2.03, 0.97], [2.3, 0.97], [2.5, 0.95], [3, 0.85]],
  back: [[0.3, 0.5], [0.6, 0.95], [0.85, 1.03], [1, 1.01], [1.35, 0.84], [1.7, 0.8], [2, 0.86], [2.25, 0.73], [2.6, 0.66], [3, 0.6]],
  front: [[0.3, 0.6], [0.6, 0.94], [0.85, 1.01], [1, 1], [1.35, 0.95], [1.65, 0.92], [2, 0.83], [2.25, 0.93], [2.5, 0.95], [3, 0.8]],
  cap: 2.42,
};
// La derniere phalange depasse un peu le point « bout » de MediaPipe.
const TIP = 0.035;

// Interpolation cubique monotone (Fritsch-Carlson) : pas de bosse parasite.
function curve(keys) {
  const slopes = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]));
  const tangents = keys.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === keys.length - 1) return slopes[i - 1];
    const a = slopes[i - 1];
    const b = slopes[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    let i = 0;
    while (i < keys.length - 2 && x > keys[i + 1][0]) i += 1;
    const width = keys[i + 1][0] - keys[i][0];
    const t = Math.min(1, Math.max(0, (x - keys[i][0]) / width));
    const u = 1 - t;
    return u * u * (1 + 2 * t) * keys[i][1] + t * u * u * width * tangents[i] + t * t * (3 - 2 * t) * keys[i + 1][1] - t * t * u * width * tangents[i + 1];
  };
}

// Positions des anneaux : serrees aux articulations et au bout, larges ailleurs.
function stations({ start, cap }, bones) {
  const list = [];
  const last = bones - 1;
  for (let i = 0; i < 7; i += 1) list.push(start + ((1 - start) * i) / 7);
  for (let bone = 1; bone < last; bone += 1) {
    for (let i = 0; i < 12; i += 1) {
      const t = i / 12;
      list.push(bone + t - 0.09 * Math.sin(2 * Math.PI * t));
    }
  }
  for (let i = 0; i < 6; i += 1) list.push(last + ((cap - last) * i) / 6);
  for (let i = 0; i <= 11; i += 1) list.push(cap + (bones - cap) * Math.sin((i / 11) * (Math.PI / 2)));
  return list;
}

const AROUND = 24;
const RING = Array.from({ length: AROUND + 1 }, (_, i) => {
  const angle = (i / AROUND) * 2 * Math.PI;
  return [Math.cos(angle), Math.sin(angle)];
});

function prepare(shape, bones, index) {
  const rho = shape.radii[index];
  const [width, back, front] = [curve(shape.width), curve(shape.back), curve(shape.front)];
  return stations(shape, bones).map((g) => {
    const t = Math.max(0, (g - shape.cap) / (bones - shape.cap));
    const closing = (1 - t ** 2.5) ** (1 / 2.1);
    return { g, bone: Math.min(bones - 1, Math.floor(g)), width: rho * width(g) * closing, back: rho * back(g) * closing, front: rho * front(g) * (1 - t ** 2.2) ** (1 / 2) };
  });
}

const CHAINS = [prepare(THUMB, 3, 0), ...[0, 1, 2, 3].map((finger) => prepare(FINGER, 4, finger))];

// --- Volume implicite de la paume --------------------------------------------

// Une primitive : segment de rayon variable, fondu avec les precedentes.
function capsule(a, b, ra, rb, blend) {
  const ba = sub(b, a);
  const margin = Math.max(ra, rb) + blend + 0.12;
  return {
    ax: a[0], ay: a[1], az: a[2], bx: ba[0], by: ba[1], bz: ba[2], inverse: 1 / (dot(ba, ba) || 1), ra, dr: rb - ra, blend,
    low: Math.min(a[1], b[1]) - margin, high: Math.max(a[1], b[1]) + margin,
  };
}

// Base de chaque metacarpien, au poignet.
const HEEL = [[-0.13, 0.1, 0.01], [-0.045, 0.08, 0], [0.05, 0.08, 0], [0.14, 0.1, 0.01]];

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Ce qui bouge avec le pouce se fond a part, d'un seul raccord avec le reste.
function palmVolume(joints, arm) {
  const knuckles = [5, 9, 13, 17].map((i) => joints[i]);
  const bones = [5, 9, 13, 17].map((i) => unit(sub(joints[i + 1], joints[i])));
  const slab = [[0.135, 0.104], [0.13, 0.106], [0.13, 0.102], [0.13, 0.092]];
  const palm = knuckles.map((knuckle, i) => capsule(HEEL[i], add(knuckle, [0, -0.02, -0.004]), ...slab[i], 0.13));
  // Poignet et avant-bras, plus larges qu'epais.
  const wrist = [];
  const side = unit(cross(arm, [0, 0, 1]));
  for (const x of [-0.125, 0.125, 0]) {
    const across = scale(side, x);
    const thick = x ? 0 : 0.01;
    wrist.push(capsule(add([0, 0.14, 0], across), add(scale(arm, 0.3), across), 0.152 + thick, 0.146 + thick, 0.14));
    wrist.push(capsule(add(scale(arm, 0.3), across), add(scale(arm, 0.95), scale(across, 1.2)), 0.146 + thick, 0.175 + thick, 0.12));
  }
  // Eminence hypothenar, cote auriculaire.
  palm.push(capsule([0.15, 0.2, 0.07], [0.255, 0.62, 0.05], 0.135, 0.105, 0.16));
  const rest = [...wrist, ...palm];
  // Coussinets sous les doigts, puis palmures : ils suivent le bas des doigts.
  const pads = knuckles.map((knuckle, i) => add(add(knuckle, [0, 0, 0.045]), scale(bones[i], 0.05)));
  const webs = knuckles.map((knuckle, i) => add(add(knuckle, [0, 0, 0.022]), scale(bones[i], [0.19, 0.2, 0.19, 0.16][i])));
  for (let i = 0; i < 3; i += 1) {
    rest.push(capsule(add(pads[i], [0, -0.17, -0.02]), add(pads[i + 1], [0, -0.17, -0.02]), 0.082, 0.082, 0.14));
    rest.push(capsule(pads[i], pads[i + 1], 0.07, 0.07, 0.13));
    rest.push(capsule(webs[i], webs[i + 1], 0.046, 0.046, 0.1));
  }
  // Pouce : eminence thenar, et peau tendue jusqu'a l'index.
  const [, base, knuckle, middle] = joints;
  const thumbBone = unit(sub(knuckle, base));
  const thenar = [
    capsule(add(base, [0.03, -0.03, 0.03]), mix(base, knuckle, 0.55), 0.15, 0.156, 0.01),
    capsule(mix(base, knuckle, 0.5), add(knuckle, scale(thumbBone, -0.09)), 0.158, 0.118, 0.05),
    capsule([-0.05, 0.2, 0.07], mix(base, knuckle, 0.5), 0.12, 0.13, 0.12),
  ];
  const hinge = mix([-0.27, 0.66, 0.02], knuckles[0], 0.15);
  const corner = mix(knuckle, middle, 0.18);
  thenar.push(capsule(mix(base, corner, 0.75), mix(hinge, corner, 0.2), 0.075, 0.07, 0.12));
  thenar.push(capsule(corner, hinge, 0.055, 0.075, 0.1));
  return { rest, thenar, palm, wrist };
}

const THENAR_BLEND = 0.14;
const ROOT_BLEND = 0.07;
// Le dehors d'une articulation tourne plus court que le dedans.
const OUTER = 0.42;
// Resultat de la derniere evaluation : distance et gradient.
const field = { d: 0, x: 0, y: 0, z: 0 };

function group(list, x, y, z, out) {
  let d = 1e3;
  let gx = 0;
  let gy = 0;
  let gz = 0;
  for (let i = 0; i < list.length; i += 1) {
    const part = list[i];
    const { blend } = part;
    const px = x - part.ax;
    const py = y - part.ay;
    const pz = z - part.az;
    let h = (px * part.bx + py * part.by + pz * part.bz) * part.inverse;
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    const qx = px - part.bx * h;
    const qy = py - part.by * h;
    const qz = pz - part.bz * h;
    const length = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-9;
    const e = length - part.ra - part.dr * h;
    const w = blend - Math.abs(d - e);
    if (w <= 0) {
      if (e < d) { d = e; gx = qx / length; gy = qy / length; gz = qz / length; }
      continue;
    }
    const share = (w / blend) * 0.5;
    const mine = e < d ? 1 - share : share;
    gx = gx * (1 - mine) + (qx / length) * mine;
    gy = gy * (1 - mine) + (qy / length) * mine;
    gz = gz * (1 - mine) + (qz / length) * mine;
    d = Math.min(d, e) - (w * w) / blend / 4;
  }
  out.d = d; out.x = gx; out.y = gy; out.z = gz;
}

// Les seuls volumes assez proches de l'un des points donnes pour compter.
function around(volume, points, distance) {
  const near = (item) => points.some(([x, y, z]) => {
    group([item], x, y, z, field);
    return field.d < distance + item.blend;
  });
  return { rest: volume.rest.filter(near), thenar: volume.thenar.filter(near) };
}

const other = { d: 0, x: 0, y: 0, z: 0 };
function evaluate(volume, x, y, z) {
  group(volume.rest, x, y, z, field);
  group(volume.thenar, x, y, z, other);
  const gap = other.d - field.d;
  const w = THENAR_BLEND - Math.abs(gap);
  const share = w > 0 ? (w / THENAR_BLEND) * 0.5 : 0;
  const mine = gap < 0 ? 1 - share : share;
  field.x += (other.x - field.x) * mine;
  field.y += (other.y - field.y) * mine;
  field.z += (other.z - field.z) * mine;
  field.d = Math.min(field.d, other.d) - (w > 0 ? (w * w) / THENAR_BLEND / 4 : 0);
  return field.d;
}

// --- Assemblage --------------------------------------------------------------

const PALM_ROWS = 37;
const PALM_AROUND = 48;
const SLEEVE_AROUND = 36;
// Manche : [distance le long du bras, facteur du rayon]. Revers, puis tissu.
const SLEEVE_LONG = [[0.47, 0.8], [0.4, 0.84], [0.365, 0.9], [0.355, 0.95], [0.365, 0.99], [0.4, 1.02], [0.6, 1.04], [0.72, 1.05], [0.745, 1.04], [0.755, 1.01], [0.758, 0.975], [0.79, 0.965], [1.2, 1], [2.6, 1.12]];
const SLEEVE_SHORT = [...SLEEVE_LONG.slice(0, 7), [0.74, 1.05], [0.79, 1.03], [0.825, 0.97], [0.84, 0.88], [0.845, 0.6], [0.845, 0.01]];

function gridTriangles(first, rows, columns, out) {
  for (let i = 0; i < rows - 1; i += 1) {
    for (let j = 0; j < columns - 1; j += 1) {
      const a = first + i * columns + j;
      out.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
    }
  }
}

const layout = (() => {
  const blocks = [];
  const triangles = [];
  let count = 0;
  const block = (rows, columns) => {
    blocks.push({ first: count, rows, columns });
    gridTriangles(count, rows, columns, triangles);
    count += rows * columns;
  };
  for (const chain of CHAINS) block(chain.length, AROUND + 1);
  block(PALM_ROWS, PALM_AROUND + 1);
  block(Math.max(SLEEVE_LONG.length, SLEEVE_SHORT.length), SLEEVE_AROUND + 1);
  return { blocks, count, triangles: new Uint16Array(triangles) };
})();

export const TRIANGLES = layout.triangles;
export const VERTICES = layout.count;

// Normales d'une grille de points, par differences ; `flip` retourne le sens.
function gridNormals(data, { first, rows, columns }, flip) {
  const at = (i, j) => (first + i * columns + j) * STRIDE;
  const wrap = columns - 1;
  for (let i = 0; i < rows; i += 1) {
    const up = at(Math.min(rows - 1, i + 1), 0);
    const down = at(Math.max(0, i - 1), 0);
    for (let j = 0; j < columns; j += 1) {
      const u = up + j * STRIDE;
      const v = down + j * STRIDE;
      const l = at(i, (j + 1) % wrap);
      const r = at(i, (j - 1 + wrap) % wrap);
      const ax = data[u] - data[v];
      const ay = data[u + 1] - data[v + 1];
      const az = data[u + 2] - data[v + 2];
      const bx = data[l] - data[r];
      const by = data[l + 1] - data[r + 1];
      const bz = data[l + 2] - data[r + 2];
      let nx = (ay * bz - az * by) * flip;
      let ny = (az * bx - ax * bz) * flip;
      let nz = (ax * by - ay * bx) * flip;
      const length = Math.sqrt(nx * nx + ny * ny + nz * nz);
      const o = at(i, j);
      if (length > 1e-9) {
        nx /= length; ny /= length; nz /= length;
        data[o + 3] = nx; data[o + 4] = ny; data[o + 5] = nz;
      }
    }
  }
}

// Un doigt. `lateral(direction)` donne l'axe de ses charnieres.
function fingerSurface(data, block, chain, points, lateral, part, volume) {
  const bones = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const line = sub(points[i + 1], points[i]);
    const length = Math.hypot(...line);
    bones.push({ start: points[i], length, direction: scale(line, 1 / length) });
  }
  // Longueur de l'eventail autour de chaque articulation : assez pour que les
  // anneaux ne se croisent pas a l'interieur du pli.
  const reach = bones.map((bone, i) => {
    if (i === 0) return 0;
    const cosine = dot(bone.direction, bones[i - 1].direction);
    const half = Math.sqrt(Math.max(0, (1 - cosine) / (1 + cosine + 1e-6)));
    return 0.07 + 0.105 * Math.min(1.6, half);
  });
  for (let i = 1; i < bones.length - 1; i += 1) {
    const room = bones[i].length * 0.98;
    const total = reach[i] + reach[i + 1];
    if (total > room) { reach[i] *= room / total; reach[i + 1] *= room / total; }
  }
  // A une articulation, `at` va de -1 (loin avant) a 1 (loin apres).
  const fan = (first, second, at) => (Math.abs(at) >= 1 ? null : unit(mix(first, second, 0.5 + 0.5 * at)));
  chain.forEach((ring, row) => {
    const bone = bones[ring.bone];
    const { direction } = bone;
    const along = (ring.g - ring.bone) * bone.length;
    const left = bone.length - along;
    let inside = null;
    let outside = null;
    if (ring.bone > 0 && along < reach[ring.bone]) {
      const before = bones[ring.bone - 1].direction;
      inside = fan(before, direction, along / reach[ring.bone]);
      outside = fan(before, direction, along / (reach[ring.bone] * OUTER)) ?? direction;
    } else if (ring.bone < bones.length - 1 && left < reach[ring.bone + 1]) {
      const after = bones[ring.bone + 1].direction;
      inside = fan(direction, after, -left / reach[ring.bone + 1]);
      outside = fan(direction, after, -left / (reach[ring.bone + 1] * OUTER)) ?? direction;
    }
    const across = lateral(inside ?? direction);
    const dorsal = cross(inside ?? direction, across);
    const outerAcross = inside ? lateral(outside) : across;
    const outerDorsal = inside ? cross(outside, outerAcross) : dorsal;
    const center = add(bone.start, scale(direction, along));
    for (let j = 0; j <= AROUND; j += 1) {
      const [c, s] = RING[j];
      // Le dos du doigt est un peu plus etroit que la pulpe, surtout plie.
      const x = ring.width * c * (1 - (inside ? 0.12 : 0.07) * Math.max(0, s));
      const z = (s > 0 ? ring.back : ring.front) * s;
      let ox = across[0] * x + dorsal[0] * z;
      let oy = across[1] * x + dorsal[1] * z;
      let oz = across[2] * x + dorsal[2] * z;
      if (inside) {
        let lean = ox * direction[0] + oy * direction[1] + oz * direction[2];
        const inward = along < left ? lean : -lean;
        const size = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1e-9;
        // Dehors, l'articulation est ronde ; dedans, l'eventail s'ouvre en pli.
        const round = 1 - smooth(0.5 + (inward / size) * 1.4);
        if (round > 0) {
          ox += (outerAcross[0] * x + outerDorsal[0] * z - ox) * round;
          oy += (outerAcross[1] * x + outerDorsal[1] * z - oy) * round;
          oz += (outerAcross[2] * x + outerDorsal[2] * z - oz) * round;
          const k = size / (Math.sqrt(ox * ox + oy * oy + oz * oz) || 1);
          ox *= k; oy *= k; oz *= k;
          lean = ox * direction[0] + oy * direction[1] + oz * direction[2];
        }
        if (inward > 0) {
          // Le pli s'allonge jusqu'a la rencontre des deux phalanges.
          const stretch = Math.min(1.9, Math.sqrt((size * size) / Math.max(1e-9, size * size - lean * lean)));
          ox *= stretch; oy *= stretch; oz *= stretch;
        }
      }
      const o = (block.first + row * (AROUND + 1) + j) * STRIDE;
      data[o] = center[0] + ox;
      data[o + 1] = center[1] + oy;
      data[o + 2] = center[2] + oz;
      data[o + 6] = part;
      data[o + 7] = part === PART.thumb ? ring.g + 1 : ring.g;
      data[o + 8] = c;
      data[o + 9] = s;
    }
  });
  gridNormals(data, block, -1);
  // Raccord avec la paume, sur le bas du doigt seulement : chaque sommet glisse
  // vers le fondu des deux surfaces.
  const limit = part === PART.thumb ? 1.75 : 1.8;
  const root = [0.4, 0.7, 1, 1.35, 1.8].map((g) => {
    const i = Math.min(bones.length - 1, Math.floor(g));
    return add(bones[i].start, scale(bones[i].direction, (g - i) * bones[i].length));
  });
  const near = around(volume, root, 0.17);
  for (let row = 0; row < chain.length && chain[row].g < limit; row += 1) {
    for (let j = 0; j <= AROUND; j += 1) {
      const o = (block.first + row * (AROUND + 1) + j) * STRIDE;
      // L'anneau se referme sur son premier sommet.
      if (j === AROUND) { data.copyWithin(o, o - AROUND * STRIDE, o - AROUND * STRIDE + 6); continue; }
      const sx = data[o];
      const sy = data[o + 1];
      const sz = data[o + 2];
      const nx = data[o + 3];
      const ny = data[o + 4];
      const nz = data[o + 5];
      let x = sx;
      let y = sy;
      let z = sz;
      for (let step = 0; step < 4; step += 1) {
        const d = evaluate(near, x, y, z);
        const own = (x - sx) * nx + (y - sy) * ny + (z - sz) * nz;
        const w = ROOT_BLEND - Math.abs(d - own);
        // Hors du raccord, le tube ne bouge pas. Enfoui sous la paume, il en prend
        // tout de meme la normale : la lumiere reste continue jusqu'au bord.
        if (w <= 0) {
          if (d < own) {
            const length = Math.sqrt(field.x * field.x + field.y * field.y + field.z * field.z) || 1;
            data[o + 3] = field.x / length; data[o + 4] = field.y / length; data[o + 5] = field.z / length;
          }
          break;
        }
        const joined = Math.min(d, own) - (w * w) / ROOT_BLEND / 4;
        const share = d < own ? 1 - (w / ROOT_BLEND) * 0.5 : (w / ROOT_BLEND) * 0.5;
        const gx = nx + (field.x - nx) * share;
        const gy = ny + (field.y - ny) * share;
        const gz = nz + (field.z - nz) * share;
        x -= gx * joined; y -= gy * joined; z -= gz * joined;
        const length = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        data[o] = x; data[o + 1] = y; data[o + 2] = z;
        data[o + 3] = gx / length; data[o + 4] = gy / length; data[o + 5] = gz / length;
        if (joined > -0.0012) break;
      }
    }
  }
}

// Le gabarit de la paume : pour chaque sommet, une origine sur le plan median
// et une direction. Les rangees descendent des doigts vers l'avant-bras.
const PALM = (() => {
  const list = [];
  for (let i = 0; i < PALM_ROWS; i += 1) {
    // Les premieres rangees ferment le haut en eventail.
    const lift = Math.max(0, 1 - i / 8);
    const down = Math.max(0, i - 7) / (PALM_ROWS - 8);
    const y = i < 8 ? 0.93 : 0.93 - 1.58 * down ** 1.04;
    const wide = y > 0.1 ? 0.3 + 0.1 * Math.min(1, (y - 0.1) / 0.55) : 0.3;
    const center = y > 0.1 ? 0.015 * Math.min(1, (y - 0.1) / 0.5) : 0;
    const angle = lift * (Math.PI / 2) * 0.98;
    for (let j = 0; j <= PALM_AROUND; j += 1) {
      const a = (j / PALM_AROUND) * 2 * Math.PI;
      const nx = Math.cos(a) / wide;
      const nz = Math.sin(a) / 0.16;
      const length = Math.hypot(nx, nz);
      list.push({
        x: center + wide * Math.cos(a) - (0.13 * nx) / length, y, z: 0.16 * Math.sin(a) - (0.13 * nz) / length,
        dx: (nx / length) * Math.cos(angle), dy: Math.sin(angle), dz: (nz / length) * Math.cos(angle),
      });
    }
  }
  return list;
})();

// Longueur trouvee pour chaque rayon : un bon depart pour la pose suivante.
const known = new Float32Array(PALM.length).fill(0.12);

function palmSurface(data, block, volume, arm, passes) {
  const side = unit(cross(arm, [0, 0, 1])).map((v) => -v);
  const front = cross(side, scale(arm, -1));
  // Chaque rangee ne consulte que les volumes a sa hauteur.
  const rowOf = Array.from({ length: PALM_ROWS }, (_, i) => {
    const { y } = PALM[i * (PALM_AROUND + 1)];
    const near = (list) => list.filter((item) => y > item.low && y < item.high);
    return { rest: y > 0.12 ? near(volume.rest) : [...volume.wrist, ...near(volume.palm)], thenar: near(volume.thenar) };
  });
  PALM.forEach((ray, i) => {
    const near = rowOf[Math.floor(i / (PALM_AROUND + 1))];
    let ox = ray.x;
    let oy = ray.y;
    let oz = ray.z;
    let { dx, dy, dz } = ray;
    // Sous le poignet, le gabarit suit l'avant-bras.
    const k = smooth((0.12 - ray.y) / 0.24);
    if (k > 0) {
      const down = -ray.y;
      const at = [arm[0] * down + side[0] * ox + front[0] * oz, arm[1] * down + side[1] * ox + front[1] * oz, arm[2] * down + side[2] * ox + front[2] * oz];
      ox += (at[0] - ox) * k; oy += (at[1] - oy) * k; oz += (at[2] - oz) * k;
      const to = [side[0] * dx + front[0] * dz, side[1] * dx + front[1] * dz, side[2] * dx + front[2] * dz];
      dx += (to[0] - dx) * k; dy += (to[1] - dy) * k; dz += (to[2] - dz) * k;
    }
    let t = known[i];
    for (let step = 0; step < 9; step += 1) {
      const d = evaluate(near, ox + dx * t, oy + dy * t, oz + dz * t);
      t -= d;
      if (d < 0.004 && d > -0.004) break;
    }
    known[i] = t;
    const o = (block.first + i) * STRIDE;
    data[o] = ox + dx * t; data[o + 1] = oy + dy * t; data[o + 2] = oz + dz * t;
  });
  // Les flancs raides recoivent peu de rayons : on repartit les sommets, puis
  // on les ramene sur la surface.
  const { rows, columns } = block;
  const normal = (o) => {
    const length = Math.sqrt(field.x * field.x + field.y * field.y + field.z * field.z) || 1;
    data[o + 3] = field.x / length; data[o + 4] = field.y / length; data[o + 5] = field.z / length;
  };
  const at = (i, j) => (block.first + i * columns + ((j + columns - 1) % (columns - 1))) * STRIDE;
  for (let pass = 1; pass <= passes; pass += 1) {
    for (let i = 1; i < rows - 1; i += 1) {
      for (let j = 0; j < columns - 1; j += 1) {
        const o = at(i, j);
        const l = at(i, j - 1);
        const r = at(i, j + 1);
        const u = at(i - 1, j);
        const d = at(i + 1, j);
        for (let c = 0; c < 3; c += 1) data[o + c] = data[o + c] * 0.4 + (data[l + c] + data[r + c] + data[u + c] + data[d + c]) * 0.15;
      }
    }
    for (let i = 1; i < rows - 1; i += 1) {
      for (let j = 0; j < columns - 1; j += 1) {
        const o = at(i, j);
        const d = evaluate(rowOf[i], data[o], data[o + 1], data[o + 2]);
        data[o] -= field.x * d; data[o + 1] -= field.y * d; data[o + 2] -= field.z * d;
        if (pass === passes) normal(o);
      }
    }
  }
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < columns; j += 1) {
      const o = (block.first + i * columns + j) * STRIDE;
      if (j === columns - 1) data.copyWithin(o, at(i, 0), at(i, 0) + 6);
      else if (i === 0 || i === rows - 1) { evaluate(rowOf[i], data[o], data[o + 1], data[o + 2]); normal(o); }
      data[o + 6] = PART.palm;
      data[o + 7] = 0;
      data[o + 8] = 0;
      data[o + 9] = 0;
    }
  }
}

function sleeveSurface(data, block, arm, short) {
  const side = unit(cross(arm, [0, 0, 1])).map((v) => -v);
  const front = cross(side, scale(arm, -1));
  const profile = short ? SLEEVE_SHORT : SLEEVE_LONG;
  for (let i = 0; i < block.rows; i += 1) {
    const [along, size] = profile[Math.min(i, profile.length - 1)];
    for (let j = 0; j < block.columns; j += 1) {
      const a = (j / SLEEVE_AROUND) * 2 * Math.PI;
      const x = 0.365 * size * Math.cos(a);
      const z = 0.275 * size * Math.sin(a);
      const o = (block.first + i * block.columns + j) * STRIDE;
      for (let c = 0; c < 3; c += 1) data[o + c] = arm[c] * along + side[c] * x + front[c] * z;
      data[o + 6] = PART.sleeve;
      data[o + 7] = along;
      data[o + 8] = 0;
      data[o + 9] = 0;
    }
  }
  gridNormals(data, block, -1);
}

// Le maillage complet, dans le repere de la main.
export function handSurface(pose, { shortSleeve = false, into } = {}) {
  const data = into ?? new Float32Array(VERTICES * STRIDE);
  const joints = handJoints(pose);
  const arm = unit(pose.wrist);
  const volume = palmVolume(joints, arm);
  const extend = (a, b) => add(b, scale(unit(sub(b, a)), TIP));

  const nail = pose.nail ?? THUMB_NAIL;
  fingerSurface(data, layout.blocks[0], CHAINS[0], [joints[1], joints[2], joints[3], extend(joints[3], joints[4])],
    (direction) => unit(cross(nail, direction)), PART.thumb, volume);
  for (let finger = 0; finger < 4; finger += 1) {
    const [knuckle, middle, tip, end] = joints.slice(5 + finger * 4, 9 + finger * 4);
    const spread = (pose.fingers[finger][3] * Math.PI) / 180;
    const axis = [Math.cos(spread), -Math.sin(spread), 0];
    fingerSurface(data, layout.blocks[1 + finger], CHAINS[1 + finger], [add(knuckle, scale(unit(sub(HEEL[finger], knuckle)), 0.3)), knuckle, middle, tip, extend(tip, end)],
      () => axis, PART.finger, volume);
  }
  // En transition (`into`), une seule passe suffit : l'image ne reste pas.
  palmSurface(data, layout.blocks[5], volume, arm, into ? 1 : 2);
  sleeveSurface(data, layout.blocks[6], arm, shortSleeve);
  return data;
}
