import { useSyncExternalStore } from 'react';
import { getState } from '../../store/store';
import { readCache, writeCache } from '../../store/persistence';

export type Sky = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog' | 'snow';
export interface Weather { sky: Sky; temp: number | null; at: number; isDay: boolean | null }
let cur: Weather | null = null;
const subs = new Set<() => void>();
export const useWeather = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur);

export function codeToSky(c: number): Sky {
  if (c === 0 || c === 1) return 'clear';
  if (c === 2 || c === 3) return 'cloudy';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if (c >= 71 && c <= 77 || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return 'cloudy';
}

export async function geocode(q: string): Promise<{ name: string; lat: number; lon: number }[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=id&format=json`);
  const j = await r.json();
  return (j.results ?? []).map((x: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }) => ({ name: [x.name, x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude }));
}

export async function refreshWeather(): Promise<void> {
  const loc = getState().data.settings.location;
  if (!loc) { cur = null; subs.forEach((f) => f()); return; }
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code,is_day&timezone=auto`);
    const j = await r.json();
    cur = { sky: codeToSky(j.current.weather_code), temp: Math.round(j.current.temperature_2m), at: Date.now(), isDay: !!j.current.is_day };
    writeCache('weather', JSON.stringify(cur));
  } catch { /* offline: pakai cache */ }
  subs.forEach((f) => f());
}

export function startWeather(): () => void {
  readCache('weather').then((t) => { if (t) { try { cur = JSON.parse(t); subs.forEach((f) => f()); } catch { /* abaikan */ } } refreshWeather(); });
  const id = window.setInterval(refreshWeather, 30 * 60_000);
  return () => window.clearInterval(id);
}
