import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Mic, Play, Square, Volume2 } from 'lucide-react';
import type { EllaConfig } from '../../types';
import { pickBestVoice } from '../../utils/banglaSpeech';

const ZORIN_BANGLA_TTS_CMD = `# Natural Bengali voice on Zorin OS (instead of robotic espeak-ng):
# Option 1: Use Chrome/Edge/Electron with online neural bn-BD voices, OR install Piper local neural TTS:
pip install piper-tts
# Or test available speech-dispatcher Bengali voices:
spd-say -l bn "হ্যালো কায়সিন, কেমন আছো?"`;

export const VoiceSettingsPage: React.FC<{
  config: EllaConfig;
  serverGeminiReady?: boolean;
  onChange: (patch: Partial<EllaConfig>) => void;
  onSpeakSample: (text: string) => void;
  onToast: (title: string, description?: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}> = ({ config, serverGeminiReady = false, onChange, onSpeakSample, onToast }) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  useEffect(() => {
    const loadVoices = () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        setVoices(window.speechSynthesis.getVoices());
      }
    };
    loadVoices();
    window.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis?.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  const banglaVoices = useMemo(
    () => voices.filter((v) => v.lang.toLowerCase().startsWith('bn')),
    [voices]
  );

  const autoBanglaVoice = useMemo(
    () => pickBestVoice(voices, true, config.banglaVoiceName),
    [voices, config.banglaVoiceName]
  );

  const toggleMicTest = async () => {
    if (micActive) {
      setMicActive(false);
      setMicLevel(0);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicActive(true);
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!stream.active) return;
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setMicLevel(Math.min(100, Math.round((avg / 120) * 100)));
        requestAnimationFrame(tick);
      };
      tick();
      window.setTimeout(() => {
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        setMicActive(false);
        setMicLevel(0);
      }, 6000);
    } catch {
      onToast('Microphone unavailable', 'Allow microphone permission to test input levels.', 'warning');
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => onToast('Copied command', undefined, 'success'),
      () => onToast('Copy failed', undefined, 'warning')
    );
  };

  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Voice Settings</h2>
          <p className="text-xs text-white/60">
            Separate English &amp; Dhaka Bangla (bn-BD) voice routing with clause-paced prosody
          </p>
        </div>
        <Volume2 className="w-5 h-5 text-white/60" />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-5">
        {/* English & Global Voice Controls */}
        <section className="p-4 rounded-2xl bg-black/24 border border-white/12 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Speak replies automatically</h3>
              <p className="text-xs text-white/60 mt-0.5">
                Automatically detects English vs Bangla (বাংলা) per sentence and picks the right voice
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.voiceEnabled}
              onClick={() => onChange({ voiceEnabled: !config.voiceEnabled })}
              className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                config.voiceEnabled ? 'accent-bg' : 'bg-white/20'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  config.voiceEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {serverGeminiReady && (
            <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-300/25 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-emerald-100">
                  Cute Anime Teen Girl Neural Voice Active
                </p>
                <p className="text-[11px] text-emerald-100/75 mt-0.5">
                  24kHz Voice Design streaming with expressive youthful anime tone &amp; Dhaka Bangla pronunciation
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-white/85">
                <span>Persona:</span>
                <select
                  value={config.neuralVoice || 'Leda'}
                  onChange={(e) =>
                    onChange({
                      neuralVoice: e.target.value as EllaConfig['neuralVoice'],
                    })
                  }
                  className="bg-slate-950/60 border border-white/25 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="Leda" className="bg-slate-900">Leda (Cute Anime Teen Girl · Recommended)</option>
                  <option value="Laomedeia" className="bg-slate-900">Laomedeia (Bubbly Anime Teen)</option>
                  <option value="Autonoe" className="bg-slate-900">Autonoe (Bright Youthful Teen)</option>
                  <option value="Zephyr" className="bg-slate-900">Zephyr (Cheerful Sweet Teen)</option>
                  <option value="Aoede" className="bg-slate-900">Aoede (Gentle Sweet Anime Girl)</option>
                  <option value="Kore" className="bg-slate-900">Kore (Calm Classic Female)</option>
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-white/75">Fallback English Browser Voice</span>
              <select
                value={config.voiceName}
                onChange={(e) => onChange({ voiceName: e.target.value })}
                className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="" className="bg-slate-900">
                  Auto (Best natural English voice)
                </option>
                {voices.map((v) => (
                  <option key={v.name} value={v.name} className="bg-slate-900">
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-white/75">
                Fallback Bangla Browser Voice (Offline)
              </span>
              <select
                value={config.banglaVoiceName}
                onChange={(e) => onChange({ banglaVoiceName: e.target.value })}
                className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="" className="bg-slate-900">
                  Auto ({autoBanglaVoice ? `${autoBanglaVoice.name} · ${autoBanglaVoice.lang}` : 'bn-BD natural priority'})
                </option>
                {banglaVoices.map((v) => (
                  <option key={v.name} value={v.name} className="bg-slate-900">
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-white/75">
                English Speed ({config.voiceRate.toFixed(2)}x)
              </span>
              <input
                type="range"
                min="0.6"
                max="1.4"
                step="0.02"
                value={config.voiceRate}
                onChange={(e) => onChange({ voiceRate: Number(e.target.value) })}
                className="mt-2 w-full accent-blue-500 cursor-pointer"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-white/75">
                Bangla Cadence ({(config.banglaVoiceRate ?? 0.94).toFixed(2)}x)
              </span>
              <input
                type="range"
                min="0.75"
                max="1.2"
                step="0.02"
                value={config.banglaVoiceRate ?? 0.94}
                onChange={(e) => onChange({ banglaVoiceRate: Number(e.target.value) })}
                className="mt-2 w-full accent-blue-500 cursor-pointer"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-white/75">
                Anime Teen Pitch ({config.voicePitch.toFixed(2)})
              </span>
              <input
                type="range"
                min="0.85"
                max="1.45"
                step="0.02"
                value={config.voicePitch}
                onChange={(e) => onChange({ voicePitch: Number(e.target.value) })}
                className="mt-2 w-full accent-blue-500 cursor-pointer"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSpeakSample("Hello Kaysin! I'm Ella, ready to help on Zorin OS.")}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg hover:brightness-110 text-xs font-medium text-white cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Test English
            </button>
            <button
              type="button"
              onClick={() => onSpeakSample('হ্যালো কায়সিন! কেমন আছো? বলো, আজ কী নিয়ে কাজ করবে?')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-medium text-white cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Test Bangla (Dhaka)
            </button>
            <button
              type="button"
              onClick={() =>
                onSpeakSample('আজ ঢাকায় weather বেশ আরামদায়ক, ২৪ ডিগ্রি সেলসিয়াস। চলো Zorin OS-এ কাজ শুরু করি!')
              }
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-medium text-white/95 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Test Mixed Bangla-EN
            </button>
          </div>

          <p className="text-[11.5px] text-white/60 leading-relaxed">
            Bangla voices detected in this browser: <strong className="text-white/90">{banglaVoices.length}</strong>
            {banglaVoices.length === 0
              ? ' — If no bn-BD neural voice is listed here, Linux espeak-ng sounds robotic; Chrome/Edge on desktop provides Google বাংলা or Microsoft Nabila (bn-BD), or use Piper TTS locally.'
              : ` (${banglaVoices.map((v) => `${v.name} [${v.lang}]`).join(', ')})`}
          </p>
        </section>

        {/* Microphone Level Test */}
        <section className="p-4 rounded-2xl bg-black/24 border border-white/12 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Mic className="w-4 h-4 text-sky-300" />
              Microphone Input Test (6s)
            </h3>
            <button
              type="button"
              onClick={toggleMicTest}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                micActive ? 'bg-rose-600 text-white' : 'bg-white/12 hover:bg-white/20 text-white'
              }`}
            >
              {micActive ? <Square className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
              {micActive ? 'Stop' : 'Test Mic'}
            </button>
          </div>
          <div className="h-3 rounded-full bg-black/40 overflow-hidden border border-white/10">
            <div
              className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-75"
              style={{ width: `${micLevel}%` }}
            />
          </div>
          <p className="text-xs text-white/60">
            STT status:{' '}
            {config.provider === 'local' && !config.sttBaseURL
              ? 'Local text models cannot hear audio unless openai.sttBaseURL is set in API Configuration.'
              : `Configured via ${config.sttBaseURL || config.provider}`}
          </p>
        </section>

        {/* Zorin OS Bangla Accent Tip */}
        <section className="p-4 rounded-2xl bg-black/24 border border-white/12 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Zorin OS Natural Bangla Speech Tip</h3>
            <button
              type="button"
              onClick={() => copyText(ZORIN_BANGLA_TTS_CMD)}
              className="text-xs text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </button>
          </div>
          <pre className="p-3 rounded-xl bg-black/45 border border-white/10 text-[11.5px] font-mono-tabular text-emerald-200 overflow-x-auto">
            {ZORIN_BANGLA_TTS_CMD}
          </pre>
        </section>
      </div>
    </div>
  );
};
