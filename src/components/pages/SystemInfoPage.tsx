import React from 'react';
import { CheckCircle2, Info, Monitor } from 'lucide-react';

export const SystemInfoPage: React.FC = () => {
  const browserInfo = [
    { label: 'Target Desktop', value: 'Zorin OS (Ubuntu / GNOME)' },
    { label: 'Current Runtime', value: 'Interactive Web Dashboard' },
    { label: 'Platform / Agent', value: typeof navigator !== 'undefined' ? navigator.platform : 'Linux' },
    { label: 'Browser Threads', value: typeof navigator !== 'undefined' ? `${navigator.hardwareConcurrency || '—'} cores` : '—' },
    { label: 'Timezone', value: Intl.DateTimeFormat().resolvedOptions().timeZone },
    { label: 'Language', value: typeof navigator !== 'undefined' ? navigator.language : 'en-US' },
  ];

  const limits = [
    'Desktop v1.0.0 was verified against local mock servers (OpenAI, Gemini, Ollama, RSS) — not yet verified with a real mic/speaker on your Zorin machine.',
    'The built-in Ella is a flat ~422×660 portrait with calibration overlays. Truly realistic animation needs a rigged Live2D Cubism 4 model.',
    'Local text models (Ollama / LM Studio / llama.cpp) cannot hear audio until a local STT server (faster-whisper) is configured in openai.sttBaseURL.',
    'The dashboard CPU/Memory/Storage rings show illustrative demo telemetry in the browser; real OS stats run in Electron main process.',
    'Floating-window transparency on Zorin OS depends on GPU and compositor — toggle "Disable GPU" if artifacts appear.',
  ];

  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">System Info &amp; Honest Limits</h2>
          <p className="text-xs text-white/60">Environment details and handover verification status</p>
        </div>
        <Monitor className="w-5 h-5 text-white/60" />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {browserInfo.map((row) => (
            <div key={row.label} className="p-3.5 rounded-2xl bg-black/24 border border-white/12">
              <p className="text-[11px] text-white/55">{row.label}</p>
              <p className="text-sm font-medium text-white mt-1 truncate">{row.value}</p>
            </div>
          ))}
        </div>

        <section className="p-4 rounded-2xl bg-black/24 border border-white/12 space-y-2.5">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Info className="w-4 h-4 text-sky-300" />
            Known Limits (no hidden fakes)
          </h3>
          <ul className="space-y-2">
            {limits.map((line) => (
              <li key={line} className="text-xs text-white/80 leading-relaxed flex items-start gap-2">
                <span className="text-sky-300 mt-0.5">·</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="p-4 rounded-2xl bg-black/24 border border-white/12 space-y-2">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
            Regressions Guarded (from v1.0.0)
          </h3>
          <p className="text-xs text-white/75 leading-relaxed">
            In-app toasts &amp; confirm modal replace native alert/confirm · API keys &amp; URLs sanitized · 45s remote / 10m local timeouts · Pinned grid regions · Model list works before picking a model · News widget retries cleanly.
          </p>
        </section>
      </div>
    </div>
  );
};
