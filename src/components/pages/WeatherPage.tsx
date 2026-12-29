import React from 'react';
import { CloudSun, Droplets, MapPin, RefreshCw, Thermometer, Wind } from 'lucide-react';
import type { WeatherData } from '../../types';

const CITIES = ['Dhaka', 'Chattogram', 'Sylhet', 'Rajshahi', 'London', 'Tokyo'];

export const WeatherPage: React.FC<{
  weather: WeatherData;
  onSelectCity: (city: string) => void;
  onRefresh: () => void;
  loading: boolean;
}> = ({ weather, onSelectCity, onRefresh, loading }) => {
  return (
    <div className="glass-panel rounded-3xl flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Weather</h2>
          <p className="text-xs text-white/60">
            {weather.source === 'live' ? 'Live from Open-Meteo' : 'Offline default snapshot'} · Updated {weather.updatedAt}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-medium text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ella-scroll p-5 space-y-5">
        {/* City switcher */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {CITIES.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => onSelectCity(city)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                weather.city === city
                  ? 'accent-bg text-white'
                  : 'bg-white/8 text-white/75 hover:bg-white/15 hover:text-white'
              }`}
            >
              {city}
            </button>
          ))}
        </div>

        {/* Hero Weather Block */}
        <div className="p-5 rounded-2xl bg-black/28 border border-white/12 flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border border-amber-200/25 flex items-center justify-center">
              <CloudSun className="w-10 h-10 text-amber-200" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-sm text-white/75">
                <MapPin className="w-3.5 h-3.5" />
                {weather.city}, {weather.country}
              </div>
              <div className="font-display text-5xl font-medium text-white tabular-nums mt-0.5">
                {weather.temp}°C
              </div>
              <p className="text-sm text-white/80 mt-0.5">{weather.condition}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-5 text-sm">
            <div>
              <p className="text-xs text-white/55 flex items-center gap-1">
                <Thermometer className="w-3.5 h-3.5" /> Feels like
              </p>
              <p className="text-base font-semibold text-white tabular-nums mt-1">
                {weather.feelsLike}°C
              </p>
            </div>
            <div>
              <p className="text-xs text-white/55 flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-sky-300" /> Humidity
              </p>
              <p className="text-base font-semibold text-white tabular-nums mt-1">
                {weather.humidity}%
              </p>
            </div>
            <div>
              <p className="text-xs text-white/55 flex items-center gap-1">
                <Wind className="w-3.5 h-3.5" /> Wind
              </p>
              <p className="text-base font-semibold text-white tabular-nums mt-1">
                {weather.windKmh} km/h
              </p>
            </div>
          </div>
        </div>

        {/* Hourly Strip */}
        <div>
          <h3 className="text-sm font-semibold text-white mb-2.5">Next Hours</h3>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {weather.hourly.map((slot) => (
              <div
                key={slot.time}
                className="p-3 rounded-xl bg-black/22 border border-white/10 text-center"
              >
                <div className="text-[11px] text-white/60 tabular-nums">{slot.time}</div>
                <div className="text-base font-semibold text-white tabular-nums mt-1.5">
                  {slot.temp}°
                </div>
                <div className="text-[10.5px] text-white/60 mt-1 truncate">{slot.condition}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 7-day Forecast */}
        <div>
          <h3 className="text-sm font-semibold text-white mb-2.5">7-Day Forecast</h3>
          <div className="divide-y divide-white/10 rounded-2xl bg-black/22 border border-white/10 overflow-hidden">
            {weather.daily.map((d) => (
              <div key={d.day} className="px-4 py-2.5 flex items-center justify-between text-sm">
                <span className="font-medium text-white w-20">{d.day}</span>
                <span className="text-white/70 flex-1">{d.condition}</span>
                <span className="tabular-nums text-white/90 font-medium">
                  {d.high}° / <span className="text-white/55">{d.low}°</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
