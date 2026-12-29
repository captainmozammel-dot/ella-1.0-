import type { CharacterCalibration } from '../types';

export interface SkinTone {
  r: number;
  g: number;
  b: number;
}

export interface NormalizedCalibration {
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  mouth: { x: number; y: number };
  hand: { x: number; y: number };
  eyeScale: number;
  mouthScale: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Guarantees viewer-left eye <= viewer-right eye (so headTilt never flips 180 deg upside down)
 * and clamps all calibration anchors safely inside 2..98%.
 */
export function normalizeCalibration(cal: CharacterCalibration): NormalizedCalibration {
  const e1 = { x: clamp(cal.leftEye?.x ?? 42, 2, 98), y: clamp(cal.leftEye?.y ?? 38, 2, 98) };
  const e2 = { x: clamp(cal.rightEye?.x ?? 58, 2, 98), y: clamp(cal.rightEye?.y ?? 38, 2, 98) };
  const [leftEye, rightEye] = e1.x <= e2.x ? [e1, e2] : [e2, e1];

  return {
    leftEye,
    rightEye,
    mouth: {
      x: clamp(cal.mouth?.x ?? (leftEye.x + rightEye.x) * 0.5, 2, 98),
      y: clamp(cal.mouth?.y ?? Math.max(leftEye.y, rightEye.y) + 10, 2, 98),
    },
    hand: {
      x: clamp(cal.hand?.x ?? 60, 2, 98),
      y: clamp(cal.hand?.y ?? 60, 2, 98),
    },
    eyeScale: clamp(cal.eyeScale ?? 1.0, 0.55, 1.65),
    mouthScale: clamp(cal.mouthScale ?? 1.0, 0.6, 1.6),
  };
}

/**
 * Samples the character's true cheek/chin skin tone below the eyes (avoiding dark hair bangs
 * across the nose bridge/forehead) so eyelids and mouth edges blend seamlessly on any art style.
 */
export function sampleCharacterSkinTone(
  img: HTMLImageElement,
  cal: CharacterCalibration
): SkinTone {
  const norm = normalizeCalibration(cal);
  try {
    const c = document.createElement('canvas');
    const w = 140;
    const h = 140;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return { r: 246, g: 222, b: 214 };
    ctx.drawImage(img, 0, 0, w, h);

    const eyeSpan = Math.max(4, Math.hypot(norm.rightEye.x - norm.leftEye.x, norm.rightEye.y - norm.leftEye.y));
    const cheekDrop = Math.max(3, Math.min(eyeSpan * 0.42, (norm.mouth.y - (norm.leftEye.y + norm.rightEye.y) * 0.5) * 0.55));
    const sampleCoords = [
      { x: norm.leftEye.x - eyeSpan * 0.08, y: norm.leftEye.y + cheekDrop },
      { x: norm.rightEye.x + eyeSpan * 0.08, y: norm.rightEye.y + cheekDrop },
      { x: norm.mouth.x, y: Math.min(96, norm.mouth.y + cheekDrop * 0.7) },
    ];

    const candidates: Array<SkinTone & { luma: number }> = [];
    for (const pt of sampleCoords) {
      const sx = Math.round((clamp(pt.x, 2, 98) / 100) * w);
      const sy = Math.round((clamp(pt.y, 2, 98) / 100) * h);
      const data = ctx.getImageData(Math.max(0, sx - 2), Math.max(0, sy - 2), 5, 5).data;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 200) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        // Reject dark hair/outlines and pure-white background bleed when picking skin tone
        if (luma >= 120 && luma <= 251 && r >= b - 12) {
          candidates.push({ r, g, b, luma });
        }
      }
    }

    if (candidates.length > 0) {
      // Pick median-bright warm skin cluster
      candidates.sort((a, b) => a.luma - b.luma);
      const mid = candidates.slice(Math.floor(candidates.length * 0.35), Math.ceil(candidates.length * 0.75));
      const pool = mid.length > 0 ? mid : candidates;
      const sum = pool.reduce(
        (acc, p) => ({ r: acc.r + p.r, g: acc.g + p.g, b: acc.b + p.b }),
        { r: 0, g: 0, b: 0 }
      );
      return {
        r: Math.round(sum.r / pool.length),
        g: Math.round(sum.g / pool.length),
        b: Math.round(sum.b / pool.length),
      };
    }
  } catch {
    // ignore tainted canvas
  }
  return { r: 246, g: 222, b: 214 };
}
