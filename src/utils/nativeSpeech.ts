import type { EmotionTag, VisemeState } from '../types';
import { isNativeApp } from '../config/appMode';
import { detectUserEmotion } from './emotionAndLipSync';

/**
 * On-device speech for the phone build.
 * - Android (Capacitor): @capacitor-community/speech-recognition and @capacitor-community/text-to-speech
 *   (Android System WebView has no Web Speech API, so the native plugins are required).
 * - Browser / desktop dev: falls back to webkitSpeechRecognition and speechSynthesis.
 */

export type SpeechLang = 'auto' | 'en' | 'bn';

export function speechLocale(lang: SpeechLang): string {
  return lang === 'bn' ? 'bn-BD' : 'en-US';
}

// ---------- Text to speech ----------

let pulseTimer: number | null = null;

export function stopNativeSpeech(): void {
  if (pulseTimer !== null) {
    window.clearInterval(pulseTimer);
    pulseTimer = null;
  }
  if (!isNativeApp()) return;
  void import('@capacitor-community/text-to-speech')
    .then(({ TextToSpeech }) => TextToSpeech.stop())
    .catch(() => undefined);
}

/**
 * Speaks text through the native TTS engine. Resolves when speech ends.
 * `onPulse` / `onViseme` are driven by a simple timer because native TTS
 * gives no audio levels to the WebView.
 */
export async function speakOnDevice(
  text: string,
  lang: SpeechLang,
  hooks: {
    onStart: () => void;
    onPulse?: (energy: number) => void;
    onViseme?: (viseme: VisemeState, energy: number) => void;
  }
): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const { TextToSpeech } = await import('@capacitor-community/text-to-speech');
    hooks.onStart();
    pulseTimer = window.setInterval(() => {
      const energy = 0.35 + Math.random() * 0.4;
      hooks.onPulse?.(energy);
      hooks.onViseme?.({ open: energy, wide: 0.3, round: 0.1 }, energy);
    }, 120);
    await TextToSpeech.speak({
      text,
      lang: speechLocale(lang),
      rate: 1.0,
      pitch: 1.2,
      volume: 1.0,
      category: 'ambient',
      queueStrategy: 0,
    });
    stopNativeSpeech();
    return true;
  } catch {
    stopNativeSpeech();
    return false;
  }
}

// ---------- Speech to text ----------

export interface OnDeviceListenerOptions {
  language: SpeechLang;
  continuous: boolean;
  isAssistantSpeaking?: () => boolean;
  onInterim?: (text: string, emotion: EmotionTag) => void;
  onFinal: (text: string, emotion: EmotionTag) => void;
  onError?: (message: string) => void;
  onStateChange?: (state: 'live' | 'fallback') => void;
}

export interface OnDeviceListenerHandle {
  stop: () => void;
}

export function startOnDeviceListener(options: OnDeviceListenerOptions): OnDeviceListenerHandle {
  let stopped = false;
  let browserRec: any = null;
  let nativeListenerRemovers: Array<() => void> = [];

  const handleFinal = (raw: string) => {
    const text = raw.trim();
    if (!text || stopped) return;
    // Ignore what the mic hears while Ella is talking (prevents echo loops).
    if (options.isAssistantSpeaking?.()) return;
    options.onFinal(text, detectUserEmotion(text));
    if (!options.continuous) stopped = true;
  };

  const runBrowser = () => {
    const Rec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Rec) {
      options.onError?.('Speech recognition is not available on this device.');
      return;
    }
    const start = () => {
      if (stopped) return;
      const rec = new Rec();
      browserRec = rec;
      rec.lang = speechLocale(options.language);
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (ev: any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) handleFinal(r[0].transcript);
          else interim += r[0].transcript;
        }
        if (interim) options.onInterim?.(interim, 'listening');
      };
      rec.onerror = () => undefined;
      rec.onend = () => {
        if (!stopped && options.continuous) start();
      };
      try {
        rec.start();
      } catch {
        // already started
      }
    };
    options.onStateChange?.('live');
    start();
  };

  const runNative = async () => {
    try {
      const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
      const perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== 'granted') {
        options.onError?.('Microphone permission is needed to hear you.');
        options.onStateChange?.('fallback');
        return;
      }
      const partial = await SpeechRecognition.addListener('partialResults', (d: { matches?: string[] }) => {
        const t = d.matches?.[0];
        if (t && !stopped) options.onInterim?.(t, 'listening');
      });
      nativeListenerRemovers.push(() => void partial.remove());
      options.onStateChange?.('live');

      while (!stopped) {
        try {
          const res = await SpeechRecognition.start({
            language: speechLocale(options.language),
            maxResults: 1,
            prompt: '',
            partialResults: true,
            popup: false,
          });
          const text = res.matches?.[0] ?? '';
          if (text) handleFinal(text);
        } catch {
          if (!stopped) options.onError?.('Could not hear clearly. Speak again or type below.');
          await new Promise((r) => setTimeout(r, 400));
        }
        if (!options.continuous) break;
      }
    } catch {
      options.onStateChange?.('fallback');
      options.onError?.('On-device speech recognition could not start.');
    }
  };

  if (isNativeApp()) void runNative();
  else runBrowser();

  return {
    stop: () => {
      stopped = true;
      try {
        browserRec?.stop();
      } catch {
        // ignore
      }
      if (isNativeApp()) {
        void import('@capacitor-community/speech-recognition')
          .then(({ SpeechRecognition }) => SpeechRecognition.stop().catch(() => undefined))
          .catch(() => undefined);
        nativeListenerRemovers.forEach((fn) => fn());
        nativeListenerRemovers = [];
      }
    },
  };
}
