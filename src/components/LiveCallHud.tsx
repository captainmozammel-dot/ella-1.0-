import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, SendHorizontal, Volume2, VolumeX, Zap } from 'lucide-react';
import type { CharacterProfile, EmotionTag, VisemeState } from '../types';
import { detectUserEmotion } from '../utils/emotionAndLipSync';
import { startVoiceListener } from '../utils/voiceListener';
import { startLiveCallSession, type LiveCallSessionHandle } from '../utils/liveCallClient';
import { prewarmAudio } from '../utils/banglaSpeech';

interface LiveCallHudProps {
  character: CharacterProfile;
  emotion: EmotionTag;
  isSpeaking: boolean;
  isSending: boolean;
  language: 'auto' | 'en' | 'bn';
  voiceName?: string;
  voicePitch?: number;
  preferServerTranscribe?: boolean;
  onLanguageChange: (lang: 'auto' | 'en' | 'bn') => void;
  onUserEmotionDetected: (emo: EmotionTag) => void;
  onLiveSpeakingChange?: (speaking: boolean) => void;
  onLiveViseme?: (viseme: VisemeState, energy: number) => void;
  onLiveReplyUpdate?: (reply: string, emotion: EmotionTag) => void;
  onLiveTurnRecord?: (userText: string, assistantText: string, emotion: EmotionTag) => void;
  onSubmitTurn: (text: string) => Promise<void>;
  onStopSpeaking: () => void;
  onEndCall: () => void;
  lastReply: string;
}

const EMOTION_BADGE: Record<EmotionTag, string> = {
  neutral: 'Calm',
  happy: 'Happy',
  warm: 'Warm',
  curious: 'Curious',
  thinking: 'Thinking',
  excited: 'Excited',
  calm: 'Serene',
  empathetic: 'Empathetic',
  listening: 'Listening',
};

export const LiveCallHud: React.FC<LiveCallHudProps> = ({
  character,
  emotion,
  isSpeaking,
  isSending,
  language,
  voiceName = 'Leda',
  voicePitch = 1.14,
  preferServerTranscribe = false,
  onLanguageChange,
  onUserEmotionDetected,
  onLiveSpeakingChange,
  onLiveViseme,
  onLiveReplyUpdate,
  onLiveTurnRecord,
  onSubmitTurn,
  onStopSpeaking,
  onEndCall,
  lastReply,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [transportMode, setTransportMode] = useState<'gemini-live' | 'rest-vad'>(
    preferServerTranscribe ? 'gemini-live' : 'rest-vad'
  );
  const [micState, setMicState] = useState<'connecting' | 'live' | 'fallback'>('connecting');
  const [micLevels, setMicLevels] = useState<number[]>(Array(16).fill(14));
  const [transcript, setTranscript] = useState('');
  const [draft, setDraft] = useState('');
  const [latencyMs, setLatencyMs] = useState(320);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraState, setCameraState] = useState<'starting' | 'on' | 'off'>('starting');

  // Video call: start the front camera for the self-view tile (on-device, no upload).
  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('off');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play().catch(() => undefined);
        }
        setCameraState('on');
      })
      .catch(() => {
        if (!cancelled) setCameraState('off');
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const speakingRef = useRef(false);
  const sendingRef = useRef(false);
  const submitTurnRef = useRef(onSubmitTurn);
  const stopSpeakingRef = useRef(onStopSpeaking);
  const emotionRef = useRef(onUserEmotionDetected);
  const liveSpeakingRef = useRef(onLiveSpeakingChange);
  const liveVisemeRef = useRef(onLiveViseme);
  const liveReplyRef = useRef(onLiveReplyUpdate);
  const liveTurnRecordRef = useRef(onLiveTurnRecord);
  const liveHandleRef = useRef<LiveCallSessionHandle | null>(null);
  const liveLastInRef = useRef('');
  const liveLastOutRef = useRef('');
  const liveLastEmoRef = useRef<EmotionTag>('happy');

  speakingRef.current = isSpeaking;
  sendingRef.current = isSending;
  submitTurnRef.current = onSubmitTurn;
  stopSpeakingRef.current = onStopSpeaking;
  emotionRef.current = onUserEmotionDetected;
  liveSpeakingRef.current = onLiveSpeakingChange;
  liveVisemeRef.current = onLiveViseme;
  liveReplyRef.current = onLiveReplyUpdate;
  liveTurnRecordRef.current = onLiveTurnRecord;

  // Call duration timer
  useEffect(() => {
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Primary: Full-duplex Gemini Live WebSocket (`/ws/live`), with instant fallback to Adaptive VAD + Fast REST
  useEffect(() => {
    if (transportMode === 'gemini-live' && preferServerTranscribe) {
      setMicState('connecting');
      const handle = startLiveCallSession({
        language,
        voiceName,
        voicePitch,
        onReady: () => {
          setMicState('live');
          handle.setMuted(micMuted);
        },
        onFallback: () => {
          liveHandleRef.current = null;
          setTransportMode('rest-vad');
        },
        onLevels: setMicLevels,
        onInputTranscript: (text, emo) => {
          liveLastInRef.current = text;
          setTranscript(text);
          emotionRef.current(emo);
        },
        onOutputTranscript: (text, emo) => {
          liveLastOutRef.current = text;
          liveLastEmoRef.current = emo;
          liveReplyRef.current?.(text, emo);
        },
        onSpeakingChange: (speaking) => {
          liveSpeakingRef.current?.(speaking);
        },
        onViseme: (viseme, energy) => {
          liveVisemeRef.current?.(viseme, energy);
        },
        onTurnComplete: (ms) => {
          if (ms > 0) setLatencyMs(ms);
          if (liveLastInRef.current && liveLastOutRef.current) {
            liveTurnRecordRef.current?.(
              liveLastInRef.current,
              liveLastOutRef.current,
              liveLastEmoRef.current
            );
            liveLastInRef.current = '';
            liveLastOutRef.current = '';
          }
        },
      });
      liveHandleRef.current = handle;

      return () => {
        liveHandleRef.current = null;
        handle.stop();
        liveSpeakingRef.current?.(false);
        liveVisemeRef.current?.({ open: 0, wide: 0.35, round: 0 }, 0);
      };
    }

    if (micMuted) {
      setMicLevels(Array(16).fill(10));
      return;
    }

    const handle = startVoiceListener({
      language,
      continuous: true,
      preferServerTranscribe,
      isAssistantSpeaking: () => speakingRef.current,
      onStateChange: setMicState,
      onLevels: setMicLevels,
      onSpeechStart: () => {
        prewarmAudio();
        if (speakingRef.current) {
          stopSpeakingRef.current();
        }
        emotionRef.current('listening');
      },
      onInterim: (text, emo) => {
        if (text) setTranscript(text);
        emotionRef.current(emo);
      },
      onFinal: (text, emo) => {
        setTranscript(text);
        emotionRef.current(emo);
        if (!sendingRef.current) {
          const startedAt = performance.now();
          void submitTurnRef.current(text).then(() => {
            setLatencyMs(Math.round(performance.now() - startedAt));
          });
        }
      },
    });

    return () => {
      handle.stop();
    };
  }, [transportMode, preferServerTranscribe, voiceName, voicePitch, ...(transportMode === 'rest-vad' ? [language, micMuted] : [])]);

  // Keep live language & mute synced without reconnecting WebSocket
  useEffect(() => {
    liveHandleRef.current?.setMuted(micMuted);
  }, [micMuted]);

  useEffect(() => {
    liveHandleRef.current?.setLanguage(language);
  }, [language]);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  const submitTypedTurn = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    prewarmAudio();
    setTranscript(trimmed);
    setDraft('');
    onUserEmotionDetected(detectUserEmotion(trimmed));

    if (liveHandleRef.current && transportMode === 'gemini-live') {
      liveLastInRef.current = trimmed;
      liveHandleRef.current.sendText(trimmed);
      return;
    }

    if (isSending) return;
    if (isSpeaking) onStopSpeaking();
    const startedAt = performance.now();
    void onSubmitTurn(trimmed).then(() => {
      setLatencyMs(Math.round(performance.now() - startedAt));
    });
  };

  const handleInterrupt = () => {
    liveHandleRef.current?.interrupt();
    onStopSpeaking();
  };

  const turnStatus =
    micState === 'connecting'
      ? 'Connecting...'
      : isSending
        ? 'Thinking...'
        : isSpeaking
          ? 'Speaking'
          : micMuted
            ? 'Mic Muted'
            : micState === 'live'
              ? 'Listening'
              : 'Ready (Type or Speak)';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex flex-col items-center px-4 gap-3">
      {/* Top Call Bar */}
      <div className="pointer-events-auto glass-panel-strong rounded-full px-4 py-1.5 flex items-center gap-3 text-xs text-white shadow-xl">
        <span className="flex items-center gap-1.5 font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Live Video Call · {character.name}
        </span>
        <span className="text-white/40">|</span>
        <span className="font-mono-tabular text-white/85">
          {mins}:{secs}
        </span>
        <span className="text-white/40">|</span>
        <span className="text-sky-200 font-medium">
          {EMOTION_BADGE[emotion]} · {turnStatus}
        </span>
        <span className="hidden sm:inline text-white/55 font-mono-tabular">~{latencyMs}ms</span>
      </div>

      {/* Camera self-view tile (video call) */}
      <div
        className="pointer-events-auto fixed right-4 z-40 w-28 sm:w-40 aspect-[3/4] rounded-2xl overflow-hidden glass-panel-strong shadow-2xl flex items-center justify-center"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 16px)' }}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className={`w-full h-full object-cover -scale-x-100 ${cameraState === 'on' ? '' : 'hidden'}`}
        />
        {cameraState !== 'on' && (
          <span className="text-[11px] text-white/70 px-2 text-center">
            {cameraState === 'starting' ? 'Starting camera…' : 'Camera unavailable'}
          </span>
        )}
      </div>

      {/* Live Captions & Mic Spectrum */}
      <div className="pointer-events-auto glass-panel-strong rounded-3xl p-4 w-full max-w-xl space-y-3 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            {transcript && (
              <p className="text-[11.5px] text-sky-200/90 truncate">
                <span className="font-semibold">You:</span> {transcript}
              </p>
            )}
            <p className="text-[13px] text-white/95 leading-snug line-clamp-2">{lastReply}</p>
          </div>

          {/* Live Microphone Spectrum Bars */}
          <div className="flex items-center gap-[3px] h-9 px-2.5 rounded-2xl bg-slate-950/30 border border-white/15 shrink-0">
            {micLevels.map((lvl, idx) => (
              <span
                key={idx}
                className="w-[3px] rounded-full bg-gradient-to-t from-blue-400 to-sky-100 transition-all duration-75"
                style={{ height: `${lvl}%`, opacity: micMuted ? 0.35 : 0.95 }}
              />
            ))}
          </div>
        </div>

        {/* Call Controls + Quick Text Turn */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setMicMuted((m) => !m)}
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
              micMuted
                ? 'bg-amber-500/80 border-amber-200 text-white'
                : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
            }`}
            title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={handleInterrupt}
              className="h-10 px-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
              title="Interrupt speech"
            >
              <VolumeX className="w-3.5 h-3.5" />
              Interrupt
            </button>
          )}

          {!isSpeaking && (
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-950/25 border border-white/15">
              {(['auto', 'en', 'bn'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onLanguageChange(lang)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                    language === lang ? 'bg-white/25 text-white' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {lang === 'auto' ? 'Auto' : lang === 'bn' ? 'বাংলা' : 'EN'}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 min-w-[160px] flex items-center gap-1.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitTypedTurn()}
              placeholder={
                micState === 'fallback'
                  ? 'Mic unavailable here — type in EN / বাংলা...'
                  : 'Speak naturally or type a quick turn...'
              }
              className="w-full bg-slate-950/25 border border-white/20 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-white/40"
            />
            <button
              type="button"
              onClick={submitTypedTurn}
              className="w-9 h-9 rounded-full accent-bg text-white flex items-center justify-center shrink-0 cursor-pointer hover:brightness-110"
              aria-label="Send call message"
            >
              <SendHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onEndCall}
            className="h-10 px-4 rounded-full bg-rose-500/90 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-rose-500/30 cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            End Call
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-white/65 px-1">
          <span className="flex items-center gap-1">
            <Volume2 className="w-3 h-3" />
            Real-time viseme lip-sync &amp; Dhaka Bangla voice active
          </span>
          <span className="flex items-center gap-1">
            {transportMode === 'gemini-live' ? (
              <>
                <Zap className="w-3 h-3 text-emerald-300" />
                Gemini Live Real-Time
              </>
            ) : preferServerTranscribe ? (
              'Adaptive Bilingual VAD + STT'
            ) : (
              'Fast Web Speech'
            )}
          </span>
        </div>
      </div>
    </div>
  );
};
