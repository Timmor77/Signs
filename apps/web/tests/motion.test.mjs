import assert from "node:assert/strict";
import test from "node:test";
import { handJoints, motionPose, rotate } from "../src/hand/kinematics.js";
import { LETTER_POSES, MOTIONS, MOTION_DETAILS } from "../src/hand/poses.js";
import { MOTION_START, MOTION_STEPS, MOTION_TIPS, MotionReader } from "../src/recognition/motion.js";
import { DYNAMIC_LETTERS, STATIC_LABELS, encodeHandShape } from "../src/recognition/staticAlphabet.js";
import { loadClassifier } from "../scripts/node-classifier.mjs";

const classify = loadClassifier();

// Ce que la camera verrait si la main 3D du site signait devant elle. L'image
// n'est pas retournee : la droite de l'eleve y est a gauche.
function film(pose, { left = false, shift = pose.shift } = {}) {
  const side = left ? 1 : -1;
  const joints = handJoints(pose).map((point) => rotate(pose.turn, point));
  const world = joints.map(([x, y, z]) => ({ x: side * x, y: -y, z: -z }));
  const landmarks = joints.map(([x, y, z]) => ({ x: 0.5 + (side * x - shift[0]) / 8, y: 0.6 - (y + shift[1]) / 8, z: -z / 8 }));
  return { landmarks, world, aspect: 1, probabilities: classify(encodeHandShape(landmarks, 1)) };
}

// Joue le geste de `letter` devant le lecteur de `target` : pose tenue, geste,
// pose d'arrivee tenue. Rend les etats successifs.
function play(target, letter, { interval = 33, speed = 1, until = Infinity, ...options } = {}) {
  const reader = new MotionReader(target);
  const strokes = MOTIONS[letter].length - 1;
  const { arm, stroke } = MOTION_DETAILS[letter];
  const states = [];
  for (let now = 0; now <= 600 + (strokes * stroke) / speed; now += interval) {
    const at = Math.min(strokes, until, Math.max(0, ((now - 300) * speed) / stroke));
    const pose = motionPose(LETTER_POSES[letter], MOTIONS[letter], arm, at);
    const shift = options.backwards ? [-pose.shift[0], pose.shift[1], pose.shift[2]] : pose.shift;
    states.push(reader.push({ ...film(pose, { ...options, shift }), now }));
  }
  return states;
}
const passes = (states) => states.some((state) => state.done);

// Le geste montre a l'eleve doit etre celui que la camera accepte.
test("les gestes de la main 3D sont valides, des deux mains et a toute vitesse", () => {
  for (const letter of DYNAMIC_LETTERS) {
    for (const left of [false, true]) assert.ok(passes(play(letter, letter, { left })), `${letter}, main ${left ? "gauche" : "droite"}`);
    for (const options of [{ interval: 16 }, { interval: 100 }, { speed: 0.6 }, { speed: 1.6 }]) assert.ok(passes(play(letter, letter, options)), `${letter} ${JSON.stringify(options)}`);
  }
});

test("un geste ne valide que sa lettre", () => {
  for (const target of DYNAMIC_LETTERS) for (const letter of DYNAMIC_LETTERS) if (target !== letter) assert.ok(!passes(play(target, letter)), `${target} valide par un ${letter}`);
});

test("un geste commence ne suffit pas", () => {
  for (const [letter, until] of [["J", 0.5], ["P", 0.5], ["Z", 1], ["Z", 2]]) assert.ok(!passes(play(letter, letter, { until })), `${letter} arrete a ${until}`);
});

test("passer d'une lettre fixe a une autre ne valide pas J, P ou Z", () => {
  const seen = Object.fromEntries(STATIC_LABELS.map((letter) => [letter, film(LETTER_POSES[letter])]));
  const wrong = [];
  for (const target of DYNAMIC_LETTERS) {
    for (const from of STATIC_LABELS) {
      for (const to of STATIC_LABELS) {
        const reader = new MotionReader(target);
        const frames = [...Array(10).fill(seen[from]), ...Array(10).fill(seen[to])];
        if (frames.some((frame, i) => reader.push({ ...frame, now: i * 33 }).done)) wrong.push(`${target} : ${from} puis ${to}`);
      }
    }
  }
  // Un K, un U ou un V qui bascule en Q finit comme un P : ambigu par nature.
  assert.deepEqual(wrong, ["P : K puis Q", "P : U puis Q", "P : V puis Q"]);
});

test("un Z trace a l'envers n'est pas valide, et l'eleve sait pourquoi", () => {
  const states = play("Z", "Z", { backwards: true });
  assert.ok(!passes(states));
  assert.equal(states.at(-1).reversed, true);
  assert.match(MOTION_TIPS.fr.reversed, /par la gauche/);
  assert.match(MOTION_TIPS.en.reversed, /from the left/);
  assert.ok(play("Z", "Z").every((state) => !state.reversed));
});

test("les etapes avancent dans l'ordre et ont toutes une consigne", () => {
  for (const letter of DYNAMIC_LETTERS) {
    assert.ok(STATIC_LABELS.includes(MOTION_START[letter]));
    const states = play(letter, letter);
    const before = states.slice(0, states.findIndex((state) => state.done) + 1);
    before.forEach((state, i) => {
      for (const steps of [MOTION_STEPS.fr, MOTION_STEPS.en]) assert.ok(steps[letter][state.step], `${letter}, étape ${state.step}`);
      assert.ok(i === 0 || state.step >= before[i - 1].step, `${letter} recule`);
    });
    assert.equal(before.at(-1).step, MOTION_STEPS.fr[letter].length - 1);
  }
});

test("une image floue n'interrompt pas le geste, une vraie absence si", () => {
  const start = film(motionPose(LETTER_POSES.J, MOTIONS.J, 0.5, 0));
  const end = film(motionPose(LETTER_POSES.J, MOTIONS.J, 0.5, 1));
  const finish = (gap) => {
    const reader = new MotionReader("J");
    for (const now of [0, 33, 66]) reader.push({ ...start, now });
    return [0, 33, 66, 99].some((after) => reader.push({ ...end, now: 66 + gap + after }).done);
  };
  assert.equal(finish(400), true);
  assert.equal(finish(900), false);
});
