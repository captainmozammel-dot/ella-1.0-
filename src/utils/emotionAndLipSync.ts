import type { EmotionTag, VisemeState } from '../types';

/**
 * Real-time English + Bangla sentiment & intent emotion recognizer
 * so Ella reacts expressively the moment Kaysin speaks or sends a message.
 */
export function detectUserEmotion(text: string): EmotionTag {
  const raw = text.trim();
  if (!raw) return 'listening';
  const lower = raw.toLowerCase();

  // Warm / affectionate greetings (EN + BN)
  if (
    /\b(hello|hi|hey|good morning|good evening|good night|love you|sweet)\b/.test(lower) ||
    /(হ্যালো|হাই|সালাম|কেমন আছো|ভালোবাসি|গুড মর্নিং)/.test(raw)
  ) {
    return 'warm';
  }

  // Excited / celebratory / gratitude
  if (
    /\b(awesome|amazing|wow|yay|perfect|excellent|thank you|thanks|cool|great)\b/.test(lower) ||
    /(দারুণ|চমৎকার|ধন্যবাদ|খুশি|জোস|অসাধারণ|সুন্দর)/.test(raw) ||
    raw.includes('!')
  ) {
    return 'excited';
  }

  // Frustrated / sad / tired / problem -> Ella shows empathetic expression
  if (
    /\b(sad|tired|exhausted|stressed|broken|error|failed|stuck|frustrated|hurt|sorry|bad)\b/.test(lower) ||
    /(কষ্ট|ক্লান্ত|মন খারাপ|সমস্যা|ভুল|পারছি না|হচ্ছে না|বিরক্ত|খারাপ)/.test(raw)
  ) {
    return 'empathetic';
  }

  // Curious / questioning
  if (
    raw.includes('?') ||
    raw.includes('কী') ||
    raw.includes('কেন') ||
    raw.includes('কিভাবে') ||
    /\b(how|why|what|when|where|who|which|explain|check|weather|news)\b/.test(lower)
  ) {
    return 'curious';
  }

  // Calm / relaxing
  if (
    /\b(relax|calm|sleep|quiet|peace|meditate|chill)\b/.test(lower) ||
    /(শান্ত|ঘুম|বিশ্রাম)/.test(raw)
  ) {
    return 'calm';
  }

  return 'happy';
}

export function inferReplyEmotion(text: string, tagged: EmotionTag): EmotionTag {
  if (tagged !== 'neutral') return tagged;
  const detected = detectUserEmotion(text);
  return detected === 'listening' ? 'warm' : detected;
}

/**
 * Maps English & Bangla graphemes/vowels into 3D-style mouth visemes
 * ({ open, wide, round }) for natural speech lip synchronization.
 */
export function analyzeCharViseme(char: string): VisemeState {
  if (!char || /[\s.,!?;:।\-—]/.test(char)) {
    return { open: 0.04, wide: 0.25, round: 0 };
  }

  const c = char.toLowerCase();

  // Wide open /A/ vowel
  if (c === 'a' || c === 'আ' || c === 'া' || c === 'অ') {
    return { open: 0.88, wide: 0.48, round: 0.12 };
  }

  // Wide spread /E, I/ vowels
  if (
    c === 'e' ||
    c === 'i' ||
    c === 'y' ||
    c === 'ই' ||
    c === 'ঈ' ||
    c === 'এ' ||
    c === 'ৈ' ||
    c === 'ি' ||
    c === 'ী' ||
    c === 'ে'
  ) {
    return { open: 0.52, wide: 0.88, round: 0.04 };
  }

  // Rounded /O, U/ vowels
  if (
    c === 'o' ||
    c === 'u' ||
    c === 'w' ||
    c === 'ও' ||
    c === 'উ' ||
    c === 'ঊ' ||
    c === 'ু' ||
    c === 'ূ' ||
    c === 'ো' ||
    c === 'ৌ'
  ) {
    return { open: 0.68, wide: 0.14, round: 0.9 };
  }

  // Bilabial stops (lips press together briefly then release)
  if ('mbp'.includes(c) || 'মবপভফ'.includes(c)) {
    return { open: 0.1, wide: 0.35, round: 0.08 };
  }

  // Fricatives / dental / consonants
  if ('fvsz'.includes(c) || 'শষসহ'.includes(c)) {
    return { open: 0.34, wide: 0.64, round: 0.14 };
  }

  // General active consonant articulation
  return { open: 0.44, wide: 0.52, round: 0.22 };
}

/**
 * Converts live Web Audio AnalyserNode frequency bins into speech energy and a smooth viseme shape.
 */
export function analyzeAudioSpectrumToViseme(bins: Uint8Array): {
  energy: number;
  viseme: VisemeState;
} {
  if (!bins.length) {
    return { energy: 0, viseme: { open: 0, wide: 0.3, round: 0 } };
  }

  const len = bins.length;
  const lowEnd = Math.max(2, Math.floor(len * 0.14));
  const midEnd = Math.max(lowEnd + 2, Math.floor(len * 0.45));

  let lowSum = 0;
  let midSum = 0;
  let highSum = 0;

  for (let i = 0; i < len; i++) {
    const val = bins[i] / 255;
    if (i < lowEnd) lowSum += val;
    else if (i < midEnd) midSum += val;
    else highSum += val;
  }

  const lowAvg = lowSum / lowEnd;
  const midAvg = midSum / Math.max(1, midEnd - lowEnd);
  const highAvg = highSum / Math.max(1, len - midEnd);

  const rawEnergy = Math.min(1, (lowAvg * 0.45 + midAvg * 0.55) * 1.65);
  const open = Math.min(1, rawEnergy * 1.1);
  const wide = Math.min(1, 0.28 + highAvg * 1.35 + (midAvg > lowAvg ? 0.22 : 0));
  const round = Math.min(1, Math.max(0, lowAvg * 1.15 - highAvg * 0.5));

  return {
    energy: rawEnergy,
    viseme: { open, wide, round },
  };
}
