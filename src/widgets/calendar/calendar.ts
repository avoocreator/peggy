import { useSyncExternalStore } from 'react';
import { RawEvent, parseIcs } from './ics';
import { getState, mutate } from '../../store/store';
import { readCache, writeCache } from '../../store/persistence';
import { invoke, isTauri } from '../../lib/tauri';
import { T } from '../../lib/strings';

let raw: RawEvent[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const useCalendarEvents = (): RawEvent[] => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => raw);

export const normalizeUrl = (u: string) => u.trim().replace(/^webcal:\/\//i, 'https://');
export const maskUrl = (u: string) => (u.length > 34 ? u.slice(0, 22) + '…' + u.slice(-8) : u);

export async function loadCalendarCache(): Promise<void> {
  const t = await readCache('calendar');
  if (t) { try { raw = parseIcs(t); emit(); } catch { /* cache rusak diabaikan */ } }
}

async function fetchText(url: string): Promise<string> {
  if (isTauri) return invoke<string>('fetch_ical', { url });
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

/** Ambil iCal. URL lama tidak dihapus sebelum yang baru berhasil (lihat Settings). */
export async function syncCalendar(urlOverride?: string): Promise<{ ok: boolean; error?: string; count?: number }> {
  const url = normalizeUrlSafe(urlOverride ?? getState().data.calendar.icalUrl);
  if (!url) return { ok: false, error: 'URL kosong' };
  try {
    const text = await fetchText(url);
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('Isi bukan format iCal (URL salah?)');
    const parsed = parseIcs(text);
    raw = parsed; emit();
    await writeCache('calendar', text);
    mutate((d) => ({ ...d, calendar: { icalUrl: url, lastSyncAt: Date.now(), error: null } }));
    return { ok: true, count: parsed.length };
  } catch (e) {
    const msg = friendlyError(e);
    if (!urlOverride) mutate((d) => ({ ...d, calendar: { ...d.calendar, error: msg } }));
    return { ok: false, error: msg };
  }
}
const normalizeUrlSafe = (u: string) => (u ? normalizeUrl(u) : '');
function friendlyError(e: unknown): string {
  const s = String(e instanceof Error ? e.message : e);
  if (/BEGIN|iCal/i.test(s)) return 'URL tidak berisi kalender iCal. Cek lagi alamat rahasianya.';
  if (/404|403|410/.test(s)) return 'Alamat tidak dikenali (URL salah atau sudah direset).';
  if (/fetch|network|dns|connect|timed|resolve|offline/i.test(s)) return 'Tidak ada koneksi internet.';
  return 'Gagal sinkron: ' + s.slice(0, 80);
}

export function startCalendarSync(): () => void {
  loadCalendarCache().then(() => { if (getState().data.calendar.icalUrl) syncCalendar(); });
  const id = window.setInterval(() => { if (getState().data.calendar.icalUrl) syncCalendar(); }, 30 * 60_000);
  const onFocus = () => { const c = getState().data.calendar; if (c.icalUrl && (!c.lastSyncAt || Date.now() - c.lastSyncAt > 5 * 60_000)) syncCalendar(); };
  window.addEventListener('focus', onFocus);
  return () => { window.clearInterval(id); window.removeEventListener('focus', onFocus); };
}
export async function disconnectCalendar(): Promise<void> {
  raw = []; emit(); await writeCache('calendar', '');
  mutate((d) => ({ ...d, calendar: { icalUrl: '', lastSyncAt: null, error: null } }));
}
export { T };
