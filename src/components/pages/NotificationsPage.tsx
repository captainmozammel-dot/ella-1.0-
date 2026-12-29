import React from 'react';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import type { NotificationItem } from '../../types';

export const NotificationsPage: React.FC<{
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onClearAll: () => void;
}> = ({ notifications, onMarkAllRead, onClearAll }) => {
  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Notifications</h2>
          <p className="text-xs text-white/60">
            {notifications.filter((n) => !n.read).length} unread · {notifications.length} total
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-rose-500/25 text-xs font-medium text-white/85 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear all
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-2.5">
        {notifications.length === 0 ? (
          <div className="text-center py-12 text-sm text-white/60">
            <Bell className="w-6 h-6 mx-auto mb-2 opacity-50" />
            No notifications right now.
          </div>
        ) : (
          notifications.map((item) => (
            <div
              key={item.id}
              className={`p-3.5 rounded-2xl border flex items-start justify-between gap-4 ${
                item.read
                  ? 'bg-black/18 border-white/8 opacity-75'
                  : 'bg-black/30 border-white/16'
              }`}
            >
              <div>
                <p className="text-sm font-medium text-white">{item.title}</p>
                <p className="text-xs text-white/70 mt-0.5 leading-relaxed">{item.detail}</p>
                <p className="text-[11px] text-white/45 mt-1 capitalize">
                  {item.category} · {item.timeLabel}
                </p>
              </div>
              {!item.read && (
                <span className="text-[11px] font-medium text-sky-300 shrink-0">New</span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
