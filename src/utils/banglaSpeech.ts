import type { EllaConfig, VisemeState } from '../types';
import { checkServerHealth } from './aiClient';
import { OFFLINE_ONLY, isNativeApp } from '../config/appMode';
import { speakOnDevice, stopNativeSpeech } from './nativeSpeech';
import { analyzeAudioSpectrumToViseme, analyzeCharViseme } from './emotionAndLipSync';
import { containsBangla } from './sanitize';

let sharedAudioCtx: AudioContext | null = null;
let sharedAnalyser: AnalyserNode | null = null;
let activePulseTimer: number | null = null;
let activeFallbackTimer: number | null = null;
let activeRafId: number | null = null;
let activeSources: AudioBufferSourceNode[] = [];
let activeFetchControllers: AbortController[] = [];
let speechRunToken = 0;

function ensureAudioContext(): { ctx: AudioContext; analyser: AnalyserNode } {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
    sharedAnalyser = sharedAudioCtx.createAnalyser();
    sharedAnalyser.fftSize = 128;
    sharedAnalyser.smoothingTimeConstant = 0.5;
    sharedAnalyser.connect(sharedAudioCtx.destination);
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return { ctx: sharedAudioCtx, analyser: sharedAnalyser! };
}

/**
 * Resumes shared Web Audio context on user gesture so progressive TTS starts with 0ms warm-up lag.
 */
export function prewarmAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    ensureAudioContext();
  } catch {
    // ignore audio warm-up failure
  }
}

export function stopSpeaking(): void {
  speechRunToken += 1;
  stopNativeSpeech();
  for (const ctrl of activeFetchControllers) {
    try {
      ctrl.abort();
    } catch {
      // ignore
    }
  }
  activeFetchControllers = [];

  for (const src of activeSources) {
    try {
      src.onended = null;
      src.stop();
      src.disconnect();
    } catch {
      // ignore
    }
  }
  activeSources = [];

  if (activeFallbackTimer !== null) {
    window.clearTimeout(activeFallbackTimer);
    activeFallbackTimer = null;
  }
  if (activePulseTimer !== null) {
    window.clearInterval(activePulseTimer);
    activePulseTimer = null;
  }
  if (activeRafId !== null) {
    window.cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/**
 * Scores available browser SpeechSynthesis voices so natural Dhaka bn-BD voices win when offline.
 */
export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  isBangla: boolean,
  preferredName?: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) {
      if (!isBangla || exact.lang.toLowerCase().startsWith('bn')) {
        return exact;
      }
    }
  }

  if (isBangla) {
    const bnVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('bn'));
    if (bnVoices.length > 0) {
      const scored = bnVoices
        .map((v) => {
          const name = v.name.toLowerCase();
          const lang = v.lang.toLowerCase();
          let score = 0;
          if (lang === 'bn-bd') score += 45;
          else if (lang.startsWith('bn')) score += 20;

          if (name.includes('natural') || name.includes('neural') || name.includes('online')) score += 35;
          if (name.includes('nabila') || name.includes('tanisha') || name.includes('female')) score += 35;
          if (name.includes('google')) score += 25;
          if (name.includes('pradeep') || name.includes('bashkar') || name.includes('male')) score -= 45;
          if (name.includes('espeak') || name.includes('mbrola')) score -= 30;
          return { v, score };
        })
        .sort((a, b) => b.score - a.score);
      return scored[0].v;
    }
  } else {
    const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    if (enVoices.length > 0) {
      const scored = enVoices
        .map((v) => {
          const name = v.name.toLowerCase();
          let score = 0;
          if (name.includes('natural') || name.includes('neural')) score += 30;
          if (
            name.includes('aria') ||
            name.includes('jenny') ||
            name.includes('samantha') ||
            name.includes('zira') ||
            name.includes('emma') ||
            name.includes('ava') ||
            name.includes('female')
          ) {
            score += 40;
          }
          if (name.includes('google')) score += 20;
          if (
            name.includes('david') ||
            name.includes('mark') ||
            name.includes('daniel') ||
            name.includes('alex') ||
            name.includes('guy') ||
            name.includes('george') ||
            name.includes('ryan') ||
            /\bmale\b/.test(name)
          ) {
            score -= 45;
          }
          if (name.includes('espeak')) score -= 25;
          return { v, score };
        })
        .sort((a, b) => b.score - a.score);
      return scored[0].v;
    }
  }

  return voices[0] || null;
}

export function cleanSpeechText(raw: string): string {
  return raw
    .replace(/^\s*\[[a-zA-Z_-]+\]\s*/, '')
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[•·♡♥]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitSpeechClauses(text: string): string[] {
  const cleaned = cleanSpeechText(text);
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[।?!.])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [cleaned];
}

export interface SpeechCallbacks {
  onStart: () => void;
  onPulse?: (energy: number) => void;
  onViseme?: (viseme: VisemeState, energy: number) => void;
  onEnd: () => void;
  onUnavailable?: () => void;
}

export interface SpeechStreamSession {
  enqueueSentence: (sentence: string) => void;
  finish: () => void;
}

/**
 * Creates a progressive sentence-pipelined speech session.
 * Streams 24kHz PCM chunks from `/api/tts` (Gemini 3.8 Flash Lite TTS with authentic Dhaka Bangla)
 * and schedules AudioBufferSourceNodes back-to-back with true 60fps AnalyserNode lip-sync.
 * Falls back cleanly to browser speechSynthesis if server TTS is unavailable.
 */
export function createSpeechStreamSession(
  config: EllaConfig,
  callbacks: SpeechCallbacks
): SpeechStreamSession {
  stopSpeaking();
  const token = speechRunToken;

  let started = false;
  let streamEnded = false;
  let pendingQueue: Promise<void> = Promise.resolve();
  let nextPlayTime = 0;
  let inFlightCount = 0;
  let allQueuedText: string[] = [];
  let serverFailed = false;

  const ensureStarted = () => {
    if (started || token !== speechRunToken) return;
    started = true;
    callbacks.onStart();

    try {
      const { analyser } = ensureAudioContext();
      const bins = new Uint8Array(analyser.frequencyBinCount);
      const pump = () => {
        if (token !== speechRunToken) return;
        analyser.getByteFrequencyData(bins);
        const { energy, viseme } = analyzeAudioSpectrumToViseme(bins);
        callbacks.onPulse?.(energy);
        callbacks.onViseme?.(viseme, energy);
        activeRafId = window.requestAnimationFrame(pump);
      };
      activeRafId = window.requestAnimationFrame(pump);
    } catch {
      // ignore analyser failure
    }
  };

  const maybeComplete = () => {
    if (token !== speechRunToken) return;
    if (!streamEnded || inFlightCount > 0) return;

    try {
      const { ctx } = ensureAudioContext();
      const remainingMs = Math.max(0, (nextPlayTime - ctx.currentTime) * 1000);
      activeFallbackTimer = window.setTimeout(() => {
        if (token !== speechRunToken) return;
        if (activeRafId !== null) {
          window.cancelAnimationFrame(activeRafId);
          activeRafId = null;
        }
        callbacks.onViseme?.({ open: 0, wide: 0.35, round: 0 }, 0);
        callbacks.onEnd();
      }, remainingMs + 45);
    } catch {
      callbacks.onViseme?.({ open: 0, wide: 0.35, round: 0 }, 0);
      callbacks.onEnd();
    }
  };

  const synthesizeAndScheduleSentence = async (sentence: string) => {
    const clean = cleanSpeechText(sentence);
    if (!clean || token !== speechRunToken || serverFailed) return;

    const ready = await checkServerHealth();
    if (!ready) {
      serverFailed = true;
      return;
    }

    const ctrl = new AbortController();
    activeFetchControllers.push(ctrl);

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          voiceName: config.neuralVoice || 'Leda',
          language: config.language,
        }),
        signal: ctrl.signal,
      });

      if (!res.ok || !res.body) {
        serverFailed = true;
        return;
      }

      const { ctx, analyser } = ensureAudioContext();

      const isBn = containsBangla(clean);
      const playbackRate = isBn
        ? Math.max(0.8, Math.min(1.22, config.banglaVoiceRate || 0.92))
        : Math.max(0.8, Math.min(1.25, config.voiceRate || 0.95));
      const pitchVal = Math.max(0.75, Math.min(1.45, config.voicePitch || 1.14));
      const detuneCents = Math.max(-260, Math.min(280, Math.round((pitchVal - 1.0) * 900)));
      const effectiveRate = playbackRate * Math.pow(2, detuneCents / 1200);

      const reader = res.body.getReader();
      let leftoverByte: number | null = null;
      let receivedBytes = 0;

      while (token === speechRunToken) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.length === 0) continue;

        let chunk = value;
        if (leftoverByte !== null) {
          const combined = new Uint8Array(value.length + 1);
          combined[0] = leftoverByte;
          combined.set(value, 1);
          chunk = combined;
          leftoverByte = null;
        }
        if (chunk.length % 2 === 1) {
          leftoverByte = chunk[chunk.length - 1];
          chunk = chunk.subarray(0, chunk.length - 1);
        }
        if (chunk.length < 2) continue;

        if (receivedBytes === 0) {
          ensureStarted();
        }
        receivedBytes += chunk.length;

        const sampleCount = chunk.length / 2;
        const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
        const floatSamples = new Float32Array(sampleCount);
        for (let i = 0; i < sampleCount; i++) {
          floatSamples[i] = view.getInt16(i * 2, true) / 32768;
        }

        const audioBuf = ctx.createBuffer(1, sampleCount, 24000);
        audioBuf.copyToChannel(floatSamples, 0);

        const src = ctx.createBufferSource();
        src.buffer = audioBuf;
        src.playbackRate.value = playbackRate;
        if (src.detune) {
          src.detune.value = detuneCents;
        }
        src.connect(analyser);

        const startAt = Math.max(ctx.currentTime + 0.015, nextPlayTime);
        src.start(startAt);
        nextPlayTime = startAt + audioBuf.duration / effectiveRate;
        activeSources.push(src);
        src.onended = () => {
          activeSources = activeSources.filter((s) => s !== src);
        };
      }

      if (receivedBytes === 0 && !started) {
        serverFailed = true;
      }
    } catch {
      if (token === speechRunToken && !ctrl.signal.aborted && !started) {
        serverFailed = true;
      }
    } finally {
      activeFetchControllers = activeFetchControllers.filter((c) => c !== ctrl);
    }
  };

  return {
    enqueueSentence(sentence: string) {
      const clean = cleanSpeechText(sentence);
      if (!clean || token !== speechRunToken) return;
      allQueuedText.push(clean);
      inFlightCount += 1;

      // Kick off fetch immediately in parallel, serialize audio scheduling in arrival order
      const fetchAndWait = synthesizeAndScheduleSentence(clean);
      pendingQueue = pendingQueue
        .then(() => fetchAndWait)
        .finally(() => {
          inFlightCount -= 1;
          if (serverFailed && !started && streamEnded && inFlightCount === 0) {
            const joined = allQueuedText.join(' ');
            runSpeechSynthesisFallback(splitSpeechClauses(joined), joined, config, token, callbacks);
          } else {
            maybeComplete();
          }
        });
    },

    finish() {
      streamEnded = true;
      if (token !== speechRunToken) return;
      if (allQueuedText.length === 0) {
        callbacks.onEnd();
        return;
      }
      if (serverFailed && !started && inFlightCount === 0) {
        const joined = allQueuedText.join(' ');
        runSpeechSynthesisFallback(splitSpeechClauses(joined), joined, config, token, callbacks);
      } else {
        maybeComplete();
      }
    },
  };
}

export function speakWithNaturalBangla(
  rawText: string,
  config: EllaConfig,
  callbacks: SpeechCallbacks
): void {
  if (OFFLINE_ONLY && isNativeApp()) {
    const clean = cleanSpeechText(rawText);
    if (!clean) return;
    void speakOnDevice(clean, config.language, {
      onStart: callbacks.onStart,
      onPulse: callbacks.onPulse,
      onViseme: callbacks.onViseme,
    }).then((ok) => {
      if (ok) callbacks.onEnd();
      else callbacks.onUnavailable?.();
    });
    return;
  }
  const clauses = splitSpeechClauses(rawText);
  if (clauses.length === 0) return;

  const session = createSpeechStreamSession(config, callbacks);
  // Group short adjacent clauses so fewer HTTP requests are made for standalone readbacks
  const combined = cleanSpeechText(rawText);
  if (combined.length <= 260) {
    session.enqueueSentence(combined);
  } else {
    for (const c of clauses) {
      session.enqueueSentence(c);
    }
  }
  session.finish();
}

function runSpeechSynthesisFallback(
  clauses: string[],
  fullClean: string,
  config: EllaConfig,
  token: number,
  callbacks: SpeechCallbacks
): void {
  if (token !== speechRunToken || clauses.length === 0) return;

  const rateAvg = containsBangla(fullClean) ? config.banglaVoiceRate || 0.96 : config.voiceRate || 1.0;
  const msPerChar = Math.round(74 / Math.max(0.7, Math.min(1.4, rateAvg)));
  const wordCount = Math.max(2, fullClean.split(/\s+/).length);
  const approxDurationMs = Math.min(16000, Math.max(1200, Math.round((wordCount * 350) / rateAvg)));

  let ended = false;
  let realTtsStarted = false;
  let speakingActive = false;
  let charCursor = 0;
  let lastBoundaryAt = 0;

  const finish = () => {
    if (ended || token !== speechRunToken) return;
    ended = true;
    stopSpeaking();
    callbacks.onViseme?.({ open: 0, wide: 0.35, round: 0 }, 0);
    callbacks.onEnd();
  };

  callbacks.onStart();

  const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const voices = hasSpeech ? window.speechSynthesis.getVoices() : [];
  if (!hasSpeech || voices.length === 0) {
    speakingActive = true;
  }

  activePulseTimer = window.setInterval(() => {
    if (ended || token !== speechRunToken) return;
    if (!speakingActive) {
      callbacks.onViseme?.({ open: 0, wide: 0.35, round: 0 }, 0);
      return;
    }

    const now = performance.now();
    if (now - lastBoundaryAt > 110) {
      charCursor += 1;
    }

    const ch = fullClean[charCursor % fullClean.length] || ' ';
    const viseme = analyzeCharViseme(ch);
    const isPause = /[\s.,!?;:।\-—]/.test(ch);
    const energy = isPause ? 0.05 : Math.min(1, viseme.open * 0.88 + 0.12);
    callbacks.onPulse?.(energy);
    callbacks.onViseme?.(isPause ? { open: 0.04, wide: 0.35, round: 0 } : viseme, energy);
  }, msPerChar);

  if (!hasSpeech) {
    callbacks.onUnavailable?.();
    activeFallbackTimer = window.setTimeout(finish, approxDurationMs);
    return;
  }

  window.speechSynthesis.cancel();

  let clauseOffset = 0;
  clauses.forEach((clause, index) => {
    const startOffset = clauseOffset;
    clauseOffset += clause.length + 1;
    const isBn = containsBangla(clause);
    const utter = new SpeechSynthesisUtterance(clause);
    const chosen = pickBestVoice(
      voices,
      isBn,
      isBn ? config.banglaVoiceName : config.voiceName
    );

    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang;
    } else {
      utter.lang = isBn ? 'bn-BD' : 'en-US';
    }

    utter.rate = isBn
      ? Math.max(0.75, Math.min(1.25, config.banglaVoiceRate || 0.92))
      : config.voiceRate || 0.95;
    utter.pitch = Math.max(0.9, Math.min(1.45, (config.voicePitch || 1.14) * (isBn ? 1.04 : 1.06)));

    utter.onstart = () => {
      if (token !== speechRunToken) return;
      realTtsStarted = true;
      speakingActive = true;
      charCursor = startOffset;
      lastBoundaryAt = performance.now();
      if (activeFallbackTimer !== null) {
        window.clearTimeout(activeFallbackTimer);
        activeFallbackTimer = window.setTimeout(finish, approxDurationMs + 3000);
      }
    };

    utter.onboundary = (event) => {
      if (ended || token !== speechRunToken) return;
      speakingActive = true;
      lastBoundaryAt = performance.now();
      if (typeof event.charIndex === 'number') {
        charCursor = startOffset + event.charIndex;
      }
      const ch = clause[event.charIndex || 0] || 'a';
      const v = analyzeCharViseme(ch);
      const energy = Math.min(1, 0.45 + v.open * 0.55);
      callbacks.onPulse?.(energy);
      callbacks.onViseme?.(v, energy);
    };

    if (index < clauses.length - 1) {
      utter.onend = () => {
        speakingActive = false;
        callbacks.onViseme?.({ open: 0, wide: 0.35, round: 0 }, 0);
      };
    } else {
      utter.onend = () => finish();
      utter.onerror = () => {
        if (!realTtsStarted) return;
        finish();
      };
    }

    window.speechSynthesis.speak(utter);
  });

  window.setTimeout(() => {
    if (!ended && token === speechRunToken && !realTtsStarted) {
      speakingActive = true;
    }
  }, 250);

  activeFallbackTimer = window.setTimeout(
    finish,
    approxDurationMs + (voices.length === 0 ? 0 : 2500)
  );
}
