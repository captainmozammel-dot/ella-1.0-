import { detectUserEmotion } from './emotionAndLipSync';
import { OFFLINE_ONLY } from '../config/appMode';
import { startOnDeviceListener } from './nativeSpeech';
import type { EmotionTag } from '../types';

export interface VoiceListenerOptions {
  language: 'auto' | 'en' | 'bn';
  continuous: boolean;
  preferServerTranscribe: boolean;
  isAssistantSpeaking?: () => boolean;
  onLevels?: (levels: number[]) => void;
  onSpeechStart?: () => void;
  onInterim?: (text: string, emotion: EmotionTag) => void;
  onFinal: (text: string, emotion: EmotionTag) => void;
  onError?: (message: string) => void;
  onStateChange?: (state: 'live' | 'fallback') => void;
}

export interface VoiceListenerHandle {
  stop: () => void;
}

/**
 * Encodes captured microphone chunks into 16kHz mono 16-bit WAV with automatic soft peak
 * normalization so quiet desktop/laptop microphones remain crisp and accurate for STT.
 */
function encodeWav16kMono(chunks: Float32Array[], sourceSampleRate: number): string {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;
  if (totalSamples === 0) return '';

  const ratio = Math.max(1, sourceSampleRate / 16000);
  const outLength = Math.max(1, Math.floor(totalSamples / ratio));
  const pcm = new Int16Array(outLength);

  const merged = new Float32Array(totalSamples);
  let offset = 0;
  let peak = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    for (let i = 0; i < c.length; i++) {
      const a = Math.abs(c[i]);
      if (a > peak) peak = a;
    }
    offset += c.length;
  }

  // Soft auto-gain up to 10x so quiet mics don't vanish before STT
  const gain = peak > 0.004 && peak < 0.5 ? Math.min(10, 0.7 / peak) : 1.0;

  for (let i = 0; i < outLength; i++) {
    const srcIdx = Math.min(totalSamples - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, merged[srcIdx] * gain));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }

  const wavBuffer = new ArrayBuffer(44 + pcm.byteLength);
  const view = new DataView(wavBuffer);
  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.byteLength, true);

  new Uint8Array(wavBuffer, 44).set(new Uint8Array(pcm.buffer));

  const bytes = new Uint8Array(wavBuffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/**
 * Hybrid adaptive Voice Activity Detection + peak-normalized 16kHz WAV STT (`/api/transcribe`)
 * paired with parallel live Web Speech interim captions & safety fallback so user speech is never dropped.
 */
export function startVoiceListener(options: VoiceListenerOptions): VoiceListenerHandle {
  // Phone build: no /api/transcribe server, use on-device speech recognition.
  if (OFFLINE_ONLY) return startOnDeviceListener(options);
  const {
    language,
    continuous,
    preferServerTranscribe,
    isAssistantSpeaking,
    onLevels,
    onSpeechStart,
    onInterim,
    onFinal,
    onError,
    onStateChange,
  } = options;

  let disposed = false;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let rafId: number | null = null;
  let speechRec: any = null;
  let fastCommitTimer: number | null = null;
  let latestBrowserTranscript = '';
  let lastFinalCommittedAt = 0;

  const stop = () => {
    disposed = true;
    if (fastCommitTimer !== null) {
      window.clearTimeout(fastCommitTimer);
      fastCommitTimer = null;
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (processor) {
      try {
        processor.disconnect();
      } catch {
        // ignore
      }
      processor = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
    }
    if (speechRec) {
      try {
        speechRec.stop();
      } catch {
        // ignore
      }
      speechRec = null;
    }
  };

  const SpeechRec =
    typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;

  const commitFinal = (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || disposed) return;
    const now = performance.now();
    // Prevent duplicate double-commit from parallel browser + server paths
    if (now - lastFinalCommittedAt < 800) return;
    lastFinalCommittedAt = now;
    latestBrowserTranscript = '';
    onFinal(cleaned, detectUserEmotion(cleaned));
    if (!continuous) {
      stop();
    }
  };

  const startParallelBrowserCaptions = (standalone: boolean) => {
    if (!SpeechRec || disposed) return;
    try {
      const rec = new SpeechRec();
      speechRec = rec;
      rec.lang = language === 'bn' ? 'bn-BD' : 'en-US';
      rec.continuous = continuous;
      rec.interimResults = true;

      let latestInterim = '';

      rec.onresult = (event: any) => {
        if (disposed) return;
        let interim = '';
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalChunk += piece + ' ';
          } else {
            interim += piece;
          }
        }

        const liveText = (finalChunk || interim).trim();
        if (liveText) {
          latestBrowserTranscript = liveText;
          latestInterim = liveText;
          onSpeechStart?.();
          onInterim?.(liveText, detectUserEmotion(liveText));

          if (standalone) {
            if (fastCommitTimer !== null) window.clearTimeout(fastCommitTimer);
            fastCommitTimer = window.setTimeout(() => {
              if (latestInterim) commitFinal(latestInterim);
            }, 420);
          }
        }

        if (standalone && finalChunk.trim()) {
          if (fastCommitTimer !== null) window.clearTimeout(fastCommitTimer);
          commitFinal(finalChunk);
        }
      };

      rec.onerror = () => {
        if (standalone && !disposed && !continuous) {
          onError?.('Speech recognition stopped. Try again or check mic permission.');
          stop();
        }
      };

      rec.onend = () => {
        if (!disposed && continuous) {
          try {
            rec.start();
          } catch {
            // ignore
          }
        }
      };

      rec.start();
    } catch {
      // ignore if browser blocks second recognizer
    }
  };

  const useServerVad = preferServerTranscribe || !SpeechRec;

  if (useServerVad) {
    // Run browser SpeechRecognition in parallel as live captions + zero-loss backup!
    if (SpeechRec) {
      startParallelBrowserCaptions(false);
    }

    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onStateChange?.('fallback');
        onError?.('Microphone access is not available in this browser.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (disposed) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume().catch(() => undefined);
        }
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.55;
        source.connect(analyser);

        const bins = new Uint8Array(analyser.frequencyBinCount);
        onStateChange?.('live');

        if (onLevels) {
          const loop = () => {
            if (disposed) return;
            analyser.getByteFrequencyData(bins);
            const sampled = Array.from({ length: 16 }, (_, idx) => {
              const v = bins[idx % bins.length] || 0;
              return Math.max(12, Math.min(100, Math.round((v / 255) * 100)));
            });
            onLevels(sampled);
            rafId = window.requestAnimationFrame(loop);
          };
          rafId = window.requestAnimationFrame(loop);
        }

        // Adaptive noise-floor VAD with 460ms pre-roll & 560ms pause tolerance
        const proc = audioCtx.createScriptProcessor(2048, 1, 1);
        processor = proc;
        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;
        source.connect(proc);
        proc.connect(silentGain);
        silentGain.connect(audioCtx.destination);

        const preRoll: Float32Array[] = [];
        const maxPreRollChunks = Math.max(5, Math.ceil((audioCtx.sampleRate * 0.46) / 2048));
        let utteranceChunks: Float32Array[] = [];
        let speaking = false;
        let lastVoiceAt = 0;
        let speechStartedAt = 0;
        let transcribing = false;
        let noiseFloor = 0.004;
        const sampleRate = audioCtx.sampleRate;

        const flushUtterance = async () => {
          if (disposed || utteranceChunks.length === 0) return;
          const captured = utteranceChunks;
          utteranceChunks = [];
          speaking = false;

          const totalSamples = captured.reduce((acc, c) => acc + c.length, 0);
          if (totalSamples < sampleRate * 0.22) return;

          transcribing = true;
          if (!latestBrowserTranscript) {
            onInterim?.(language === 'bn' ? 'বুঝছি...' : 'Processing...', 'listening');
          }
          try {
            const audioBase64 = encodeWav16kMono(captured, sampleRate);
            const ctrl = new AbortController();
            const reqTimer = window.setTimeout(() => ctrl.abort(), 5500);
            const res = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: 'audio/wav',
                language,
              }),
              signal: ctrl.signal,
            });
            window.clearTimeout(reqTimer);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = (await res.json()) as { text?: string };
            const text = (data.text || '').trim();
            if (text && !disposed) {
              commitFinal(text);
            } else if (latestBrowserTranscript && !disposed) {
              commitFinal(latestBrowserTranscript);
            } else if (!continuous && !disposed) {
              onInterim?.('', 'listening');
            }
          } catch {
            if (latestBrowserTranscript && !disposed) {
              commitFinal(latestBrowserTranscript);
            } else if (!disposed && !continuous) {
              onError?.('Could not capture voice cleanly. Speak closer to the mic or type below.');
            }
          } finally {
            transcribing = false;
          }
        };

        proc.onaudioprocess = (ev) => {
          if (disposed || transcribing) return;
          const input = ev.inputBuffer.getChannelData(0);
          const copy = new Float32Array(input.length);
          copy.set(input);

          let sumSq = 0;
          for (let i = 0; i < copy.length; i++) sumSq += copy[i] * copy[i];
          const rms = Math.sqrt(sumSq / copy.length);

          const assistantActive = Boolean(isAssistantSpeaking?.());
          if (!speaking && !assistantActive) {
            noiseFloor = Math.max(0.002, Math.min(0.025, noiseFloor * 0.94 + rms * 0.06));
          }
          const threshold = assistantActive
            ? Math.max(0.032, noiseFloor * 4.2)
            : Math.max(0.0055, noiseFloor * 2.4);
          const now = performance.now();

          if (rms > threshold) {
            if (!speaking) {
              speaking = true;
              speechStartedAt = now;
              utteranceChunks = [...preRoll, copy];
              preRoll.length = 0;
              onSpeechStart?.();
              onInterim?.(language === 'bn' ? 'শুনছি...' : 'Listening...', 'listening');
            } else {
              utteranceChunks.push(copy);
            }
            lastVoiceAt = now;

            if (now - speechStartedAt > 11_000) {
              void flushUtterance();
            }
          } else if (speaking) {
            utteranceChunks.push(copy);
            if (now - lastVoiceAt > 560) {
              void flushUtterance();
            }
          } else {
            preRoll.push(copy);
            if (preRoll.length > maxPreRollChunks) {
              preRoll.shift();
            }
          }
        };
      } catch {
        onStateChange?.('fallback');
        onError?.('Microphone permission denied or unavailable.');
      }
    })();

    return { stop };
  }

  onStateChange?.('live');
  startParallelBrowserCaptions(true);

  return { stop };
}
