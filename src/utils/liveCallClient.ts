import type { EmotionTag, VisemeState } from '../types';
import { analyzeAudioSpectrumToViseme, detectUserEmotion, inferReplyEmotion } from './emotionAndLipSync';
import { OFFLINE_ONLY } from '../config/appMode';

export interface LiveCallSessionOptions {
  language: 'auto' | 'en' | 'bn';
  voiceName: string;
  voicePitch: number;
  onReady: () => void;
  onFallback: (reason: string) => void;
  onLevels: (levels: number[]) => void;
  onInputTranscript: (text: string, emotion: EmotionTag) => void;
  onOutputTranscript: (text: string, emotion: EmotionTag) => void;
  onSpeakingChange: (speaking: boolean) => void;
  onViseme: (viseme: VisemeState, energy: number) => void;
  onTurnComplete: (latencyMs: number) => void;
}

export interface LiveCallSessionHandle {
  sendText: (text: string) => void;
  setLanguage: (lang: 'auto' | 'en' | 'bn') => void;
  setMuted: (muted: boolean) => void;
  interrupt: () => void;
  stop: () => void;
}

function downsampleTo16kPcmBase64(input: Float32Array, sourceRate: number): string {
  const ratio = Math.max(1, sourceRate / 16000);
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(input.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, input[idx]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/**
 * Full-duplex WebSocket Gemini Live voice client (`/ws/live`):
 * streams 16kHz mic PCM continuously and schedules 24kHz PCM responses gaplessly with 60fps viseme sync.
 */
export function startLiveCallSession(options: LiveCallSessionOptions): LiveCallSessionHandle {
  // Phone build: no WebSocket to a Gemini Live server. Switch straight to the
  // on-device call transport (on-device speech recognition + on-device TTS).
  if (OFFLINE_ONLY) {
    queueMicrotask(() => options.onFallback('On-device voice call'));
    return {
      sendText: () => undefined,
      setLanguage: () => undefined,
      setMuted: () => undefined,
      interrupt: () => undefined,
      stop: () => undefined,
    };
  }
  let disposed = false;
  let muted = false;
  let ready = false;
  let ws: WebSocket | null = null;
  let stream: MediaStream | null = null;
  let inputCtx: AudioContext | null = null;
  let outputCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  let rafId: number | null = null;
  let activeSources: AudioBufferSourceNode[] = [];
  let nextPlayTime = 0;
  let speakingNow = false;
  let endTimer: number | null = null;
  let turnStartAt = 0;
  let currentInText = '';
  let currentOutText = '';

  const detuneCents = Math.max(-220, Math.min(260, Math.round((options.voicePitch - 1.0) * 900)));
  const effectiveSpeed = Math.pow(2, detuneCents / 1200);

  const clearPlayback = () => {
    if (endTimer !== null) {
      window.clearTimeout(endTimer);
      endTimer = null;
    }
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
    nextPlayTime = 0;
    if (speakingNow) {
      speakingNow = false;
      options.onSpeakingChange(false);
    }
    options.onViseme({ open: 0, wide: 0.35, round: 0 }, 0);
  };

  const stop = () => {
    if (disposed) return;
    disposed = true;
    clearPlayback();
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
    if (inputCtx) {
      void inputCtx.close().catch(() => undefined);
      inputCtx = null;
    }
    if (outputCtx) {
      void outputCtx.close().catch(() => undefined);
      outputCtx = null;
    }
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
    }
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    ws = null;
  };

  void (async () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      outputCtx = new AudioCtx();
      analyser = outputCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.45;
      analyser.connect(outputCtx.destination);
      if (outputCtx.state === 'suspended') {
        void outputCtx.resume().catch(() => undefined);
      }

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          stream = null;
        }
      }

      if (disposed) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        language: options.language,
        voiceName: options.voiceName || 'Leda',
      });
      ws = new WebSocket(`${proto}//${window.location.host}/ws/live?${qs.toString()}`);

      const connectTimeout = window.setTimeout(() => {
        if (!ready && !disposed) {
          stop();
          options.onFallback('Live connection timeout');
        }
      }, 6500);

      ws.onmessage = (ev) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            data?: string;
            text?: string;
            error?: string;
          };

          if (msg.type === 'ready') {
            window.clearTimeout(connectTimeout);
            ready = true;
            options.onReady();
            return;
          }

          if (msg.type === 'error') {
            window.clearTimeout(connectTimeout);
            if (!ready) {
              stop();
              options.onFallback(msg.error || 'Gemini Live error');
            }
            return;
          }

          if (msg.type === 'interrupted') {
            clearPlayback();
            currentOutText = '';
            return;
          }

          if (msg.type === 'inputTranscript' && msg.text) {
            currentInText = (currentInText + ' ' + msg.text).trim();
            turnStartAt = performance.now();
            options.onInputTranscript(currentInText, detectUserEmotion(currentInText));
            return;
          }

          if (msg.type === 'outputTranscript' && msg.text) {
            if (!currentOutText && turnStartAt > 0) {
              options.onTurnComplete(Math.round(performance.now() - turnStartAt));
              turnStartAt = 0;
            }
            currentOutText = (currentOutText + msg.text).trimStart();
            options.onOutputTranscript(currentOutText, inferReplyEmotion(currentOutText, 'happy'));
            return;
          }

          if (msg.type === 'audio' && msg.data && outputCtx && analyser) {
            if (!speakingNow) {
              speakingNow = true;
              options.onSpeakingChange(true);
              if (turnStartAt > 0) {
                options.onTurnComplete(Math.round(performance.now() - turnStartAt));
                turnStartAt = 0;
              }
            }
            const bin = atob(msg.data);
            const len = bin.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
            const sampleCount = Math.floor(bytes.length / 2);
            if (sampleCount <= 0) return;

            const view = new DataView(bytes.buffer);
            const floats = new Float32Array(sampleCount);
            for (let i = 0; i < sampleCount; i++) {
              floats[i] = view.getInt16(i * 2, true) / 32768;
            }
            const buf = outputCtx.createBuffer(1, sampleCount, 24000);
            buf.copyToChannel(floats, 0);

            const src = outputCtx.createBufferSource();
            src.buffer = buf;
            if (src.detune) src.detune.value = detuneCents;
            src.connect(analyser);

            const startAt = Math.max(outputCtx.currentTime + 0.015, nextPlayTime);
            src.start(startAt);
            nextPlayTime = startAt + buf.duration / effectiveSpeed;
            activeSources.push(src);
            src.onended = () => {
              activeSources = activeSources.filter((s) => s !== src);
            };

            if (endTimer !== null) window.clearTimeout(endTimer);
            const remMs = Math.max(60, (nextPlayTime - outputCtx.currentTime) * 1000 + 90);
            endTimer = window.setTimeout(() => {
              if (!disposed && activeSources.length === 0) {
                speakingNow = false;
                options.onSpeakingChange(false);
                options.onViseme({ open: 0, wide: 0.35, round: 0 }, 0);
              }
            }, remMs);
            return;
          }

          if (msg.type === 'turnComplete') {
            currentInText = '';
            currentOutText = '';
          }
        } catch {
          // ignore malformed WS frame
        }
      };

      ws.onerror = () => {
        window.clearTimeout(connectTimeout);
        if (!ready && !disposed) {
          stop();
          options.onFallback('WebSocket unavailable');
        }
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        if (!ready && !disposed) {
          stop();
          options.onFallback('Live session closed');
        }
      };

      // Mic input 16kHz PCM streaming + spectrum levels + 60fps viseme loop
      if (stream && !disposed) {
        inputCtx = new AudioCtx();
        const micSrc = inputCtx.createMediaStreamSource(stream);
        const micAnalyser = inputCtx.createAnalyser();
        micAnalyser.fftSize = 64;
        micAnalyser.smoothingTimeConstant = 0.55;
        micSrc.connect(micAnalyser);

        const proc = inputCtx.createScriptProcessor(2048, 1, 1);
        processor = proc;
        const silent = inputCtx.createGain();
        silent.gain.value = 0;
        micSrc.connect(proc);
        proc.connect(silent);
        silent.connect(inputCtx.destination);

        const srcRate = inputCtx.sampleRate;
        proc.onaudioprocess = (ev) => {
          if (disposed || muted || !ready || !ws || ws.readyState !== WebSocket.OPEN) return;
          const chan = ev.inputBuffer.getChannelData(0);
          // Avoid blowing server buffers if WS backpressure spikes
          if (ws.bufferedAmount > 256_000) return;
          const b64 = downsampleTo16kPcmBase64(chan, srcRate);
          ws.send(JSON.stringify({ audio: b64 }));
        };

        const micBins = new Uint8Array(micAnalyser.frequencyBinCount);
        const spkBins = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
        const pump = () => {
          if (disposed) return;
          if (!muted) {
            micAnalyser.getByteFrequencyData(micBins);
            options.onLevels(
              Array.from({ length: 16 }, (_, idx) => {
                const v = micBins[idx % micBins.length] || 0;
                return Math.max(12, Math.min(100, Math.round((v / 255) * 100)));
              })
            );
          }
          if (speakingNow && analyser && spkBins) {
            analyser.getByteFrequencyData(spkBins);
            const { energy, viseme } = analyzeAudioSpectrumToViseme(spkBins);
            options.onViseme(viseme, energy);
          }
          rafId = window.requestAnimationFrame(pump);
        };
        rafId = window.requestAnimationFrame(pump);
      }
    } catch (err) {
      if (!disposed) {
        stop();
        options.onFallback(err instanceof Error ? err.message : 'Live call failed');
      }
    }
  })();

  return {
    sendText: (text: string) => {
      if (disposed || !ws || ws.readyState !== WebSocket.OPEN) return;
      currentOutText = '';
      turnStartAt = performance.now();
      clearPlayback();
      ws.send(JSON.stringify({ text }));
    },
    setLanguage: (lang: 'auto' | 'en' | 'bn') => {
      if (disposed || !ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: 'language', language: lang }));
    },
    setMuted: (nextMuted: boolean) => {
      muted = nextMuted;
      if (nextMuted) options.onLevels(Array(16).fill(10));
    },
    interrupt: () => {
      clearPlayback();
    },
    stop,
  };
}
