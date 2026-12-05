import { getState, mutate, subscribeData } from '../../store/store';
import { TimerMode, FocusState } from '../../store/schema';
import { audio, sfx } from '../../audio/engine';
import { award } from '../../store/rewards';
import { petReact, toast } from '../../store/actions';
import { nid } from '../../lib/ids';
import { dateKey } from '../../lib/date';
import { T } from '../../lib/strings';
import { isTauri } from '../../lib/tauri';

export const modeMinutes = (f: FocusState, m: TimerMode) => (m === 'focus' ? f.settings.focusMin : m === 'break' ? f.settings.breakMin : f.settings.longMin);
const modeMs = (f: FocusState, m: TimerMode) => modeMinutes(f, m) * 60_000;

export function startTimer(): void {
  mutate((d) => {
    const t = d.focus.timer;
    if (t.running) return d;
    const now = Date.now();
    return { ...d, focus: { ...d.focus, timer: { ...t, running: true, endAt: now + t.remainingMs, startedAt: t.startedAt ?? now } } };
  });
  sfx('radio-start');
}
export function pauseTimer(): void {
  mutate((d) => {
    const t = d.focus.timer;
    if (!t.running || t.endAt == null) return d;
    return { ...d, focus: { ...d.focus, timer: { ...t, running: false, endAt: null, remainingMs: Math.max(0, t.endAt - Date.now()) } } };
  });
  sfx('click');
}
export function toggleTimer(): void { getState().data.focus.timer.running ? pauseTimer() : startTimer(); }

/** Hentikan sesi lebih awal. Sesi fokus yang sudah berjalan dicatat sebagai tidak selesai (tanpa koin). */
export function resetTimer(): void {
  mutate((d) => {
    const f = d.focus; const t = f.timer;
    let sessions = f.sessions;
    if (t.mode === 'focus' && t.startedAt) {
      const elapsed = modeMs(f, 'focus') - (t.running && t.endAt ? Math.max(0, t.endAt - Date.now()) : t.remainingMs);
      if (elapsed >= 60_000) sessions = [...sessions, { id: nid('fs'), startedAt: t.startedAt, minutes: Math.floor(elapsed / 60000), completed: false }];
    }
    return { ...d, focus: { ...f, sessions, timer: { ...t, running: false, endAt: null, startedAt: null, remainingMs: modeMs(f, t.mode) } } };
  });
  sfx('click');
}
export function setMode(mode: TimerMode): void {
  mutate((d) => {
    const f = d.focus;
    return { ...d, focus: { ...f, timer: { ...f.timer, mode, running: false, endAt: null, startedAt: null, remainingMs: modeMs(f, mode) } } };
  });
  sfx('knob');
}
export const AMBIENT_ORDER = ['rain', 'cafe', 'brown', 'off'];
export function cycleAmbient(): void {
  mutate((d) => {
    const f = d.focus; const cur = f.settings.ambient;
    const list = [...AMBIENT_ORDER.slice(0, 3), ...(cur.startsWith('local:') ? [cur] : []), 'off'];
    const next = list[(list.indexOf(cur) + 1) % list.length];
    return { ...d, focus: { ...f, settings: { ...f.settings, ambient: next } } };
  });
  sfx('knob');
}
export function setFocusSettings(p: Partial<FocusState['settings']>): void {
  mutate((d) => {
    const f = d.focus; const s = { ...f.settings, ...p };
    const t = f.timer;
    const idle = !t.running && !t.startedAt;
    return { ...d, focus: { ...f, settings: s, timer: idle ? { ...t, remainingMs: modeMs({ ...f, settings: s }, t.mode) } : t } };
  });
}

async function notify(title: string, body: string): Promise<void> {
  if (!getState().data.settings.notifications) return;
  try {
    if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === 'granted';
      if (ok) n.sendNotification({ title, body });
    } else if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
  } catch { /* notifikasi opsional */ }
}

export function completeTimer(): void {
  const f0 = getState().data.focus;
  const t0 = f0.timer;
  if (!t0.running) return;
  const wasFocus = t0.mode === 'focus';
  let gotCoin = false;
  mutate((d) => {
    const f = d.focus; const t = f.timer;
    if (!t.running) return d;
    let nd = d; let sessions = f.sessions; let cycle = t.cycle;
    if (t.mode === 'focus') {
      const id = nid('fs');
      const minutes = f.settings.focusMin;
      sessions = [...sessions, { id, startedAt: t.startedAt ?? Date.now() - minutes * 60000, minutes, completed: true }];
      cycle += 1;
      if (minutes >= f.settings.minMinutes) { const r = award(d, 'pomodoro', id); nd = r.data; gotCoin = !!r.entry; }
    }
    const next: TimerMode = t.mode === 'focus' ? (cycle % f.settings.cyclesBeforeLong === 0 ? 'long' : 'break') : 'focus';
    const auto = f.settings.autoNext;
    const now = Date.now();
    const dur = modeMs(f, next);
    return { ...nd, focus: { ...nd.focus, sessions, timer: { mode: next, running: auto, endAt: auto ? now + dur : null, remainingMs: dur, startedAt: auto && next === 'focus' ? now : null, cycle: next === 'focus' && t.mode !== 'focus' ? cycle : cycle } } };
  });
  if (wasFocus) { sfx('chime'); petReact('happy'); if (gotCoin) window.setTimeout(() => sfx('coin'), 900); notify('Sesi fokus selesai', 'Waktunya rehat sebentar, pelan-pelan aja.'); toast('Sesi fokus selesai ✓'); }
  else { sfx('chime-soft'); notify('Rehat selesai', 'Siap mulai lagi kalau kamu siap.'); }
}

let timeout: number | undefined;
function schedule(): void {
  window.clearTimeout(timeout);
  const t = getState().data.focus.timer;
  if (t.running && t.endAt) timeout = window.setTimeout(check, Math.max(0, t.endAt - Date.now()) + 30);
}
function check(): void {
  const t = getState().data.focus.timer;
  if (t.running && t.endAt && Date.now() >= t.endAt) completeTimer();
  schedule();
}

function syncAmbient(): void {
  const { timer, settings } = getState().data.focus;
  const amb = settings.ambient;
  if (amb === 'off') { audio.stopAmbient(1.5); return; }
  if (timer.running && timer.mode === 'focus') audio.startAmbient(amb);
  else if (!timer.running && timer.mode === 'focus' && timer.startedAt) { audio.duckAmbient(1.4); }  // jeda: mengecil pelan
  else audio.stopAmbient(2.4);                                                                          // rehat atau idle: fade-out
}

/** Pengendali global: jadwal selesai (berbasis timestamp), ambient, dan pulih setelah sleep. */
export function startFocusController(): () => void {
  let prevSig = '';
  const un = subscribeData((d) => {
    const t = d.focus.timer;
    const sig = `${t.running}|${t.mode}|${t.endAt}|${d.focus.settings.ambient}|${!!t.startedAt}`;
    if (sig === prevSig) return;
    prevSig = sig;
    schedule(); syncAmbient();
  });
  const wake = () => { check(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  const poll = window.setInterval(check, 5000); // jaring pengaman setelah sleep/wake
  schedule();
  // setelah restart: bila timer sedang berjalan, lanjutkan ambient dan cek apakah sudah lewat
  check(); prevSig = ''; syncAmbient();
  return () => { un(); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); window.clearInterval(poll); window.clearTimeout(timeout); };
}

export const dayKeyOf = (ms: number) => dateKey(new Date(ms));
export { T };
