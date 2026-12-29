import React, { useEffect, useState } from 'react';
import {
  AlarmClock,
  Lock,
  Moon,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Power,
  Sparkles,
  Unlock,
} from 'lucide-react';
import type { AlarmItem, IncomingCallState } from '../types';
import { ButterflyLogo } from './ButterflyLogo';

export const IncomingCallOverlay: React.FC<{
  call: IncomingCallState | null;
  onAnswer: () => void;
  onDecline: () => void;
  onEnd: () => void;
}> = ({ call, onAnswer, onDecline, onEnd }) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!call || call.status !== 'answered') {
      setElapsed(0);
      return;
    }
    const start = call.startedAt || Date.now();
    const t = window.setInterval(() => {
      setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    }, 1000);
    return () => window.clearInterval(t);
  }, [call]);

  if (!call || call.status === 'declined' || call.status === 'ended') return null;

  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const secs = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="fixed top-12 left-1/2 -translate-x-1/2 z-[115] w-[92vw] max-w-md glass-panel-strong rounded-3xl p-4 border border-emerald-300/35 shadow-2xl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              call.status === 'ringing'
                ? 'bg-emerald-500/35 border border-emerald-300/45 animate-pulse'
                : 'bg-sky-500/35 border border-sky-300/45'
            }`}
          >
            {call.status === 'ringing' ? (
              <PhoneIncoming className="w-5 h-5 text-emerald-200" />
            ) : (
              <Phone className="w-5 h-5 text-sky-200" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-emerald-200 font-semibold">
              {call.platform} · Offline Call Assistant
            </p>
            <p className="text-sm font-semibold text-white truncate">{call.callerName}</p>
            <p className="text-xs text-white/70 truncate">
              {call.status === 'ringing'
                ? `${call.callerNumber} · Say "Answer call" or tap`
                : `Connected offline speakerphone · ${mins}:${secs}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {call.status === 'ringing' ? (
            <>
              <button
                type="button"
                onClick={onDecline}
                className="w-11 h-11 rounded-full bg-rose-500/85 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer shadow-lg"
                aria-label="Decline call"
                title="Decline call"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onAnswer}
                className="w-11 h-11 rounded-full bg-emerald-500/90 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer shadow-lg"
                aria-label="Answer call"
                title="Answer call offline"
              >
                <Phone className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onEnd}
              className="px-3.5 py-2.5 rounded-full bg-rose-500/85 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              End
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const AlarmRingingOverlay: React.FC<{
  alarm: AlarmItem | null;
  onDismiss: () => void;
  onSnooze: () => void;
}> = ({ alarm, onDismiss, onSnooze }) => {
  if (!alarm) return null;

  return (
    <div className="fixed inset-0 z-[135] flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <div className="glass-panel-strong rounded-3xl max-w-sm w-full p-6 text-center text-white border border-amber-300/35 shadow-2xl space-y-4">
        <div className="w-16 h-16 mx-auto rounded-full bg-amber-400/25 border border-amber-300/45 flex items-center justify-center animate-bounce">
          <AlarmClock className="w-8 h-8 text-amber-200" />
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-amber-200 font-semibold">
            Offline Alarm Ringing
          </p>
          <p className="font-display text-4xl font-semibold tabular-nums mt-1">{alarm.time24}</p>
          <p className="text-sm text-white/85 mt-1">{alarm.label}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={onSnooze}
            className="py-3 rounded-xl bg-white/14 hover:bg-white/22 text-xs font-semibold text-white cursor-pointer min-h-[44px]"
          >
            Snooze 5m
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="py-3 rounded-xl accent-bg hover:brightness-110 text-xs font-semibold text-white cursor-pointer min-h-[44px]"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};

export const SleepModeOverlay: React.FC<{
  sleeping: boolean;
  onWake: () => void;
}> = ({ sleeping, onWake }) => {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    if (!sleeping) return;
    const t = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 10_000);
    return () => window.clearInterval(t);
  }, [sleeping]);

  if (!sleeping) return null;

  return (
    <div
      onClick={onWake}
      onKeyDown={onWake}
      tabIndex={0}
      role="button"
      aria-label="Wake Ella from sleep mode"
      className="fixed inset-0 z-[140] bg-[#060811]/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center cursor-pointer select-none"
    >
      <div className="w-16 h-16 rounded-full bg-indigo-500/18 border border-indigo-300/25 flex items-center justify-center mb-4 animate-pulse">
        <Moon className="w-8 h-8 text-indigo-200" />
      </div>
      <p className="font-display text-5xl sm:text-6xl font-light text-white/90 tabular-nums">{clock}</p>
      <p className="text-sm text-indigo-100/80 mt-3">
        Ella is in Offline Power-Save Sleep Mode
      </p>
      <p className="text-xs text-white/50 mt-1">
        Network polling and microphone paused · Tap anywhere or press Enter to wake
      </p>
    </div>
  );
};

export const SessionShutdownOverlay: React.FC<{
  terminated: boolean;
  onRestart: () => void;
}> = ({ terminated, onRestart }) => {
  if (!terminated) return null;

  return (
    <div className="fixed inset-0 z-[145] bg-[#080a12]/97 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center">
      <ButterflyLogo className="w-16 h-16 mb-4 opacity-80" />
      <h2 className="font-display text-2xl font-semibold text-white">Ella Session Ended</h2>
      <p className="text-xs sm:text-sm text-white/65 max-w-sm mt-2 leading-relaxed">
        Active voice listeners, calls, and background streams were cleanly shut down by your voice command.
      </p>
      <button
        type="button"
        onClick={onRestart}
        autoFocus
        className="mt-6 px-6 py-3 rounded-2xl accent-bg hover:brightness-110 text-sm font-semibold text-white flex items-center gap-2 cursor-pointer shadow-lg min-h-[48px]"
      >
        <Power className="w-4 h-4" />
        Wake Ella Assistant
      </button>
    </div>
  );
};

export const DeviceLockedOverlay: React.FC<{
  locked: boolean;
  configuredPin: string;
  onUnlock: () => void;
}> = ({ locked, configuredPin, onUnlock }) => {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');

  if (!locked) return null;

  const tryUnlock = () => {
    if (pin.trim() === (configuredPin || '1234')) {
      setPin('');
      setErr('');
      onUnlock();
    } else {
      setErr('Incorrect PIN');
    }
  };

  return (
    <div className="fixed inset-0 z-[150] bg-[#05070e]/98 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center">
      <div className="glass-panel-strong rounded-3xl max-w-xs w-full p-6 space-y-4 border border-white/20">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/20 border border-sky-300/35 flex items-center justify-center">
          <Lock className="w-6 h-6 text-sky-200" />
        </div>
        <div>
          <h3 className="font-display text-lg font-semibold text-white">Device Locked by Ella</h3>
          <p className="text-xs text-white/60 mt-1">
            Enter PIN (default {configuredPin || '1234'}) to unlock interface
          </p>
        </div>
        <input
          type="password"
          inputMode="numeric"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') tryUnlock();
          }}
          placeholder="PIN"
          autoFocus
          className="w-full bg-black/50 border border-white/20 rounded-xl px-3.5 py-2.5 text-center text-white tracking-widest focus:outline-none focus:border-sky-400"
        />
        {err && <p className="text-xs text-rose-300">{err}</p>}
        <button
          type="button"
          onClick={tryUnlock}
          className="w-full py-2.5 rounded-xl accent-bg text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
        >
          <Unlock className="w-3.5 h-3.5" />
          Unlock
        </button>
      </div>
      <div className="mt-4 flex items-center gap-1.5 text-[11px] text-white/40">
        <Sparkles className="w-3 h-3" />
        <span>Authenticated lock executed</span>
      </div>
    </div>
  );
};
