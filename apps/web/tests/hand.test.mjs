// La main 3D sert de modele : une forme fausse enseignerait un signe faux. Ces
// tests verifient les contacts, le sens des gestes et la solidite du maillage ;
// recognition.test.mjs verifie que le modele lit chaque lettre.
import assert from "node:assert/strict";
import test from "node:test";
import { euler, handJoints, handVolumes, motionPose, norm, overlap, placer, planTransition, rotate, sub } from "../src/hand/kinematics.js";
import { LETTER_POSES, MOTIONS, MOTION_DETAILS, NUMBER_POSES, REST } from "../src/hand/poses.js";
import { STRIDE, TRIANGLES, VERTICES, handSurface } from "../src/hand/surface.js";

const POSES = { ...LETTER_POSES, ...NUMBER_POSES, repos: REST };
const placed = (pose) => handJoints(pose).map((point) => rotate(pose.turn, point));
// Points MediaPipe des bouts : pouce 4, index 8, majeur 12, annulaire 16, auriculaire 20.
const THUMB = 0;
// Ecart entre la derniere phalange du pouce et la phalange d'un doigt (0 : base).
function gapToThumb(pose, finger, phalanx) {
  const { segments } = handVolumes(pose);
  const thumb = segments[2];
  const other = segments[3 + (finger - 1) * 3 + phalanx];
  let best = Infinity;
  for (let i = 0; i <= 20; i += 1) {
    for (let j = 0; j <= 20; j += 1) {
      const along = ({ a, b, ra, rb }, t) => ({ at: a.map((v, k) => v + (b[k] - v) * t), radius: ra + (rb - ra) * t });
      const p = along(thumb, i / 20);
      const q = along(other, j / 20);
      best = Math.min(best, norm(sub(p.at, q.at)) - p.radius - q.radius);
    }
  }
  assert.equal(thumb.part, THUMB);
  return best;
}

test("aucun doigt n'en traverse un autre", () => {
  for (const [name, pose] of Object.entries(POSES)) assert.ok(overlap(pose) < 0.03, `${name} : ${overlap(pose).toFixed(3)}`);
});

test("les doigts qui doivent se toucher se touchent", () => {
  const contacts = { D: [2, 2], O: [1, 2], F: [1, 0], T: [1, 1], S: [3, 1], I: [3, 1], H: [3, 1], U: [3, 1], V: [3, 1], R: [3, 1], X: [3, 1], W: [4, 1], G: [1, 0], K: [2, 0] };
  for (const [letter, [finger, phalanx]] of Object.entries(contacts)) {
    const gap = gapToThumb(LETTER_POSES[letter], finger, phalanx);
    assert.ok(gap < 0.05, `${letter} : ${gap.toFixed(3)}`);
  }
});

test("le C reste ouvert, le pouce du E ne touche aucun doigt", () => {
  for (const finger of [1, 2, 3, 4]) {
    assert.ok(gapToThumb(LETTER_POSES.C, finger, 2) > 0.25, "C");
    for (const phalanx of [0, 1, 2]) assert.ok(gapToThumb(LETTER_POSES.E, finger, phalanx) > 0.01, `E, doigt ${finger}`);
  }
});

// Ce qui distingue F et T, vu de la camera : le pouce est derriere l'index pour
// le F, devant pour le T.
test("le pouce passe derriere l'index du F et devant celui du T", () => {
  const depth = (pose) => { const joints = placed(pose); return joints[4][2] - (joints[6][2] + joints[7][2]) / 2; };
  assert.ok(depth(LETTER_POSES.F) < -0.05, `F : ${depth(LETTER_POSES.F)}`);
  assert.ok(depth(LETTER_POSES.T) > 0.05, `T : ${depth(LETTER_POSES.T)}`);
});

test("les formes propres a la LSF", () => {
  const up = (letter) => placed(LETTER_POSES[letter]);
  const raised = (letter, finger) => up(letter)[4 + finger * 4][1] - up(letter)[1 + finger * 4][1] > 0.6;
  // H : index et auriculaire. G : index vers le haut.
  assert.deepEqual([1, 2, 3, 4].map((finger) => raised("H", finger)), [true, false, false, true]);
  assert.deepEqual([1, 2, 3, 4].map((finger) => raised("G", finger)), [true, false, false, false]);
  // M et N : a l'horizontale, le dos de la main vers la camera.
  for (const letter of ["M", "N"]) {
    const [wrist, tip] = [up(letter)[0], up(letter)[12]];
    assert.ok(Math.abs(tip[0] - wrist[0]) > 5 * Math.abs(tip[1] - wrist[1]), letter);
    assert.ok(rotate(LETTER_POSES[letter].turn, [0, 0, 1])[2] < -0.9, letter);
  }
  // X : deux doigts en crochet. R : majeur croise derriere l'index.
  for (const finger of [0, 1]) assert.ok(LETTER_POSES.X.fingers[finger][1] > 60);
  const r = up("R");
  assert.ok(r[8][0] > r[12][0] && r[8][2] > r[12][2]);
  // P et Q pointent vers le sol.
  for (const letter of ["P", "Q"]) assert.ok(up(letter)[8][1] < up(letter)[0][1] - 0.5, letter);
});

// C, D et O se montrent de profil, cote auriculaire devant : c'est ce que voit
// la camera quand on signe, et ce que le modele a appris.
test("C, D et O montrent le bon cote de la main", () => {
  for (const letter of ["C", "D", "O"]) {
    const joints = placed(LETTER_POSES[letter]);
    assert.ok(joints[17][2] > joints[5][2] + 0.3, letter);
  }
});

const motion = (letter, at) => motionPose(LETTER_POSES[letter], MOTIONS[letter], MOTION_DETAILS[letter].arm, at);
const tipAt = (letter, at) => {
  const pose = motion(letter, at);
  return placer({ pose, view: euler() })(handJoints(pose)[MOTION_DETAILS[letter].tip]);
};

test("J releve l'auriculaire, P bascule vers le sol, Z trace trois traits", () => {
  const [j0, j1] = [tipAt("J", 0), tipAt("J", 1)];
  assert.ok(j1[1] > j0[1] + 0.4 && j1[0] < j0[0] - 0.4, "J");
  const [p0, p1] = [tipAt("P", 0), tipAt("P", 1)];
  assert.ok(p1[1] < p0[1] - 0.8, "P");
  const [a, b, c, d] = [0, 1, 2, 3].map((at) => tipAt("Z", at));
  assert.ok(b[0] > a[0] && Math.abs(b[1] - a[1]) < 0.05, "Z, trait du haut");
  assert.ok(c[0] < b[0] && c[1] < b[1], "Z, diagonale");
  assert.ok(d[0] > c[0] && Math.abs(d[1] - c[1]) < 0.05, "Z, trait du bas");
});

test("le P part d'un K dresse et l'avant-bras s'abaisse, sans demi-tour", () => {
  assert.deepEqual(handJoints(motion("P", 0)), handJoints(LETTER_POSES.K));
  const arm = (at) => { const pose = motion("P", at); return rotate(pose.turn, pose.wrist); };
  assert.ok(arm(0)[1] < -0.9 && norm(sub(arm(0), arm(1))) < 1.6);
});

test("les transitions evitent que les doigts se traversent", () => {
  const signs = Object.values(POSES);
  let bad = 0;
  let worst = 0;
  for (const [i, from] of signs.entries()) {
    for (const [j, to] of signs.entries()) {
      // Un passage sur trois, reparti sur tous les signes : le test reste court.
      if (from === to || (i + 2 * j) % 3) continue;
      const route = planTransition(from, to);
      const depth = Math.max(...[0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => overlap(route(t))));
      worst = Math.max(worst, depth);
      if (depth > 0.04) bad += 1;
      assert.equal(route(1), to);
    }
  }
  assert.ok(worst < 0.08, `pire traversee ${worst.toFixed(3)}`);
  assert.ok(bad < 8, `${bad} transitions`);
});

test("le maillage est complet : positions finies, normales unitaires", () => {
  assert.ok(VERTICES < 65536 && Math.max(...TRIANGLES) === VERTICES - 1);
  for (const [name, pose] of Object.entries(POSES)) {
    for (const shortSleeve of [false, true]) {
      const data = handSurface(pose, { shortSleeve });
      assert.ok(data.every(Number.isFinite), name);
      let wrong = 0;
      for (let i = 0; i < VERTICES; i += 1) {
        const length = Math.hypot(data[i * STRIDE + 3], data[i * STRIDE + 4], data[i * STRIDE + 5]);
        if (Math.abs(length - 1) > 0.02) wrong += 1;
      }
      // Seul l'anneau referme d'un bout de doigt ou de la manche peut manquer.
      assert.ok(wrong < VERTICES * 0.03, `${name} : ${wrong} normales`);
    }
  }
});

test("la main gauche est l'exacte symetrique de la droite", () => {
  const pose = LETTER_POSES.L;
  const [right, left] = [false, true].map((mirrored) => placer({ pose, view: euler(20, 10), pivot: [0.1, 0.9, 0], mirrored }));
  for (const joint of handJoints(pose)) {
    const [a, b] = [right(joint), left(joint)];
    assert.ok(Math.abs(a[0] + b[0]) < 1e-9 && a[1] === b[1] && a[2] === b[2]);
  }
});
