import React from 'react';
import { Download, RotateCcw, Settings } from 'lucide-react';
import type { EllaConfig } from '../../types';
import { ThemePanel } from '../ThemePanel';

export const AppSettingsPage: React.FC<{
  config: EllaConfig;
  onChange: (patch: Partial<EllaConfig>) => void;
  onExportConfig: () => void;
  onRequestReset: () => void;
}> = ({ config, onChange, onExportConfig, onRequestReset }) => {
  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Application Settings</h2>
          <p className="text-xs text-white/60">Language, glass theme, tray behavior, and GPU safety</p>
        </div>
        <Settings className="w-5 h-5 text-white/60" />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 space-y-4">
          <div className="p-4 rounded-2xl bg-black/24 border border-white/12 space-y-4">
            <label className="block">
              <span className="text-xs font-medium text-white/75">Reply Language</span>
              <select
                value={config.language}
                onChange={(e) => onChange({ language: e.target.value as EllaConfig['language'] })}
                className="mt-1.5 w-full bg-black/35 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none"
              >
                <option value="auto" className="bg-slate-900">Auto-match (English / বাংলা)</option>
                <option value="en" className="bg-slate-900">English</option>
                <option value="bn" className="bg-slate-900">Bangla (বাংলা)</option>
              </select>
            </label>

            {[
              {
                key: 'keepInTray' as const,
                title: 'Keep in tray on close',
                desc: 'On Zorin OS desktop, close button minimizes instead of quitting.',
              },
              {
                key: 'disableGpu' as const,
                title: 'Disable GPU acceleration',
                desc: 'Helpful if floating-window transparency glitches on Linux compositor.',
              },
              {
                key: 'wakeWordEnabled' as const,
                title: 'Wake word ("Hey Ella") — planned',
                desc: 'Placeholder preference for future desktop wake-word listener.',
              },
            ].map((item) => {
              const checked = config[item.key];
              return (
                <div key={item.key} className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
                  <div>
                    <p className="text-sm font-medium text-white">{item.title}</p>
                    <p className="text-xs text-white/60 mt-0.5">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => onChange({ [item.key]: !checked })}
                    className={`w-10 h-5 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                      checked ? 'accent-bg' : 'bg-white/20'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl bg-black/24 border border-white/12 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onExportConfig}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-medium text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export config.json
            </button>
            <button
              type="button"
              onClick={onRequestReset}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/30 text-xs font-medium text-rose-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset defaults
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <ThemePanel config={config} onChange={onChange} />
        </div>
      </div>
    </div>
  );
};
