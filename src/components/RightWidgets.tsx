import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  ChevronRight,
  CloudSun,
  Droplets,
  Globe,
  RotateCcw,
  Wind,
  X,
} from 'lucide-react';
import type { NavPage, NewsItem, NotificationItem, WeatherData, WidgetId } from '../types';

const NewsThumb: React.FC<{ item: NewsItem; className?: string }> = ({
  item,
  className = 'w-[92px] aspect-[4/3]',
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`${className} rounded-xl border border-white/20 shrink-0 overflow-hidden bg-slate-900/40 flex items-center justify-center`}
    >
      {!failed && item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.title}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${item.gradient} flex items-center justify-center`}
        >
          <Globe className="w-5 h-5 text-white/80" />
        </div>
      )}
    </div>
  );
};

const CircularGauge: React.FC<{
  label: string;
  value: number;
  stroke: string;
  textColor: string;
}> = ({ label, value, stroke, textColor }) => {
  const radius = 29;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (value / 100) * circumference;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-[72px] h-[72px]">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 72 72">
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="5.5"
          />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke={stroke}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] text-white/65 leading-none">{label}</span>
          <span className={`text-[13px] font-semibold tabular-nums mt-0.5 leading-none ${textColor}`}>
            {value}%
          </span>
        </div>
      </div>
    </div>
  );
};

const RemoveWidgetBtn: React.FC<{ label: string; onRemove: () => void }> = ({ label, onRemove }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onRemove();
    }}
    title={`Remove ${label} widget`}
    aria-label={`Remove ${label} widget`}
    className="w-5 h-5 rounded-full bg-white/10 hover:bg-rose-500/70 text-white/75 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
  >
    <X className="w-3 h-3" />
  </button>
);

const RIGHT_WIDGET_LABELS: { id: WidgetId; label: string }[] = [
  { id: 'clock', label: 'Clock' },
  { id: 'weather', label: 'Weather' },
  { id: 'news', label: 'News' },
  { id: 'system', label: 'System' },
  { id: 'notifications', label: 'Alerts' },
];

export const RightWidgets: React.FC<{
  weather: WeatherData;
  news: NewsItem[];
  notifications: NotificationItem[];
  hiddenWidgets: WidgetId[];
  width?: number;
  onHideWidget: (id: WidgetId) => void;
  onRestoreWidget: (id: WidgetId) => void;
  onNavigate: (page: NavPage) => void;
  onSelectNews: (item: NewsItem) => void;
}> = ({
  weather,
  news,
  notifications,
  hiddenWidgets,
  width = 336,
  onHideWidget,
  onRestoreWidget,
  onNavigate,
  onSelectNews,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [metrics, setMetrics] = useState({ cpu: 18, mem: 36, disk: 68 });

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      setMetrics((prev) => ({
        cpu: Math.max(8, Math.min(72, prev.cpu + Math.round((Math.random() - 0.5) * 6))),
        mem: Math.max(28, Math.min(78, prev.mem + Math.round((Math.random() - 0.5) * 2))),
        disk: prev.disk,
      }));
    }, 5000);
    return () => window.clearInterval(t);
  }, []);

  const showClock = !hiddenWidgets.includes('clock');
  const showWeather = !hiddenWidgets.includes('weather');
  const showNews = !hiddenWidgets.includes('news');
  const showSystem = !hiddenWidgets.includes('system');
  const showNotifications = !hiddenWidgets.includes('notifications');

  const removedRight = RIGHT_WIDGET_LABELS.filter((w) => hiddenWidgets.includes(w.id));
  const anyVisible = showClock || showWeather || showNews || showSystem || showNotifications;

  if (!anyVisible) return null;

  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 flex flex-col gap-2.5 h-full overflow-y-auto ella-scroll pr-0.5"
    >
      {/* Quick Return Bar when any right-side widget was removed */}
      {removedRight.length > 0 && (
        <div className="glass-panel rounded-2xl px-3 py-2 flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="text-[10.5px] text-white/65 mr-0.5">Return:</span>
          {removedRight.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => onRestoreWidget(w.id)}
              className="px-2 py-0.5 rounded-lg bg-white/12 hover:bg-sky-500/40 border border-white/20 text-[10.5px] text-white flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              {w.label}
            </button>
          ))}
        </div>
      )}

      {/* Top Clock + Weather Row */}
      {(showClock || showWeather) && (
        <div className="grid grid-cols-12 gap-2.5 shrink-0">
          {showClock && (
            <div
              className={`${
                showWeather ? 'col-span-5' : 'col-span-12'
              } glass-panel rounded-2xl p-3.5 flex flex-col justify-center relative group`}
            >
              <div className="absolute top-2 right-2 opacity-75 group-hover:opacity-100 transition-opacity">
                <RemoveWidgetBtn label="Clock" onRemove={() => onHideWidget('clock')} />
              </div>
              <div className="font-display text-[34px] font-medium leading-none tracking-tight text-white tabular-nums pr-4">
                {timeStr}
              </div>
              <div className="text-[12px] text-white/80 mt-2 truncate">{dateStr}</div>
            </div>
          )}

          {showWeather && (
            <div
              className={`${
                showClock ? 'col-span-7' : 'col-span-12'
              } glass-panel rounded-2xl p-3.5 text-left hover:bg-white/[0.14] transition-colors relative group`}
            >
              <div className="absolute top-2 right-2 z-10 opacity-75 group-hover:opacity-100 transition-opacity">
                <RemoveWidgetBtn label="Weather" onRemove={() => onHideWidget('weather')} />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('weather')}
                className="w-full text-left cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2 pr-5">
                  <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-200/25 flex items-center justify-center shrink-0">
                    <CloudSun className="w-6 h-6 text-amber-200" />
                  </div>
                  <div className="text-right min-w-0">
                    <div className="font-display text-[26px] font-medium leading-none text-white tabular-nums">
                      {weather.temp}°C
                    </div>
                    <div className="text-[11.5px] text-white/90 truncate mt-1">{weather.condition}</div>
                    <div className="text-[11px] text-white/65 truncate">
                      {weather.city}, {weather.country}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-white/75 mt-2.5 pt-2 border-t border-white/12 tabular-nums">
                  <span>
                    H: {weather.high}° L: {weather.low}°
                  </span>
                  <span className="flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-sky-300" />
                    {weather.humidity}%
                  </span>
                  <span className="flex items-center gap-1">
                    <Wind className="w-3 h-3 text-white/65" />
                    {weather.windKmh} km/h
                  </span>
                </div>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Global News Widget */}
      {showNews && (
        <div className="glass-panel rounded-2xl p-3.5 shrink-0">
          <div className="flex items-center justify-between mb-3 gap-2">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-200" />
              <h2 className="text-[14px] font-semibold text-white">Global News</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('news')}
                className="flex items-center gap-1 text-[12px] text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                See All
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <RemoveWidgetBtn label="Global News" onRemove={() => onHideWidget('news')} />
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {news.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNews(item)}
                className="flex items-center gap-3 p-1.5 -mx-1.5 rounded-xl hover:bg-white/10 transition-colors text-left cursor-pointer group"
              >
                <NewsThumb item={item} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-white/95 leading-snug line-clamp-2">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-white/55 mt-0.5 truncate">
                    {item.source} · {item.publishedAt}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* System Status Gauges */}
      {showSystem && (
        <div className="glass-panel rounded-2xl p-4 text-left hover:bg-white/[0.11] transition-colors shrink-0 relative">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => onNavigate('system')}
              className="flex items-center gap-2 cursor-pointer text-left flex-1"
            >
              <Activity className="w-4 h-4 text-sky-200" />
              <h2 className="text-[14px] font-semibold text-white">System Status</h2>
              <ChevronRight className="w-4 h-4 text-white/55" />
            </button>
            <RemoveWidgetBtn label="System Status" onRemove={() => onHideWidget('system')} />
          </div>
          <button
            type="button"
            onClick={() => onNavigate('system')}
            className="w-full grid grid-cols-3 gap-2 cursor-pointer"
          >
            <CircularGauge label="CPU" value={metrics.cpu} stroke="#34d399" textColor="text-sky-200" />
            <CircularGauge label="Memory" value={metrics.mem} stroke="#60a5fa" textColor="text-blue-200" />
            <CircularGauge label="Storage" value={metrics.disk} stroke="#a78bfa" textColor="text-violet-200" />
          </button>
        </div>
      )}

      {/* Recent Notifications */}
      {showNotifications && (
        <div className="glass-panel rounded-2xl p-4 shrink-0">
          <div className="flex items-center justify-between mb-2.5 gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-white/85" />
              <h2 className="text-[14px] font-semibold text-white">Recent Notifications</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="flex items-center gap-1 text-[12px] text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                See All
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <RemoveWidgetBtn
                label="Notifications"
                onRemove={() => onHideWidget('notifications')}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {notifications.slice(0, 2).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onNavigate('notifications')}
                className="flex items-center justify-between gap-2 text-left py-1 hover:bg-white/5 rounded-lg px-1 -mx-1 transition-colors cursor-pointer"
              >
                <span className="text-[12.5px] text-white/85 truncate">{n.title}</span>
                <span className="text-[11px] text-white/50 whitespace-nowrap shrink-0 tabular-nums">
                  {n.timeLabel}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};
