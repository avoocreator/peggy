import { useSyncExternalStore } from 'react';
import { getState } from '../../store/store';
import { readCache, writeCache } from '../../store/persistence';

export type Sky = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow';
export interface DailyForecast {
  date: string;
  sky: Sky;
  min: number;
  max: number;
}
export interface Weather {
  sky: Sky;
  temp: number | null;
  feelsLike?: number | null;
  humidity?: number | null;
  wind?: number | null;
  daily?: DailyForecast[];
  at: number;
  isDay: boolean | null;
}

let cur: Weather | null = null;
const subs = new Set<() => void>();
export const useWeather = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur);

export function codeToSky(c: number): Sky {
  if (c === 0 || c === 1) return 'clear';
  if (c === 2 || c === 3) return 'cloudy';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return 'cloudy';
}

export const SKY_LABEL: Record<Sky, string> = {
  clear: 'Cerah',
  cloudy: 'Berawan',
  rain: 'Hujan',
  storm: 'Badai Petir',
  fog: 'Berkabut',
  snow: 'Salju',
};

export async function geocode(q: string): Promise<{ name: string; lat: number; lon: number }[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=id&format=json`);
  const j = await r.json();
  return (j.results ?? []).map((x: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }) => ({ name: [x.name, x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
}

export async function refreshWeather(): Promise<void> {
  const loc = getState().data.settings.location;
  if (!loc) { cur = null; subs.forEach((f) => f()); return; }
  try {
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=5&timezone=auto`,
    );
    const j = await r.json();
    const d = j.daily;
    const daily: DailyForecast[] = Array.isArray(d?.time)
      ? d.time.slice(0, 4).map((dt: string, i: number) => ({
          date: dt,
          sky: codeToSky(d.weather_code?.[i] ?? 2),
          min: Math.round(d.temperature_2m_min?.[i] ?? 0),
          max: Math.round(d.temperature_2m_max?.[i] ?? 0),
        }))
      : [];
    cur = {
      sky: codeToSky(j.current.weather_code),
      temp: Math.round(j.current.temperature_2m),
      feelsLike: typeof j.current.apparent_temperature === 'number' ? Math.round(j.current.apparent_temperature) : null,
      humidity: typeof j.current.relative_humidity_2m === 'number' ? Math.round(j.current.relative_humidity_2m) : null,
      wind: typeof j.current.wind_speed_10m === 'number' ? Math.round(j.current.wind_speed_10m) : null,
      daily,
      at: Date.now(),
      isDay: !!j.current.is_day,
    };
    writeCache('weather', JSON.stringify(cur));
  } catch {}
  subs.forEach((f) => f());
}

export function startWeather(): () => void {
  readCache('weather').then((t) => { if (t) { try { cur = JSON.parse(t); subs.forEach((f) => f()); } catch {} } refreshWeather(); });
  const id = window.setInterval(refreshWeather, 30 * 60_000);
  return () => window.clearInterval(id);
}
