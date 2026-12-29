import React from 'react';
import {
  CloudSun,
  MessageSquare,
  Mic,
  Newspaper,
  ScanSearch,
  SendHorizontal,
  Smartphone,
  Sparkles,
  Video,
} from 'lucide-react';
import type { ConnectionStatus, DockMode, NavPage } from '../types';

interface ChatDockProps {
  mode: DockMode;
  onModeChange: (mode: DockMode) => void;
  input: string;
  onInputChange: (val: string) => void;
  onSubmit: () => void;
  isListening: boolean;
  onToggleMic: () => void;
  onStartLiveCall: () => void;
  status: ConnectionStatus;
  onStatusClick: () => void;
  onQuickAction: (action: 'circle' | 'weather' | 'news' | 'android') => void;
  onNavigate: (page: NavPage) => void;
  showQuickActions?: boolean;
}

const STATUS_META: Record<ConnectionStatus, { label: string; dot: string }> = {
  online: { label: 'Online', dot: 'bg-emerald-400' },
  'no-key': { label: 'Offline Ready', dot: 'bg-amber-400' },
  error: { label: 'Offline Ready', dot: 'bg-rose-400' },
};

export const ChatDock: React.FC<ChatDockProps> = ({
  mode,
  onModeChange,
  input,
  onInputChange,
  onSubmit,
  isListening,
  onToggleMic,
  onStartLiveCall,
  status,
  onStatusClick,
  onQuickAction,
  showQuickActions = true,
}) => {
  const statusInfo = STATUS_META[status];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="flex flex-col gap-2 shrink-0 pt-1">
      {/* Main glass prompt bar */}
      <div className="glass-panel rounded-2xl px-3 pt-2 pb-2.5">
        {/* Top-left compact mode tabs + Live Video Call trigger */}
        <div className="flex items-center justify-between gap-2 mb-2 overflow-x-auto ella-scroll">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-white/10 border border-white/20 shrink-0">
            {(
              [
                { id: 'chat', label: 'Chat', icon: MessageSquare },
                { id: 'voice', label: 'Voice', icon: Mic },
                { id: 'assistant', label: 'Offline AI', icon: Sparkles },
                { id: 'call', label: 'Video Call', icon: Video },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onModeChange(id);
                  if (id === 'call') onStartLiveCall();
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer whitespace-nowrap min-h-[34px] ${
                  mode === id
                    ? 'bg-white/25 text-white shadow-sm'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Input row */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer border ${
              isListening
                ? 'bg-rose-500/85 border-rose-200 text-white shadow-lg shadow-rose-500/35'
                : 'bg-gradient-to-br from-blue-300/30 to-white/15 hover:from-blue-300/45 hover:to-white/25 border-white/30 text-blue-100 shadow-inner'
            }`}
            aria-label={isListening ? 'Stop listening' : 'Start voice input'}
            title={isListening ? 'Listening… click to stop' : 'Voice input (EN / BN)'}
          >
            <Mic className="w-5 h-5" />
          </button>

          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                mode === 'voice'
                  ? 'Speak or type: time, alarm, note, call, EN / বাংলা...'
                  : 'Ask Ella or say "Set alarm 7 AM", "Circle to search"...'
              }
              className="w-full bg-slate-950/18 border border-white/22 rounded-xl pl-3.5 pr-24 py-3 text-[13.5px] sm:text-[14px] text-white placeholder:text-white/65 focus:outline-none focus:border-white/40 transition-colors"
            />
            <button
              type="button"
              onClick={onStatusClick}
              title="Open API Configuration"
              className="hidden sm:flex absolute right-2 bottom-1.5 items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-950/32 hover:bg-slate-950/48 border border-white/22 text-[11px] font-medium text-white/95 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className={`w-2 h-2 rounded-full ${statusInfo.dot}`} />
              {statusInfo.label}
            </button>
          </div>

          <button
            type="button"
            onClick={onSubmit}
            className="w-11 h-11 rounded-full bg-white/80 hover:bg-white border border-white/40 flex items-center justify-center text-blue-700 shrink-0 transition-all shadow-md cursor-pointer"
            aria-label="Send message"
            title="Send message"
          >
            <SendHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* 4 Quick Action Cards (44px+ touch & TV-focusable) */}
      {showQuickActions && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              { id: 'circle', label: 'Circle Search', icon: ScanSearch },
              { id: 'android', label: 'Android Hub', icon: Smartphone },
              { id: 'weather', label: 'Weather', icon: CloudSun },
              { id: 'news', label: 'Latest News', icon: Newspaper },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onQuickAction(id)}
              className="glass-panel rounded-2xl py-2.5 px-3 flex flex-col items-center justify-center gap-1 hover:bg-white/[0.16] transition-all cursor-pointer group min-h-[54px]"
            >
              <Icon className="w-5 h-5 text-white/95 group-hover:scale-105 transition-transform" />
              <span className="text-[11.5px] sm:text-[12px] font-medium text-white/95 whitespace-nowrap">
                {label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
