/**
 * Parser iCal (VEVENT) + ekspansi RRULE + zona waktu (Intl).
 * Mendukung: DTSTART/DTEND (UTC, TZID, DATE, floating), DURATION, RRULE
 * (DAILY/WEEKLY/MONTHLY/YEARLY, INTERVAL, COUNT, UNTIL, BYDAY dengan ordinal,
 * BYMONTHDAY, BYMONTH), EXDATE, RECURRENCE-ID, STATUS:CANCELLED.
 */
export interface RawEvent {
  uid: string; title: string; allDay: boolean;
  start: Wall; end: Wall | null; durMs: number | null;
  rrule: Record<string, string> | null; exdates: number[]; overrideOf: number | null; cancelled: boolean;
}
export interface Wall { y: number; mo: number; d: number; h: number; mi: number; s: number; tz: string | null /* null = floating/lokal, 'UTC', atau IANA */ }
export interface Instance { uid: string; title: string; allDay: boolean; start: number; end: number }

function unfold(t: string): string[] {
  const raw = t.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  for (const l of raw) { if ((l.startsWith(' ') || l.startsWith('\t')) && out.length) out[out.length - 1] += l.slice(1); else out.push(l); }
  return out;
}
function unescapeText(s: string): string { return s.replace(/\\n/gi, ' ').replace(/\\,/g, ',').replace(/\;/g, ';').replace(/\\\\/g, '\\'); }

function parseLine(l: string): { name: string; params: Record<string, string>; value: string } | null {
  const i = l.indexOf(':'); if (i < 0) return null;
  // titik dua di dalam parameter berkutip jarang terjadi; abaikan
  const head = l.slice(0, i), value = l.slice(i + 1);
  const [name, ...ps] = head.split(';');
  const params: Record<string, string> = {};
  for (const p of ps) { const [k, v] = p.split('='); if (k) params[k.toUpperCase()] = (v ?? '').replace(/"/g, ''); }
  return { name: name.toUpperCase(), params, value };
}

function parseWall(value: string, params: Record<string, string>): { w: Wall; allDay: boolean } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const allDay = params.VALUE === 'DATE' || m[4] === undefined;
  const tz = m[7] ? 'UTC' : params.TZID ?? null;
  return { allDay, w: { y: +m[1], mo: +m[2], d: +m[3], h: +(m[4] ?? 0), mi: +(m[5] ?? 0), s: +(m[6] ?? 0), tz: allDay ? null : tz } };
}

const tzCache = new Map<string, Intl.DateTimeFormat | null>();
function fmtFor(tz: string): Intl.DateTimeFormat | null {
  if (tzCache.has(tz)) return tzCache.get(tz)!;
  let f: Intl.DateTimeFormat | null = null;
  try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { f = null; }
  tzCache.set(tz, f); return f;
}
function offsetAt(epoch: number, tz: string): number {
  const f = fmtFor(tz); if (!f) return 0;
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(epoch))) if (x.type !== 'literal') p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(epoch / 1000) * 1000;
}
/** Waktu dinding di zona tz -> epoch ms. null/floating = zona lokal perangkat. */
export function wallToEpoch(w: Wall): number {
  if (w.tz === 'UTC') return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  if (!w.tz || !fmtFor(w.tz)) return new Date(w.y, w.mo - 1, w.d, w.h, w.mi, w.s).getTime();
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  let e = guess - offsetAt(guess, w.tz);
  e = guess - offsetAt(e, w.tz); // koreksi di sekitar DST
  return e;
}

export function parseIcs(text: string): RawEvent[] {
  const lines = unfold(text);
  const out: RawEvent[] = [];
  let cur: Partial<RawEvent> & { exd: number[] } | null = null;
  let depth = 0;
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') { cur = { exd: [], uid: '', title: '', rrule: null, overrideOf: null, cancelled: false, durMs: null, end: null }; depth = 1; continue; }
    if (l === 'END:VEVENT') {
      if (cur && cur.start) out.push({ uid: cur.uid || String(out.length), title: cur.title || '(tanpa judul)', allDay: !!cur.allDay, start: cur.start, end: cur.end ?? null, durMs: cur.durMs ?? null, rrule: cur.rrule ?? null, exdates: cur.exd, overrideOf: cur.overrideOf ?? null, cancelled: !!cur.cancelled });
      cur = null; depth = 0; continue;
    }
    if (!cur) continue;
    if (l.startsWith('BEGIN:')) { depth++; continue; }
    if (l.startsWith('END:')) { depth--; continue; }
    if (depth > 1) continue; // VALARM dll
    const p = parseLine(l); if (!p) continue;
    switch (p.name) {
      case 'UID': cur.uid = p.value; break;
      case 'SUMMARY': cur.title = unescapeText(p.value); break;
      case 'STATUS': cur.cancelled = p.value.toUpperCase() === 'CANCELLED'; break;
      case 'DTSTART': { const r = parseWall(p.value, p.params); if (r) { cur.start = r.w; cur.allDay = r.allDay; } break; }
      case 'DTEND': { const r = parseWall(p.value, p.params); if (r) cur.end = r.w; break; }
      case 'DURATION': { const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(p.value); if (m) cur.durMs = ((+(m[1] ?? 0)) * 7 * 86400 + (+(m[2] ?? 0)) * 86400 + (+(m[3] ?? 0)) * 3600 + (+(m[4] ?? 0)) * 60 + (+(m[5] ?? 0))) * 1000; break; }
      case 'RRULE': { const r: Record<string, string> = {}; for (const kv of p.value.split(';')) { const [k, v] = kv.split('='); if (k) r[k.toUpperCase()] = v ?? ''; } cur.rrule = r; break; }
      case 'EXDATE': for (const v of p.value.split(',')) { const r = parseWall(v, p.params); if (r) cur.exd.push(r.allDay ? Date.UTC(r.w.y, r.w.mo - 1, r.w.d) : wallToEpoch(r.w.tz ? r.w : { ...r.w, tz: cur.start?.tz ?? null })); } break;
      case 'RECURRENCE-ID': { const r = parseWall(p.value, p.params); if (r) cur.overrideOf = r.allDay ? Date.UTC(r.w.y, r.w.mo - 1, r.w.d) : wallToEpoch(r.w.tz ? r.w : { ...r.w, tz: cur.start?.tz ?? null }); break; }
    }
  }
  return out;
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12
const dow = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

/** Hari-hari (y,m,d) yang dihasilkan satu periode RRULE. */
function periodDays(freq: string, k: number, interval: number, st: Wall, r: Record<string, string>, wkst: number): [number, number, number][] {
  const byday = r.BYDAY ? r.BYDAY.split(',').map((s) => { const m = /^([+-]?\d+)?([A-Z]{2})$/.exec(s.trim())!; return { n: m?.[1] ? +m[1] : 0, d: DAYS.indexOf(m?.[2]) }; }) : null;
  const bymd = r.BYMONTHDAY ? r.BYMONTHDAY.split(',').map(Number) : null;
  const bymo = r.BYMONTH ? r.BYMONTH.split(',').map(Number) : null;
  const res: [number, number, number][] = [];
  const nth = (y: number, m: number, wd: number, n: number): number | null => {
    const days: number[] = []; for (let d = 1; d <= dim(y, m); d++) if (dow(y, m, d) === wd) days.push(d);
    const i = n > 0 ? n - 1 : days.length + n; return days[i] ?? null;
  };
  if (freq === 'DAILY') {
    const t = new Date(Date.UTC(st.y, st.mo - 1, st.d + k * interval));
    const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    if ((!byday || byday.some((b) => b.d === t.getUTCDay())) && (!bymo || bymo.includes(m)) && (!bymd || bymd.includes(d))) res.push([y, m, d]);
  } else if (freq === 'WEEKLY') {
    const sd = new Date(Date.UTC(st.y, st.mo - 1, st.d));
    const back = (sd.getUTCDay() - wkst + 7) % 7;
    const ws = Date.UTC(st.y, st.mo - 1, st.d - back + k * interval * 7);
    const days = byday ? byday.map((b) => b.d) : [sd.getUTCDay()];
    for (const wd of days.sort((a, b) => ((a - wkst + 7) % 7) - ((b - wkst + 7) % 7))) {
      const t = new Date(ws + ((wd - wkst + 7) % 7) * 86400000);
      res.push([t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]);
    }
  } else if (freq === 'MONTHLY') {
    const tm = st.mo - 1 + k * interval; const y = st.y + Math.floor(tm / 12); const m = (((tm % 12) + 12) % 12) + 1;
    if (bymo && !bymo.includes(m)) return res;
    if (bymd) for (const d of bymd) { const dd = d > 0 ? d : dim(y, m) + d + 1; if (dd >= 1 && dd <= dim(y, m)) res.push([y, m, dd]); }
    else if (byday) for (const b of byday) { if (b.n) { const d = nth(y, m, b.d, b.n); if (d) res.push([y, m, d]); } else for (let d = 1; d <= dim(y, m); d++) if (dow(y, m, d) === b.d) res.push([y, m, d]); }
    else if (st.d <= dim(y, m)) res.push([y, m, st.d]);
    res.sort((a, b) => a[2] - b[2]);
  } else if (freq === 'YEARLY') {
    const y = st.y + k * interval; const months = bymo ?? [st.mo];
    for (const m of months) {
      if (bymd) for (const d of bymd) { const dd = d > 0 ? d : dim(y, m) + d + 1; if (dd >= 1 && dd <= dim(y, m)) res.push([y, m, dd]); }
      else if (byday) for (const b of byday) { if (b.n) { const d = nth(y, m, b.d, b.n); if (d) res.push([y, m, d]); } else for (let d = 1; d <= dim(y, m); d++) if (dow(y, m, d) === b.d) res.push([y, m, d]); }
      else if (st.d <= dim(y, m)) res.push([y, m, st.d]);
    }
  }
  return res;
}

/** Ekspansi semua event menjadi instansi pada rentang [from, to). */
export function expand(events: RawEvent[], from: Date, to: Date): Instance[] {
  const out: Instance[] = [];
  const f = from.getTime(), t = to.getTime();
  const overrides = new Map<string, RawEvent>();
  for (const e of events) if (e.overrideOf != null) overrides.set(`${e.uid}|${e.overrideOf}`, e);
  const dur = (e: RawEvent, s: number): number => {
    if (e.allDay) { const end = e.end ? Date.UTC(e.end.y, e.end.mo - 1, e.end.d) : null; const st = Date.UTC(e.start.y, e.start.mo - 1, e.start.d); return end != null ? end - st : e.durMs ?? 86400000; }
    if (e.end) return wallToEpoch(e.end.tz ? e.end : { ...e.end, tz: e.start.tz }) - wallToEpoch(e.start);
    return e.durMs ?? 0;
  };
  const push = (e: RawEvent, w: Wall, dMs: number) => {
    // all-day: simpan sebagai tengah malam lokal
    let s: number, en: number;
    if (e.allDay) { s = new Date(w.y, w.mo - 1, w.d).getTime(); const days = Math.max(1, Math.round(dMs / 86400000)); en = new Date(w.y, w.mo - 1, w.d + days).getTime(); }
    else { s = wallToEpoch(w); en = s + dMs; }
    if (en <= f && !(s >= f)) return;
    if (s >= t) return;
    out.push({ uid: e.uid, title: e.title, allDay: e.allDay, start: s, end: Math.max(en, s) });
  };
  for (const e of events) {
    if (e.overrideOf != null || e.cancelled) continue;
    const dMs = dur(e, 0);
    if (!e.rrule || !e.rrule.FREQ) { push(e, e.start, dMs); continue; }
    const r = e.rrule; const interval = Math.max(1, +(r.INTERVAL ?? 1)); const count = r.COUNT ? +r.COUNT : Infinity;
    const wkst = Math.max(0, DAYS.indexOf(r.WKST ?? 'MO'));
    const until = r.UNTIL ? (() => { const p = parseWall(r.UNTIL, {}); return p ? (p.allDay ? Date.UTC(p.w.y, p.w.mo - 1, p.w.d, 23, 59, 59) : wallToEpoch(p.w)) : Infinity; })() : Infinity;
    const startEpoch = e.allDay ? Date.UTC(e.start.y, e.start.mo - 1, e.start.d) : wallToEpoch(e.start);
    let n = 0;
    for (let k = 0, guard = 0; guard < 6000; k++, guard++) {
      const days = periodDays(r.FREQ, k, interval, e.start, r, wkst);
      let beyond = false;
      for (const [y, mo, d] of days) {
        const w: Wall = { ...e.start, y, mo, d };
        const key = e.allDay ? Date.UTC(y, mo - 1, d) : wallToEpoch(w);
        if (key < startEpoch) continue;
        if (key > until) { beyond = true; break; }
        if (++n > count) { beyond = true; break; }
        if (e.exdates.includes(key)) continue;
        const ov = overrides.get(`${e.uid}|${key}`);
        if (ov) { if (!ov.cancelled) push(ov, ov.start, dur(ov, 0)); continue; }
        push(e, w, dMs);
      }
      if (beyond) break;
      // hentikan bila periode berikutnya pasti melewati batas
      const probe = periodDays(r.FREQ, k + 1, interval, e.start, r, wkst)[0];
      const approx = probe ? (e.allDay ? Date.UTC(probe[0], probe[1] - 1, probe[2]) : wallToEpoch({ ...e.start, y: probe[0], mo: probe[1], d: probe[2] })) : null;
      if (approx != null && approx > t + 8 * 86400000) break;
      if (r.FREQ === 'YEARLY' && k > 200) break;
    }
  }
  // override yang dipindah ke luar jadwal asli juga harus muncul
  for (const ov of overrides.values()) { if (!ov.cancelled) { const base = events.find((x) => x.uid === ov.uid && x.rrule); if (!base) push(ov, ov.start, dur(ov, 0)); } }
  // dedupe + urut
  const seen = new Set<string>();
  return out.filter((i) => { const k = `${i.uid}|${i.start}`; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay));
}

/** Instansi yang menyentuh hari lokal tertentu. */
export function onDay(list: Instance[], day: Date): Instance[] {
  const s = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const e = s + 86400000;
  return list.filter((i) => (i.allDay || i.end > i.start ? i.start < e && i.end > s : i.start >= s && i.start < e));
}
