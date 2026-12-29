import React, { useEffect, useRef, useState } from 'react';
import type { CharacterProfile, EmotionTag, VisemeState } from '../types';
import {
  normalizeCalibration,
  sampleCharacterSkinTone,
  type SkinTone,
} from '../utils/characterSkin';

interface CharacterStageProps {
  character: CharacterProfile;
  emotion: EmotionTag;
  isSpeaking: boolean;
  speechEnergy: number;
  viseme: VisemeState;
  onPoke: () => void;
  isFullscreen: boolean;
  isCallActive?: boolean;
  dimmed?: boolean;
}

const COLS = 18;
const ROWS = 24;
const LOOP_SEC = 7.0;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

interface DeformState {
  w1: number;
  w2: number;
  t: number;
  px: number;
  py: number;
  speakingAmt: number;
  pokeAmt: number;
  emotion: EmotionTag;
  calibration: CharacterProfile['calibration'];
  isSceneWide: boolean;
  offsetX: number;
  offsetY: number;
  drawW: number;
  drawH: number;
}

/**
 * Grounded, proportional 2D character motion:
 * - Scales facial protection, neck pivot, hair flow, and hand pivot proportionally to calibrated eye distance
 *   so close-ups, portraits, and full-body custom uploads never shear the face or miss the hand.
 */
function deformUV(u: number, v: number, s: DeformState): { x: number; y: number } {
  const {
    w1,
    w2,
    t,
    px,
    py,
    speakingAmt,
    pokeAmt,
    emotion,
    calibration,
    isSceneWide,
    offsetX,
    offsetY,
    drawW,
    drawH,
  } = s;

  let x = offsetX + u * drawW;
  let y = offsetY + v * drawH;

  const cal = normalizeCalibration(calibration);
  const lEyeU = cal.leftEye.x / 100;
  const lEyeV = cal.leftEye.y / 100;
  const rEyeU = cal.rightEye.x / 100;
  const rEyeV = cal.rightEye.y / 100;
  const faceCenterU = (lEyeU + rEyeU) * 0.5;
  const eyeCenterV = (lEyeV + rEyeV) * 0.5;
  const mouthV = cal.mouth.y / 100;
  const handU = cal.hand.x / 100;
  const handV = cal.hand.y / 100;

  // Proportional facial scale from eye span so close-ups & full-body custom images map cleanly
  const eyeDistUV = Math.max(0.045, Math.min(0.32, Math.hypot(rEyeU - lEyeU, rEyeV - lEyeV)));
  const faceSpanScale = eyeDistUV / 0.14;

  const characterSpanMask = isSceneWide
    ? (1 - smoothstep(0.22 * faceSpanScale, 0.44 * faceSpanScale, Math.abs(u - faceCenterU))) *
      (1 - smoothstep(0.88, 1.0, v))
    : 1 - smoothstep(0.92, 1.0, v);

  // Strict proportional facial core protection so eyes/lips never warp on any zoom level
  const faceCenterV = (eyeCenterV + mouthV) * 0.5;
  const faceDist = Math.hypot(
    (u - faceCenterU) * 1.15,
    (v - faceCenterV) * 0.95
  );
  const outsideFace = smoothstep(eyeDistUV * 0.78, eyeDistUV * 1.38, faceDist);

  const neckV = Math.min(0.88, mouthV + Math.max(0.045, eyeDistUV * 0.62));

  // 1. Subtle, realistic vertical breathing scaled to chest below neck
  const breath = (0.5 - 0.5 * Math.cos(w2)) * 2 - 1;
  const chestSpan = Math.max(0.08, Math.min(0.24, eyeDistUV * 1.15));
  const chestMask =
    smoothstep(neckV, neckV + chestSpan, v) *
    (1 - smoothstep(Math.min(0.95, neckV + chestSpan * 3.1), 0.98, v)) *
    characterSpanMask;
  const chestLift = breath * 1.8 * chestMask;

  // 2. Grounded micro head posture & subtle speaking nod around calibrated neck pivot
  const headFeather = Math.max(0.03, eyeDistUV * 0.42);
  const headMask = (1 - smoothstep(neckV - headFeather, neckV + headFeather, v)) * characterSpanMask;
  const pivotX = offsetX + faceCenterU * drawW;
  const pivotY = offsetY + neckV * drawH;
  const emotionTilt =
    emotion === 'curious' || emotion === 'listening'
      ? 0.018
      : emotion === 'empathetic'
        ? -0.015
        : emotion === 'happy' || emotion === 'warm'
          ? -0.008
          : 0;
  const headAngle =
    Math.sin(w1) * 0.006 +
    px * 0.012 +
    emotionTilt +
    pokeAmt * Math.sin(t * 5.0) * 0.012;
  const headNodY =
    Math.sin(w2 + 0.4) * 0.85 +
    py * 1.1 +
    speakingAmt * Math.sin(t * 5.2) * 0.9;

  if (headMask > 0.001) {
    const rx = x - pivotX;
    const ry = y - pivotY;
    const angle = headAngle * headMask;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    x = rx * cosA - ry * sinA + pivotX + px * 1.6 * headMask;
    y = rx * sinA + ry * cosA + pivotY + headNodY * headMask;
  }

  // 3. Delicate outer hair-tip air motion proportional to face width
  if (!isSceneWide) {
    const hairOffset = Math.max(0.08, eyeDistUV * 1.2);
    const leftEdge = Math.max(0.06, faceCenterU - hairOffset);
    const rightEdge = Math.min(0.94, faceCenterU + hairOffset);
    const hairSideMask =
      ((1 - smoothstep(leftEdge - 0.1, leftEdge + 0.02, u)) +
        smoothstep(rightEdge - 0.02, rightEdge + 0.1, u)) *
      smoothstep(Math.max(0, eyeCenterV - eyeDistUV * 0.8), eyeCenterV + eyeDistUV * 0.9, v) *
      outsideFace *
      characterSpanMask;
    const tipFlow = smoothstep(eyeCenterV + eyeDistUV * 0.6, 0.88, v);
    x += Math.sin(w1 - v * 2.2) * 1.8 * hairSideMask * tipFlow;
  }

  // 4. Proportional expressive hand gesture locked tightly to calibrated hand pivot
  const handRadius = Math.max(0.045, Math.min(0.16, eyeDistUV * 0.88));
  const handDist = Math.hypot((u - handU) * 1.1, (v - handV) * 1.1);
  const handMask = (1 - smoothstep(handRadius * 0.38, handRadius, handDist)) * outsideFace * characterSpanMask;
  if (handMask > 0.001) {
    x += Math.sin(w1) * (1.3 + speakingAmt * 1.6 + pokeAmt * 2.4) * handMask;
    y -= (0.5 - 0.5 * Math.cos(w1)) * (1.6 + pokeAmt * 2.6) * handMask;
  }

  y += -chestLift;

  return { x, y };
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number
) {
  const denom = sx0 * (sy1 - sy2) - sy0 * (sx1 - sx2) + (sx1 * sy2 - sx2 * sy1);
  if (Math.abs(denom) < 1e-5) return;

  const cx = (dx0 + dx1 + dx2) / 3;
  const cy = (dy0 + dy1 + dy2) / 3;
  const expand = (px: number, py: number) => {
    const vx = px - cx;
    const vy = py - cy;
    const len = Math.hypot(vx, vy) || 1;
    return [px + (vx / len) * 0.75, py + (vy / len) * 0.75];
  };
  const [ex0, ey0] = expand(dx0, dy0);
  const [ex1, ey1] = expand(dx1, dy1);
  const [ex2, ey2] = expand(dx2, dy2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();

  const a = (dx0 * (sy1 - sy2) - sy0 * (dx1 - dx2) + (dx1 * sy2 - dx2 * sy1)) / denom;
  const b = (dy0 * (sy1 - sy2) - sy0 * (dy1 - dy2) + (dy1 * sy2 - dy2 * sy1)) / denom;
  const c = (sx0 * (dx1 - dx2) - dx0 * (sx1 - sx2) + (sx1 * dx2 - sx2 * dx1)) / denom;
  const d = (sx0 * (dy1 - dy2) - dy0 * (sx1 - sx2) + (sx1 * dy2 - sx2 * dy1)) / denom;
  const e =
    (sx0 * (sy1 * dx2 - sy2 * dx1) - sy0 * (sx1 * dx2 - sx2 * dx1) + dx0 * (sx1 * sy2 - sx2 * sy1)) /
    denom;
  const f =
    (sx0 * (sy1 * dy2 - sy2 * dy1) - sy0 * (sx1 * dy2 - sx2 * dy1) + dy0 * (sx1 * sy2 - sx2 * sy1)) /
    denom;

  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

export const CharacterStage: React.FC<CharacterStageProps> = ({
  character,
  emotion,
  isSpeaking,
  speechEnergy,
  viseme,
  onPoke,
  isFullscreen,
  isCallActive = false,
  dimmed = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const skinToneRef = useRef<SkinTone>({ r: 246, g: 222, b: 214 });
  const [imgReady, setImgReady] = useState(false);
  const [viewport, setViewport] = useState({ width: 1440, height: 900 });

  const stateRef = useRef({
    targetPx: 0,
    targetPy: 0,
    px: 0,
    py: 0,
    gazeX: 0,
    gazeY: 0,
    speakingAmt: 0,
    mouthOpen: 0,
    mouthWide: 0.35,
    mouthRound: 0,
    targetViseme: { open: 0, wide: 0.35, round: 0 } as VisemeState,
    isSpeaking: false,
    speechEnergy: 0,
    pokeAmt: 0,
    emotion: 'happy' as EmotionTag,
    calibration: character.calibration,
    isCutout: Boolean(character.isCutout),
    framing: character.framing || 'portrait',
    blinkStart: 0,
    nextBlinkAt: 3100,
    doubleBlinkPending: false,
    isFullscreen,
    isCallActive,
  });

  useEffect(() => {
    stateRef.current.isSpeaking = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    stateRef.current.speechEnergy = speechEnergy;
  }, [speechEnergy]);

  useEffect(() => {
    stateRef.current.targetViseme = viseme;
  }, [viseme]);

  useEffect(() => {
    stateRef.current.emotion = emotion;
  }, [emotion]);

  useEffect(() => {
    stateRef.current.calibration = character.calibration;
    stateRef.current.isCutout = Boolean(character.isCutout);
    stateRef.current.framing = character.framing || 'portrait';
    if (imgRef.current && imgReady) {
      skinToneRef.current = sampleCharacterSkinTone(imgRef.current, character.calibration);
    }
  }, [character.calibration, character.isCutout, character.framing, imgReady]);

  useEffect(() => {
    stateRef.current.isFullscreen = isFullscreen;
  }, [isFullscreen]);

  useEffect(() => {
    stateRef.current.isCallActive = isCallActive;
  }, [isCallActive]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 50 && rect.height > 50) {
        setViewport({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      stateRef.current.targetPx = (e.clientX / w - 0.5) * 2;
      stateRef.current.targetPy = (e.clientY / h - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  useEffect(() => {
    setImgReady(false);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      skinToneRef.current = sampleCharacterSkinTone(img, stateRef.current.calibration);
      setImgReady(true);
    };
    img.src = character.imageUrl;
  }, [character.imageUrl]);

  useEffect(() => {
    if (!imgReady || !imgRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!scratchRef.current) {
      scratchRef.current = document.createElement('canvas');
    }
    const scratch = scratchRef.current;
    const sCtx = scratch.getContext('2d');
    if (!sCtx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = viewport.width;
    const h = viewport.height;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    scratch.width = w * dpr;
    scratch.height = h * dpr;

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const st = stateRef.current;
      const elapsedMs = now - startTime;
      const t = reducedMotion ? 0 : elapsedMs / 1000;

      const loopPhase = (t % LOOP_SEC) / LOOP_SEC;
      const w1 = loopPhase * Math.PI * 2;
      const w2 = w1 * 2;

      // Grounded, rock-steady camera (no tidal zoom swelling)
      const camZoom = st.isCallActive && st.emotion === 'listening' ? 1.012 : 1.0;

      st.px += (st.targetPx - st.px) * 0.08;
      st.py += (st.targetPy - st.py) * 0.08;

      const thinkGazeX = st.emotion === 'thinking' ? 0.36 : 0;
      const thinkGazeY = st.emotion === 'thinking' ? -0.32 : 0;
      const subtleGazeX = Math.sin(w1) * 0.14 + thinkGazeX;
      const subtleGazeY = Math.cos(w1) * 0.08 + thinkGazeY;
      const desiredGazeX =
        st.emotion === 'thinking'
          ? subtleGazeX
          : Math.abs(st.targetPx) > 0.05
            ? st.px
            : subtleGazeX;
      const desiredGazeY =
        st.emotion === 'thinking'
          ? subtleGazeY
          : Math.abs(st.targetPy) > 0.05
            ? st.py
            : subtleGazeY;
      st.gazeX += (desiredGazeX - st.gazeX) * 0.14;
      st.gazeY += (desiredGazeY - st.gazeY) * 0.14;

      st.speakingAmt += ((st.isSpeaking ? 1 : 0) - st.speakingAmt) * 0.25;
      st.pokeAmt *= 0.92;

      // Direct, honest audio/viseme sync (no artificial background flap overriding pauses!)
      const targetOpen = st.isSpeaking
        ? clamp01(st.targetViseme.open * (0.75 + 0.35 * st.speechEnergy))
        : 0;
      const targetWide = st.isSpeaking
        ? st.targetViseme.wide
        : st.emotion === 'happy' || st.emotion === 'excited' || st.emotion === 'warm'
          ? 0.65
          : 0.4;
      const targetRound = st.isSpeaking ? st.targetViseme.round : 0;

      st.mouthOpen += (targetOpen - st.mouthOpen) * 0.48;
      st.mouthWide += (targetWide - st.mouthWide) * 0.38;
      st.mouthRound += (targetRound - st.mouthRound) * 0.38;

      // Natural eye blinks every 3-5s
      let blinkAmount = 0;
      if (!reducedMotion) {
        if (elapsedMs >= st.nextBlinkAt && st.blinkStart === 0) {
          st.blinkStart = elapsedMs;
        }
        if (st.blinkStart > 0) {
          const dt = elapsedMs - st.blinkStart;
          const dur = 165;
          if (dt < dur) {
            blinkAmount = Math.sin((dt / dur) * Math.PI);
          } else {
            st.blinkStart = 0;
            if (!st.doubleBlinkPending && Math.random() < 0.2) {
              st.doubleBlinkPending = true;
              st.nextBlinkAt = elapsedMs + 145;
            } else {
              st.doubleBlinkPending = false;
              st.nextBlinkAt = elapsedMs + 3000 + Math.random() * 2000;
            }
          }
        }
      }
      if (st.emotion === 'calm') {
        blinkAmount = Math.max(blinkAmount, 0.24);
      } else if (st.emotion === 'happy' && st.pokeAmt > 0.35) {
        blinkAmount = Math.max(blinkAmount, 0.85 * st.pokeAmt);
      }

      const img = imgRef.current!;
      const imgW = img.naturalWidth || 422;
      const imgH = img.naturalHeight || 660;
      const isSceneWide = st.framing ? st.framing === 'scene' : imgW / imgH > 1.25;

      let drawW: number;
      let drawH: number;
      let centerX: number;
      let offsetY: number;

      if (isSceneWide) {
        const baseScale = Math.max(w / imgW, h / imgH);
        drawW = imgW * baseScale * camZoom;
        drawH = imgH * baseScale * camZoom;
        centerX = st.isFullscreen || st.isCallActive ? w * 0.5 : w >= 1280 ? w * 0.46 : w * 0.5;
        offsetY = (h - drawH) * 0.45;
      } else {
        const targetHeight = h * 0.98;
        const baseScale = Math.max(targetHeight / imgH, (w * 0.36) / imgW);
        drawW = imgW * baseScale * camZoom;
        drawH = imgH * baseScale * camZoom;
        centerX =
          st.isFullscreen || st.isCallActive
            ? w * 0.5
            : w >= 1280
              ? w * 0.39
              : w >= 768
                ? w * 0.56
                : w * 0.5;
        offsetY = Math.min(0, (h - drawH) * 0.25);
      }
      const offsetX = centerX - drawW * 0.5;

      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sCtx.clearRect(0, 0, w, h);

      const deformState: DeformState = {
        w1,
        w2,
        t,
        px: st.px,
        py: st.py,
        speakingAmt: st.speakingAmt,
        pokeAmt: st.pokeAmt,
        emotion: st.emotion,
        calibration: st.calibration,
        isSceneWide,
        offsetX,
        offsetY,
        drawW,
        drawH,
      };

      const verts: { x: number; y: number; sx: number; sy: number }[][] = [];
      for (let r = 0; r <= ROWS; r++) {
        const row: { x: number; y: number; sx: number; sy: number }[] = [];
        const v = r / ROWS;
        for (let c = 0; c <= COLS; c++) {
          const u = c / COLS;
          const p = deformUV(u, v, deformState);
          row.push({ x: p.x, y: p.y, sx: u * imgW, sy: v * imgH });
        }
        verts.push(row);
      }

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const v00 = verts[r][c];
          const v10 = verts[r][c + 1];
          const v01 = verts[r + 1][c];
          const v11 = verts[r + 1][c + 1];

          drawTexturedTriangle(
            sCtx,
            img,
            v00.sx,
            v00.sy,
            v10.sx,
            v10.sy,
            v11.sx,
            v11.sy,
            v00.x,
            v00.y,
            v10.x,
            v10.y,
            v11.x,
            v11.y
          );
          drawTexturedTriangle(
            sCtx,
            img,
            v00.sx,
            v00.sy,
            v11.sx,
            v11.sy,
            v01.sx,
            v01.sy,
            v00.x,
            v00.y,
            v11.x,
            v11.y,
            v01.x,
            v01.y
          );
        }
      }

      const normCal = normalizeCalibration(st.calibration);
      const { leftEye, rightEye, mouth } = normCal;
      const lEyePos = deformUV(leftEye.x / 100, leftEye.y / 100, deformState);
      const rEyePos = deformUV(rightEye.x / 100, rightEye.y / 100, deformState);
      const mouthPos = deformUV(mouth.x / 100, mouth.y / 100, deformState);
      const headTilt = Math.atan2(rEyePos.y - lEyePos.y, rEyePos.x - lEyePos.x);
      const eyeDistPx = Math.max(20, Math.hypot(rEyePos.x - lEyePos.x, rEyePos.y - lEyePos.y));
      const eyeScale = (eyeDistPx / 72) * normCal.eyeScale;
      const mouthScale = (eyeDistPx / 72) * normCal.mouthScale;
      const skin = skinToneRef.current;

      // Subtle living iris catchlight + gentle pupil shift
      if (blinkAmount < 0.5) {
        const sparkBoost = st.emotion === 'excited' || st.emotion === 'happy' ? 1.2 : 1.0;
        const glintAlpha = Math.min(0.7, (1 - blinkAmount * 1.8) * 0.45 * sparkBoost);
        const drawCatchlight = (ex: number, ey: number) => {
          const gx = ex + (-2.4 + st.gazeX * 3.4) * eyeScale;
          const gy = ey + (-2.2 + st.gazeY * 2.2) * eyeScale;
          const radius = 4.5 * eyeScale;
          const grad = sCtx.createRadialGradient(gx, gy, 0.2, gx, gy, radius);
          grad.addColorStop(0, `rgba(255, 255, 255, ${glintAlpha})`);
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          sCtx.fillStyle = grad;
          sCtx.beginPath();
          sCtx.arc(gx, gy, radius, 0, Math.PI * 2);
          sCtx.fill();
        };
        drawCatchlight(lEyePos.x, lEyePos.y);
        drawCatchlight(rEyePos.x, rEyePos.y);
      }

      // Expressive subtle cheek blush on warm, happy, excited, or empathetic
      if (
        st.emotion === 'happy' ||
        st.emotion === 'warm' ||
        st.emotion === 'excited' ||
        st.emotion === 'empathetic'
      ) {
        const blushStrength = st.emotion === 'excited' ? 0.2 : 0.14;
        const drawBlush = (bx: number, by: number) => {
          const rx = 16 * eyeScale;
          const ry = 8 * eyeScale;
          const grad = sCtx.createRadialGradient(bx, by, 1, bx, by, rx);
          grad.addColorStop(0, `rgba(244, 114, 140, ${blushStrength})`);
          grad.addColorStop(1, 'rgba(244, 114, 140, 0)');
          sCtx.fillStyle = grad;
          sCtx.beginPath();
          sCtx.ellipse(bx, by, rx, ry, headTilt, 0, Math.PI * 2);
          sCtx.fill();
        };
        drawBlush(lEyePos.x - 2 * eyeScale, lEyePos.y + 20 * eyeScale);
        drawBlush(rEyePos.x + 2 * eyeScale, rEyePos.y + 20 * eyeScale);
      }

      // Realistic upper-to-lower anime eyelid blink closing cleanly down over the iris
      if (blinkAmount > 0.025) {
        const drawEyelid = (ex: number, ey: number, eyeW: number) => {
          sCtx.save();
          sCtx.translate(ex, ey);
          sCtx.rotate(headTilt);

          const ew = eyeW * eyeScale;
          const eh = 13.5 * eyeScale;
          const lidBottom = -eh * 0.68 + blinkAmount * eh * 1.18;

          // Clip strictly to the eye window so eyelid cleanly covers lashes/iris
          sCtx.beginPath();
          sCtx.ellipse(0, 0, ew * 1.06, eh * 1.02, 0, 0, Math.PI * 2);
          sCtx.clip();

          // Soft skin-tone upper lid descending smoothly from top
          const lidGrad = sCtx.createLinearGradient(0, -eh, 0, lidBottom + 4 * eyeScale);
          lidGrad.addColorStop(0, `rgba(${skin.r}, ${skin.g}, ${skin.b}, 0.99)`);
          lidGrad.addColorStop(0.85, `rgba(${skin.r}, ${skin.g}, ${skin.b}, 0.98)`);
          lidGrad.addColorStop(1, `rgba(${skin.r}, ${skin.g}, ${skin.b}, 0.85)`);

          sCtx.fillStyle = lidGrad;
          sCtx.beginPath();
          sCtx.moveTo(-ew * 1.1, -eh * 1.2);
          sCtx.lineTo(ew * 1.1, -eh * 1.2);
          sCtx.lineTo(ew * 1.1, lidBottom);
          sCtx.quadraticCurveTo(0, lidBottom + 2.8 * blinkAmount * eyeScale, -ew * 1.1, lidBottom);
          sCtx.closePath();
          sCtx.fill();

          // Crisp anime upper eyelash curve sweeping down smoothly
          sCtx.strokeStyle = `rgba(38, 20, 30, ${Math.min(0.95, 0.45 + 0.55 * blinkAmount)})`;
          sCtx.lineWidth = Math.max(1.8, (2.2 + 0.6 * blinkAmount) * eyeScale);
          sCtx.lineCap = 'round';
          sCtx.beginPath();
          sCtx.moveTo(-ew * 0.92, lidBottom - 0.5 * eyeScale);
          sCtx.quadraticCurveTo(
            0,
            lidBottom + (3.8 * blinkAmount - 1.5 * (1 - blinkAmount)) * eyeScale,
            ew * 0.92,
            lidBottom - 0.3 * eyeScale
          );
          sCtx.stroke();
          sCtx.restore();
        };
        drawEyelid(lEyePos.x, lEyePos.y, 17.5);
        drawEyelid(rEyePos.x, rEyePos.y, 17);
      }

      // Precision audio/viseme-synced anime mouth renderer with clipped teeth & tongue
      if (st.mouthOpen > 0.035 && st.speakingAmt > 0.04) {
        const roundScale = 1 - st.mouthRound * 0.42;
        const wideBoost = 1 + st.mouthWide * 0.3;
        const openH = (1.4 + st.mouthOpen * 6.8) * mouthScale;
        const openW = (5.4 + st.mouthOpen * 2.5) * wideBoost * roundScale * mouthScale;
        const alpha = Math.min(1, st.speakingAmt * 1.18);

        sCtx.save();
        sCtx.translate(mouthPos.x, mouthPos.y);
        sCtx.rotate(headTilt);

        // Smooth skin patch erasing static closed-lip seam cleanly underneath open mouth
        const halo = sCtx.createRadialGradient(0, 0, openW * 0.35, 0, 0, openW * 1.55);
        halo.addColorStop(0, `rgba(${skin.r}, ${skin.g}, ${skin.b}, ${0.96 * alpha})`);
        halo.addColorStop(0.68, `rgba(${skin.r}, ${skin.g}, ${skin.b}, ${0.82 * alpha})`);
        halo.addColorStop(1, `rgba(${skin.r}, ${skin.g}, ${skin.b}, 0)`);
        sCtx.fillStyle = halo;
        sCtx.beginPath();
        sCtx.ellipse(0, 0, openW * 1.5, Math.max(openH * 1.35, 5.2 * eyeScale), 0, 0, Math.PI * 2);
        sCtx.fill();

        // Anime mouth cavity path
        const buildMouthPath = () => {
          sCtx.beginPath();
          sCtx.moveTo(-openW, -openH * 0.14);
          sCtx.quadraticCurveTo(0, -openH * 0.66, openW, -openH * 0.14);
          sCtx.quadraticCurveTo(openW * 0.85, openH * 0.88, 0, openH * 0.96);
          sCtx.quadraticCurveTo(-openW * 0.85, openH * 0.88, -openW, -openH * 0.14);
          sCtx.closePath();
        };

        sCtx.save();
        buildMouthPath();
        sCtx.fillStyle = `rgba(98, 30, 44, ${0.95 * alpha})`;
        sCtx.fill();
        sCtx.clip();

        // Subtle upper teeth band clipped inside mouth cavity
        if (st.mouthWide > 0.45 && openH > 2.2 * eyeScale) {
          sCtx.fillStyle = `rgba(255, 248, 249, ${0.86 * alpha})`;
          sCtx.fillRect(-openW, -openH * 0.72, openW * 2, openH * 0.56);
        }

        // Soft rose tongue clipped smoothly inside lower mouth
        if (openH > 2.8 * eyeScale) {
          sCtx.fillStyle = `rgba(222, 114, 128, ${0.85 * alpha})`;
          sCtx.beginPath();
          sCtx.ellipse(0, openH * 0.62, openW * 0.72, openH * 0.52, 0, 0, Math.PI * 2);
          sCtx.fill();
        }
        sCtx.restore();

        // Crisp upper lip shadow contour + delicate lower lip shadow
        sCtx.strokeStyle = `rgba(90, 32, 42, ${0.9 * alpha})`;
        sCtx.lineWidth = Math.max(1.2, 1.45 * eyeScale);
        sCtx.lineCap = 'round';
        sCtx.beginPath();
        sCtx.moveTo(-openW * 0.98, -openH * 0.12);
        sCtx.quadraticCurveTo(0, -openH * 0.66, openW * 0.98, -openH * 0.12);
        sCtx.stroke();

        sCtx.strokeStyle = `rgba(170, 95, 102, ${0.42 * alpha})`;
        sCtx.lineWidth = Math.max(1, 1.1 * eyeScale);
        sCtx.beginPath();
        sCtx.moveTo(-openW * 0.48, openH * 1.08);
        sCtx.quadraticCurveTo(0, openH * 1.24, openW * 0.48, openH * 1.08);
        sCtx.stroke();

        sCtx.restore();
      }

      // Edge blending
      sCtx.save();
      sCtx.globalCompositeOperation = 'destination-in';

      if (!st.isCutout && !isSceneWide) {
        const leftEdgePx = Math.max(0, offsetX);
        const rightEdgePx = Math.min(w, offsetX + drawW);
        const span = Math.max(1, rightEdgePx - leftEdgePx);
        const featherW = Math.min(120, span * 0.2);

        const hMask = sCtx.createLinearGradient(leftEdgePx, 0, rightEdgePx, 0);
        hMask.addColorStop(0, 'rgba(0,0,0,0)');
        hMask.addColorStop(clamp01(featherW / span), 'rgba(0,0,0,1)');
        hMask.addColorStop(clamp01(1 - featherW / span), 'rgba(0,0,0,1)');
        hMask.addColorStop(1, 'rgba(0,0,0,0)');
        sCtx.fillStyle = hMask;
        sCtx.fillRect(0, 0, w, h);
      }

      const vMask = sCtx.createLinearGradient(0, offsetY, 0, offsetY + drawH);
      vMask.addColorStop(0, st.isCutout ? 'rgba(0,0,0,1)' : 'rgba(0,0,0,0.94)');
      vMask.addColorStop(0.08, 'rgba(0,0,0,1)');
      vMask.addColorStop(0.86, 'rgba(0,0,0,1)');
      vMask.addColorStop(1, st.isCutout ? 'rgba(0,0,0,0.06)' : 'rgba(0,0,0,0)');
      sCtx.fillStyle = vMask;
      sCtx.fillRect(0, 0, w, h);
      sCtx.restore();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(scratch, 0, 0, w, h);

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [imgReady, viewport]);

  const handleClick = () => {
    stateRef.current.pokeAmt = 1;
    stateRef.current.blinkStart = performance.now();
    onPoke();
  };

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      className={`fixed inset-0 z-[2] overflow-hidden select-none transition-opacity duration-300 ${
        dimmed ? 'opacity-25 pointer-events-none' : 'opacity-100 cursor-pointer'
      }`}
      aria-label={`Interact with ${character.name}`}
    >
      {!imgReady && (
        <img
          src={character.imageUrl}
          alt={character.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain object-center opacity-80"
        />
      )}
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
