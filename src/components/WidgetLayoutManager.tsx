import React from 'react';
import { Eye, EyeOff, LayoutGrid, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { WidgetId } from '../types';

const WIDGET_ITEMS: { id: WidgetId; label: string }[] = [
  { id: 'clock', label: 'Clock' },
  { id: 'weather', label: 'Weather' },
  { id: 'news', label: 'Global News' },
  { id: 'system', label: 'System Status' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'speechBubble', label: 'Speech Bubble' },
  { id: 'quickActions', label: 'Quick Actions' },
];

export const WidgetLayoutManager: React.FC<{
  open: boolean;
  hiddenWidgets: WidgetId[];
  uiScale: number;
  isPortraitHidden: boolean;
  onToggleWidget: (id: WidgetId) => void;
  onRestoreAll: () => void;
  onChangeScale: (scale: number) => void;
  onResetLayout: () => void;
  onClose: () => void;
}> = ({
  open,
  hiddenWidgets,
  uiScale,
  isPortraitHidden,
  onToggleWidget,
  onRestoreAll,
  onChangeScale,
  onResetLayout,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="pointer-events-auto fixed top-12 right-3 sm:right-5 z-[95] w-[300px] glass-panel-strong rounded-2xl p-4 text-white shadow-2xl border border-white/25 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/90 flex items-center gap-1.5">
          <LayoutGrid className="w-3.5 h-3.5 text-sky-300" />
          Widgets &amp; Resizable UI
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
          aria-label="Close widget manager"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {isPortraitHidden && (
        <p className="text-[11px] text-amber-200 bg-amber-500/15 border border-amber-300/25 rounded-xl px-2.5 py-1.5">
          Portrait orientation active — widgets are auto-hidden on portrait screens.
        </p>
      )}

      <div className="space-y-1.5">
        {WIDGET_ITEMS.map((item) => {
          const visible = !hiddenWidgets.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggleWidget(item.id)}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/25 hover:bg-white/12 border border-white/10 text-xs cursor-pointer transition-colors"
            >
              <span className={visible ? 'text-white font-medium' : 'text-white/55'}>
                {item.label}
              </span>
              <span
                className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg ${
                  visible
                    ? 'bg-emerald-500/25 text-emerald-200'
                    : 'bg-white/10 text-white/65'
                }`}
              >
                {visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                {visible ? 'Shown' : 'Removed'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="pt-2 border-t border-white/12 space-y-2">
        <div className="flex items-center justify-between text-xs text-white/80">
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-300" />
            UI Size Scale
          </span>
          <span className="font-mono-tabular text-sky-200">{Math.round(uiScale * 100)}%</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[0.85, 0.95, 1.0, 1.12].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChangeScale(s)}
              className={`py-1.5 rounded-lg text-[11px] font-medium cursor-pointer border ${
                Math.abs(uiScale - s) < 0.02
                  ? 'accent-bg border-white/30 text-white'
                  : 'bg-white/10 border-white/15 text-white/80 hover:text-white'
              }`}
            >
              {Math.round(s * 100)}%
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={onRestoreAll}
          className="py-2 rounded-xl accent-bg hover:brightness-110 text-[11.5px] font-semibold text-white flex items-center justify-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Return All
        </button>
        <button
          type="button"
          onClick={onResetLayout}
          className="py-2 rounded-xl bg-white/12 hover:bg-white/20 text-[11.5px] font-medium text-white cursor-pointer"
        >
          Reset Sizes
        </button>
      </div>
    </div>
  );
};
