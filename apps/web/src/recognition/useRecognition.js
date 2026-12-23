import { useCallback, useEffect, useRef, useState } from "react";
import { loadRecognition } from "./client.js";
import { coachLetter, measureHand } from "./coach.js";
import { GAP_MS, MOTION_START, MotionReader } from "./motion.js";
import { HAND_CONNECTIONS, PredictionSmoother, isDynamic, topK } from "./staticAlphabet.js";

// La pose doit etre tenue ce temps-la, avec au moins cette probabilite.
export const HOLD_MS = 700;
const MIN_CONFIDENCE = 0.6;

const EMPTY = { hand: false, lost: false, letter: null, confidence: 0, hold: 0, matching: false, top3: [], coach: null, motion: null, fps: 0, signing: null };

// Nombre d'images d'affilee avant de croire qu'on signe de l'autre main.
const HAND_FRAMES = 45;

function drawHand(canvas, video, landmarks, matching) {
  const context = canvas.getContext("2d");
  if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!landmarks) return;
  const points = landmarks.map((p) => [p.x * canvas.width, p.y * canvas.height]);
  const unit = Math.min(canvas.width, canvas.height) / 100;
  context.lineCap = "round";
  context.lineJoin = "round";
  // Double trait : lisible sur une peau claire, foncee, ou un fond charge.
  for (const [color, width] of [["rgba(13, 31, 84, .55)", unit * 1.7], [matching ? "#2ee6cf" : "#ffffff", unit * 0.8]]) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    for (const [from, to] of HAND_CONNECTIONS) {
      context.moveTo(...points[from]);
      context.lineTo(...points[to]);
    }
    context.stroke();
  }
  context.fillStyle = "#ffc93d";
  for (const [x, y] of points) {
    context.beginPath();
    context.arc(x, y, unit * 0.85, 0, Math.PI * 2);
    context.fill();
  }
}

// `turn` identifie la lettre en cours : il change aussi entre les deux L de
// « VILLA », pour que chacun demande un maintien complet.
export function useRecognition(target, { onHeld, turn = 0 } = {}) {
  const [modelStatus, setModelStatus] = useState("loading");
  const [result, setResult] = useState(EMPTY);
  const engine = useRef(null);
  const running = useRef(false);
  const smoother = useRef(new PredictionSmoother());
  const live = useRef({ target, onHeld });
  live.current = { target, onHeld };
  const heldFrom = useRef(null);
  const motion = useRef(null);
  useEffect(() => {
    heldFrom.current = null;
    motion.current = isDynamic(target) ? new MotionReader(target) : null;
  }, [target, turn]);

  const load = useCallback(() => {
    setModelStatus("loading");
    return loadRecognition().then((ready) => {
      engine.current = ready;
      setModelStatus("ready");
      return ready;
    }).catch((error) => {
      console.error("Chargement de la reconnaissance impossible", error);
      setModelStatus("error");
      return null;
    });
  }, []);
  useEffect(() => { load(); }, [load]);

  const stop = useCallback(() => {
    running.current = false;
    smoother.current.reset();
    setResult(EMPTY);
  }, []);
  useEffect(() => () => { running.current = false; }, []);

  const start = useCallback(async (video, canvas) => {
    if (running.current) return;
    running.current = true;
    const ready = engine.current ?? await load();
    if (!ready || !running.current) { running.current = false; return; }
    smoother.current.reset();
    let lastTime = -1;
    let frames = 0;
    let stamp = performance.now();
    let fps = 0;
    let seen = false;
    let failures = 0;
    let signing = null;
    let sameHand = 0;
    let lastHand = null;
    let seenAt = 0;

    const step = async () => {
      if (!running.current) return;
      if (video.readyState >= 2 && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        try {
          const reading = await ready.read(video);
          if (!running.current) return;
          failures = 0;
          publish(reading, performance.now());
        } catch (error) {
          failures += 1;
          if (failures === 1) console.error("Lecture de l’image impossible", error);
          if (failures > 20) { running.current = false; setModelStatus("error"); return; }
        }
      }
      requestAnimationFrame(step);
    };

    const publish = (reading, now) => {
      frames += 1;
      if (now - stamp >= 1000) {
        fps = Math.round((frames * 1000) / (now - stamp));
        frames = 0;
        stamp = now;
      }
      const { target: wanted, onHeld: held } = live.current;
      if (!reading) {
        drawHand(canvas, video, null);
        // Une image ratee n'efface rien ; une vraie absence, si.
        // Un geste rapide est flou : J, P et Z laissent plus de temps.
        if (!smoother.current.isGone(now) || (motion.current && now - seenAt < GAP_MS)) return;
        heldFrom.current = null;
        setResult({ ...EMPTY, fps, lost: seen });
        return;
      }
      seen = true;
      seenAt = now;
      sameHand = reading.hand === lastHand ? sameHand + 1 : 0;
      lastHand = reading.hand;
      if (sameHand >= HAND_FRAMES) signing = lastHand;
      const { smoothed, label, confidence } = smoother.current.push(reading.probabilities, now);
      const aspect = video.videoWidth / video.videoHeight;
      if (motion.current) {
        // J, P et Z : c'est le geste qui compte, pas la pose d'un instant.
        const state = motion.current.push({ ...reading, aspect, now });
        drawHand(canvas, video, reading.landmarks, state.step > 0);
        const coach = state.step ? null : coachLetter(MOTION_START[wanted], measureHand(reading.world, reading.landmarks, aspect), wanted === "Z" ? null : label);
        setResult({ ...EMPTY, hand: true, letter: label, confidence, hold: state.progress, matching: state.done, motion: { ...state, letter: wanted }, coach, fps, signing });
        if (state.done) held?.(wanted, 1);
        return;
      }
      const matching = label === wanted && confidence >= MIN_CONFIDENCE;
      if (!matching) heldFrom.current = null;
      else heldFrom.current ??= now;
      const hold = matching ? Math.min(1, (now - heldFrom.current) / HOLD_MS) : 0;
      drawHand(canvas, video, reading.landmarks, matching);
      const measure = measureHand(reading.world, reading.landmarks, aspect);
      setResult({ hand: true, lost: false, letter: label, confidence, hold, matching, top3: topK(smoothed), coach: coachLetter(wanted, measure, label), fps, signing });
      if (hold >= 1) {
        heldFrom.current = null;
        held?.(wanted, confidence);
      }
    };
    requestAnimationFrame(step);
  }, [load]);

  return { modelStatus, result, start, stop, retry: load };
}
