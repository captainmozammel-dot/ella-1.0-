import React, { useRef, useState } from 'react';
import { Check, Palette, Upload, X } from 'lucide-react';
import { ACCENT_COLORS, THEME_PRESETS } from '../data/defaults';
import type { EllaConfig, ThemePresetId, WallpaperId } from '../types';

interface ThemePanelProps {
  config: EllaConfig;
  onChange: (patch: Partial<EllaConfig>) => void;
  onClose?: () => void;
  compact?: boolean;
}

const WALLPAPER_SWATCHES: { id: WallpaperId; label: string; style: React.CSSProperties }[] = [
  {
    id: 'sakura',
    label: 'Sakura Glass',
    style: {
      backgroundImage: 'url(/assets/wallpapers/sakura_window_bg.jpg)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    },
  },
  {
    id: 'starry',
    label: 'Starry Night',
    style: {
      backgroundImage: 'url(/assets/wallpapers/starry_night_bg.jpg)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    },
  },
  {
    id: 'alpine',
    label: 'Alpine Peaks',
    style: {
      backgroundImage: 'url(/assets/wallpapers/alpine_peaks_bg.jpg)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    },
  },
];

export const ThemePanel: React.FC<ThemePanelProps> = ({ config, onChange, onClose, compact }) => {
  const [tab, setTab] = useState<'theme' | 'wallpaper' | 'accent'>('theme');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({ wallpaper: 'custom', customWallpaperUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className={`glass-panel-strong rounded-2xl text-white ${
        compact ? 'w-[248px] p-3.5' : 'w-full max-w-md p-5'
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-white/90" />
          <h3 className="text-sm font-semibold tracking-tight">Theme &amp; Wallpaper</h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-white/50 hover:text-white transition-colors p-1 cursor-pointer"
            aria-label="Close theme panel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/25 mb-3.5">
        {(['theme', 'wallpaper', 'accent'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`py-1.5 text-xs font-medium rounded-lg capitalize transition-colors cursor-pointer whitespace-nowrap ${
              tab === item
                ? 'bg-white/20 text-white shadow-sm'
                : 'text-white/65 hover:text-white'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {/* Theme preset swatches */}
      {(tab === 'theme' || !compact) && (
        <div className="mb-3.5">
          {!compact && <p className="text-xs text-white/70 mb-2">Glass Preset</p>}
          <div className="grid grid-cols-5 gap-2">
            {(Object.keys(THEME_PRESETS) as ThemePresetId[]).map((id) => {
              const preset = THEME_PRESETS[id];
              const active = config.themePreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={preset.label}
                  onClick={() => onChange({ themePreset: id })}
                  className={`relative h-9 rounded-lg border transition-transform hover:scale-105 cursor-pointer ${
                    active ? 'border-white ring-2 ring-white/40' : 'border-white/25'
                  }`}
                  style={{ backgroundColor: preset.swatch }}
                  aria-label={`${preset.label} theme`}
                >
                  {active && (
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white text-slate-900 flex items-center justify-center shadow">
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Accent color */}
      {(tab === 'theme' || tab === 'accent' || !compact) && (
        <div className="mb-3.5">
          <p className="text-xs font-medium text-white/85 mb-2">Accent Color</p>
          <div className="flex items-center gap-2 flex-wrap">
            {ACCENT_COLORS.map((color) => {
              const active = config.accentColor === color.hex;
              return (
                <button
                  key={color.hex}
                  type="button"
                  onClick={() => onChange({ accentColor: color.hex })}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer ${
                    active ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900/60' : ''
                  }`}
                  style={{ backgroundColor: color.hex }}
                  title={color.label}
                  aria-label={`Accent color ${color.label}`}
                >
                  {active && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Wallpaper selector */}
      {(tab === 'theme' || tab === 'wallpaper' || !compact) && (
        <div className="mb-3.5">
          <p className="text-xs font-medium text-white/85 mb-2">Wallpaper</p>
          <div className="grid grid-cols-3 gap-2 mb-2">
            {WALLPAPER_SWATCHES.map((wp) => {
              const active = config.wallpaper === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => onChange({ wallpaper: wp.id })}
                  className={`relative h-11 rounded-lg overflow-hidden border transition-all cursor-pointer ${
                    active ? 'border-white ring-2 ring-white/40' : 'border-white/20 opacity-85 hover:opacity-100'
                  }`}
                  style={wp.style}
                  title={wp.label}
                  aria-label={`${wp.label} wallpaper`}
                >
                  {active && (
                    <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-500 text-white flex items-center justify-center shadow">
                      <Check className="w-2.5 h-2.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full py-1.5 px-3 rounded-lg bg-white/12 hover:bg-white/20 border border-white/18 text-xs font-medium text-white/95 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Custom...
          </button>

          {(!compact || tab === 'wallpaper') && (
            <label className="block mt-2.5">
              <div className="flex items-center justify-between text-[11px] text-white/75 mb-1">
                <span>Wallpaper Blur</span>
                <span className="tabular-nums">{config.wallpaperBlur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={32}
                step={1}
                value={config.wallpaperBlur}
                onChange={(e) => onChange({ wallpaperBlur: Number(e.target.value) })}
                className="w-full accent-blue-500 cursor-pointer"
              />
            </label>
          )}
        </div>
      )}

      {/* Transparency toggle */}
      <div className="pt-2 border-t border-white/12 flex items-center justify-between">
        <span className="text-xs font-medium text-white/85">Transparency Effect</span>
        <button
          type="button"
          role="switch"
          aria-checked={config.transparency}
          onClick={() => onChange({ transparency: !config.transparency })}
          className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${
            config.transparency ? 'accent-bg' : 'bg-white/20'
          }`}
        >
          <span
            className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
              config.transparency ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>
    </div>
  );
};
