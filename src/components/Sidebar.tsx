import React from 'react';
import {
  Brain,
  CloudSun,
  ExternalLink,
  Globe,
  Heart,
  Home,
  KeyRound,
  MessageSquare,
  Monitor,
  Settings,
  UserRound,
  Volume2,
} from 'lucide-react';
import type { NavPage } from '../types';
import { ButterflyLogo } from './ButterflyLogo';

const NAV_ITEMS: { id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'chat', label: 'AI Chat', icon: MessageSquare },
  { id: 'news', label: 'Global News', icon: Globe },
  { id: 'weather', label: 'Weather', icon: CloudSun },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'desktop', label: 'Android & Offline', icon: Monitor },
  { id: 'character', label: 'Character Studio', icon: UserRound },
  { id: 'voice', label: 'Voice Settings', icon: Volume2 },
  { id: 'api', label: 'API Configuration', icon: KeyRound },
  { id: 'settings', label: 'Application Settings', icon: Settings },
];

export const Sidebar: React.FC<{
  activePage: NavPage;
  onSelect: (page: NavPage) => void;
  isSpeaking: boolean;
  onOpenFloating?: () => void;
  width?: number;
}> = ({ activePage, onSelect, isSpeaking, onOpenFloating, width = 228 }) => {
  return (
    <aside
      style={{ width: `${width}px` }}
      className="flex flex-col shrink-0 h-full justify-between select-none"
    >
      {/* Brand Lockup */}
      <div className="pt-1 pb-3 px-2">
        <button
          type="button"
          onClick={() => onSelect('dashboard')}
          className="flex items-center gap-3 text-left group cursor-pointer w-full"
        >
          <ButterflyLogo className="w-11 h-11 shrink-0 transition-transform duration-200 group-hover:scale-105" />
          <div className="min-w-0">
            <h1 className="font-display text-[26px] font-semibold leading-none tracking-tight text-white drop-shadow-sm">
              Ella
            </h1>
            <p className="text-[11px] text-white/85 mt-1 truncate drop-shadow-sm">
              Your Personal AI Assistant ♡
            </p>
          </div>
        </button>
      </div>

      {/* Main Navigation Glass Panel */}
      <nav
        className="glass-panel rounded-2xl p-2 flex flex-col gap-0.5 flex-1 min-h-0 overflow-y-auto ella-scroll"
        aria-label="Primary navigation"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-all duration-150 text-left cursor-pointer whitespace-nowrap ${
                active
                  ? 'accent-nav-active text-white'
                  : 'text-white/90 hover:text-white hover:bg-white/15 border border-transparent'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  active ? 'bg-white/25 text-white' : 'text-white/85'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Companion Waveform Card + Floating Window option */}
      <div className="glass-panel rounded-2xl px-4 py-3 mt-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-400/45 to-pink-500/25 border border-white/25 flex items-center justify-center shrink-0">
              <Heart className="w-4 h-4 text-rose-100 fill-rose-200/85" />
            </div>
            <p className="text-[12px] leading-snug text-white/95 font-medium">
              Always here
              <br />
              to help you!
            </p>
          </div>
          {onOpenFloating && (
            <button
              type="button"
              onClick={onOpenFloating}
              title="Open Floating Desktop Mode"
              className="px-2 py-1 rounded-lg bg-white/16 hover:bg-white/28 border border-white/25 text-[10.5px] font-medium text-white flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              Float
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-[3px] h-5 mt-2.5 px-1" aria-hidden="true">
          {[14, 28, 18, 42, 65, 38, 86, 52, 96, 68, 40, 74, 30, 56, 22, 34, 16, 24, 12, 18].map(
            (height, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-full bg-gradient-to-t from-blue-400/70 via-sky-200/90 to-white transition-transform"
                style={{
                  height: `${Math.max(18, height)}%`,
                  animationName: isSpeaking ? 'ella-wave-bar' : 'none',
                  animationDuration: `${0.45 + (idx % 5) * 0.12}s`,
                  animationTimingFunction: 'ease-in-out',
                  animationIterationCount: 'infinite',
                  animationDelay: `${idx * 0.04}s`,
                  opacity: isSpeaking ? 0.95 : 0.72,
                }}
              />
            )
          )}
        </div>
      </div>
    </aside>
  );
};
