import { AppData, Todo, Sticky, Pin, Priority, Settings, JournalEntry, PetId, PhotoFrameStyle, WidgetInst, WidgetType, WIDGET_SIZE, STAGE } from './schema';
import { getState, mutate, setState, setUi } from './store';
import { dateKey } from '../lib/date';
import { nid, clamp, rand, pick } from '../lib/ids';
import { award, revoke, spend, todoQualifies, CATALOG } from './rewards';
import { sfx } from '../audio/engine';
import { T } from '../lib/strings';

// ---------- toast ----------
export function toast(text: string, action?: { label: string; run: () => void }, ttl = 5000): void {
  const id = nid('t');
  setState((s) => ({ ...s, ui: { ...s.ui, toasts: [...s.ui.toasts.slice(-3), { id, text, action, ttl }] } }));
  window.setTimeout(() => dismissToast(id), ttl);
}
export function dismissToast(id: string): void {
  setState((s) => (s.ui.toasts.some((t) => t.id === id) ? { ...s, ui: { ...s.ui, toasts: s.ui.toasts.filter((t) => t.id !== id) } } : s));
}
export function petReact(kind: 'happy' | 'click'): void { setUi({ petReact: { kind, at: Date.now() } }); }

// ---------- To-Do ----------
const mapToday = (d: AppData, fn: (l: Todo[]) => Todo[], day = dateKey()): AppData => ({
  ...d, todos: { byDate: { ...d.todos.byDate, [day]: fn(d.todos.byDate[day] ?? []) } },
});

export function addTodo(text: string, day = dateKey()): void {
  const t = text.trim();
  if (!t) return;
  const todo: Todo = { id: nid('td'), text: t, done: false, priority: 0, createdAt: Date.now(), doneAt: null, carriedFrom: null, movedTo: null, coinRef: null };
  mutate((d) => mapToday(d, (l) => [...l, todo], day));
  sfx('pencil');
}

export function toggleTodo(id: string, day = dateKey()): void {
  const cur = (getState().data.todos.byDate[day] ?? []).find((t) => t.id === id);
  if (!cur) return;
  const done = !cur.done;
  const now = Date.now();
  mutate((d) => {
    let nd = mapToday(d, (l) => l.map((t) => (t.id === id ? { ...t, done, doneAt: done ? now : null } : t)), day);
    if (done && todoQualifies(cur.text, cur.createdAt, now)) {
      const r = award(nd, 'todo', id, day);
      if (r.entry) {
        nd = mapToday(r.data, (l) => l.map((t) => (t.id === id ? { ...t, coinRef: r.entry!.id } : t)), day);
        window.setTimeout(() => sfx('coin'), 180);
      }
    } else if (!done) {
      nd = revoke(nd, id);
    }
    return nd;
  });
  if (done) { sfx('check'); petReact('happy'); } else sfx('uncheck');
}

export function editTodo(id: string, text: string, day = dateKey()): void {
  const t = text.trim();
  if (!t) return deleteTodo(id, day);
  mutate((d) => mapToday(d, (l) => l.map((x) => (x.id === id ? { ...x, text: t } : x)), day));
}
export function cyclePriority(id: string, day = dateKey()): void {
  mutate((d) => mapToday(d, (l) => l.map((x) => (x.id === id ? { ...x, priority: ((x.priority + 1) % 3) as Priority } : x)), day));
  sfx('tick', { gain: 1.6 });
}
export function deleteTodo(id: string, day = dateKey()): void {
  const list = getState().data.todos.byDate[day] ?? [];
  const idx = list.findIndex((t) => t.id === id);
  if (idx < 0) return;
  const item = list[idx];
  mutate((d) => revoke(mapToday(d, (l) => l.filter((x) => x.id !== id), day), id));
  sfx('paper-crumple');
  toast(`“${item.text.slice(0, 24)}” ${T.deleted}`, {
    label: T.undo,
    run: () => { mutate((d) => mapToday(d, (l) => { const c = [...l]; c.splice(Math.min(idx, c.length), 0, item); return c; }, day)); sfx('pop'); },
  });
}
export function reorderTodo(from: number, to: number, day = dateKey()): void {
  if (from === to) return;
  mutate((d) => mapToday(d, (l) => { const c = [...l]; const [m] = c.splice(from, 1); c.splice(to, 0, m); return c; }, day));
}

/** Pindahkan tugas belum selesai dari hari-hari lalu ke hari ini, tepat sekali per tugas. */
export function carryOverData(d: AppData, today = dateKey()): AppData {
  if (!d.settings.carryOver) return d;
  const keys = Object.keys(d.todos.byDate).filter((k) => k < today).sort();
  const incoming: Todo[] = [];
  let changed = false;
  const byDate = { ...d.todos.byDate };
  for (const k of keys) {
    const list = byDate[k];
    if (!list.some((t) => !t.done && !t.movedTo)) continue;
    changed = true;
    byDate[k] = list.map((t) => {
      if (t.done || t.movedTo) return t;
      incoming.push({ ...t, id: nid('td'), carriedFrom: t.carriedFrom ?? k, movedTo: null, coinRef: null, done: false, doneAt: null });
      return { ...t, movedTo: today };
    });
  }
  if (!changed) return d;
  byDate[today] = [...incoming, ...(byDate[today] ?? [])];
  return { ...d, todos: { byDate } };
}
export const runCarryOver = () => mutate((d) => carryOverData(d));

// ---------- Sticky ----------
export const STICKY_COLORS = ['yellow', 'pink', 'sage', 'blue', 'theme'] as const;
const maxZ = (d: AppData) => d.stickies.reduce((m, s) => Math.max(m, s.z), 0);

export function addSticky(text = '', color?: string, pos?: { x: number; y: number }): string {
  const id = nid('st');
  mutate((d) => {
    const n = d.stickies.length;
    const s: Sticky = {
      id, text, color: color ?? STICKY_COLORS[n % 4],
      x: pos?.x ?? clamp(36 + rand(-8, 8), 5, 70), y: pos?.y ?? clamp(38 + rand(-6, 6), 25, 60),
      w: 190, h: 170, rotation: Math.round(rand(-4, 4) * 10) / 10, z: maxZ(d) + 1, board: d.board,
    };
    return { ...d, stickies: [...d.stickies, s] };
  });
  sfx('paper-stick');
  return id;
}
export function updateSticky(id: string, p: Partial<Sticky>): void {
  mutate((d) => ({ ...d, stickies: d.stickies.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
}
export function bringFront(id: string): void {
  const d = getState().data;
  const top = maxZ(d);
  const cur = d.stickies.find((s) => s.id === id);
  if (!cur || cur.z === top && d.stickies.filter((s) => s.z === top).length === 1) return;
  updateSticky(id, { z: top + 1 });
}
export function deleteSticky(id: string): void {
  const d = getState().data;
  const item = d.stickies.find((s) => s.id === id);
  if (!item) return;
  mutate((x) => ({ ...x, stickies: x.stickies.filter((s) => s.id !== id) }));
  sfx('paper-peel');
  toast(`sticky ${T.deleted}`, { label: T.undo, run: () => { mutate((x) => ({ ...x, stickies: [...x.stickies, item] })); sfx('paper-stick'); } });
}

// ---------- Pin ----------
export function addPin(path: string, kind: 'file' | 'folder', pos: { x: number; y: number }): void {
  const base = path.split(/[\\/]/).filter(Boolean).pop() ?? path;
  const dot = base.lastIndexOf('.');
  const ext = kind === 'file' && dot > 0 ? base.slice(dot + 1).toLowerCase().slice(0, 4) : '';
  const label = kind === 'file' && dot > 0 ? base.slice(0, dot) : base;
  const pin: Pin = { id: nid('pn'), path, label, kind, ext, clip: getState().data.settings.clipStyle, board: getState().data.board, x: clamp(pos.x, 1, 90), y: clamp(pos.y, 2, 85) };
  mutate((d) => (d.pins.some((p) => p.path === path) ? d : { ...d, pins: [...d.pins, pin] }));
  sfx('paper-stick');
}
export function updatePin(id: string, p: Partial<Pin>): void {
  mutate((d) => ({ ...d, pins: d.pins.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
}
export function removePin(id: string): void {
  const item = getState().data.pins.find((p) => p.id === id);
  mutate((d) => ({ ...d, pins: d.pins.filter((p) => p.id !== id) }));
  sfx('paper-peel');
  if (item) toast(`pin ${T.deleted}`, { label: T.undo, run: () => { mutate((d) => ({ ...d, pins: [...d.pins, item] })); sfx('paper-stick'); } });
}

// ---------- Layout & settings ----------
export function setLayout(id: string, x: number, y: number): void {
  mutate((d) => ({ ...d, layout: { ...d.layout, [id]: { x, y } } }));
}
export function resetLayout(): void { mutate((d) => ({ ...d, layout: {} })); }
export function updateSettings(p: Partial<Settings>): void {
  mutate((d) => ({ ...d, settings: { ...d.settings, ...p } }));
}

// ---------- Journal ----------
export const emptyEntry = (): JournalEntry => ({ mood: 0, gratitude: ['', '', ''], text: '', updatedAt: Date.now(), coinRef: null });
export function saveJournal(day: string, p: Partial<JournalEntry>): void {
  mutate((d) => {
    const cur = d.journal.byDate[day] ?? emptyEntry();
    return { ...d, journal: { byDate: { ...d.journal.byDate, [day]: { ...cur, ...p, updatedAt: Date.now() } } } };
  });
}
/** Dipanggil saat buku ditutup: koin sekali per hari bila ada isi yang bermakna. */
export function finishJournal(day: string): void {
  mutate((d) => {
    const e = d.journal.byDate[day];
    if (!e || e.coinRef) return d;
    const filled = e.text.trim().length >= 20 || e.gratitude.filter((g) => g.trim().length >= 3).length >= 2;
    if (!filled) return d;
    const r = award(d, 'journal', 'j:' + day, day);
    if (!r.entry) return d;
    window.setTimeout(() => { sfx('coin'); petReact('happy'); }, 250);
    return { ...r.data, journal: { byDate: { ...r.data.journal.byDate, [day]: { ...e, coinRef: r.entry.id } } } };
  });
}
export function appendToJournalDraft(text: string): void {
  const day = dateKey();
  const cur = getState().data.journal.byDate[day] ?? emptyEntry();
  saveJournal(day, { text: (cur.text ? cur.text + '\n' : '') + text });
}

// ---------- Polaroid ----------
export function setPolaroid(id: string, p: { file?: string | null; caption?: string; frame?: PhotoFrameStyle }): void {
  mutate((d) => ({ ...d, polaroids: d.polaroids.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
}

// ---------- Ekonomi & pet ----------
export function buyItem(id: string): boolean {
  const it = CATALOG.find((c) => c.id === id);
  if (!it) return false;
  const nd = spend(getState().data, id, it.price);
  if (!nd) { sfx('error'); return false; }
  mutate(() => nd);
  sfx('unlock');
  return true;
}
export function equipAccessory(slot: 'head' | 'eyes' | 'neck', id: string | null): void {
  mutate((d) => ({ ...d, pet: { ...d.pet, equipped: { ...d.pet.equipped, [slot]: id } } }));
  sfx('pop');
}
export function toggleShelfItem(id: string): void {
  mutate((d) => {
    const on = d.economy.shelf.includes(id);
    if (!on && d.economy.shelf.length >= 3) return d;
    return { ...d, economy: { ...d.economy, shelf: on ? d.economy.shelf.filter((x) => x !== id) : [...d.economy.shelf, id] } };
  });
  sfx('paper-stick');
}
export function setPetLock(locked: boolean, id?: PetId): void {
  mutate((d) => ({ ...d, pet: { ...d.pet, locked, lockedId: id ?? d.pet.lockedId } }));
  sfx('click');
}

export { pick };

// ---------- Widget (sandbox) ----------
export const SNAP = 20;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

// Riwayat undo/redo untuk susunan widget (per sesi, per papan).
const past: WidgetInst[][] = [];
const future: WidgetInst[][] = [];
const pushHist = () => setUi({ hist: { u: past.length, r: future.length } });
export function clearHistory(): void { past.length = 0; future.length = 0; pushHist(); }
/** Ubah daftar widget dan catat ke riwayat. */
function commit(fn: (w: WidgetInst[]) => WidgetInst[]): void {
  const cur = getState().data.widgets;
  const next = fn(cur);
  if (next === cur) return;
  past.push(cur); if (past.length > 60) past.shift();
  future.length = 0;
  mutate((d) => ({ ...d, widgets: next }));
  pushHist();
}
export function undoBoard(): void {
  const prev = past.pop(); if (!prev) return;
  future.push(getState().data.widgets);
  mutate((d) => ({ ...d, widgets: prev })); pushHist(); sfx('paper-peel', { gain: .6 });
}
export function redoBoard(): void {
  const nxt = future.pop(); if (!nxt) return;
  past.push(getState().data.widgets);
  mutate((d) => ({ ...d, widgets: nxt })); pushHist(); sfx('paper-stick', { gain: .6 });
}

function freeSpot(list: WidgetInst[], w: number, h: number): { x: number; y: number } {
  const hit = (x: number, y: number) => list.some((o) => { const sz = WIDGET_SIZE[o.type]; return x < o.x + sz.w * o.s + 10 && x + w + 10 > o.x && y < o.y + sz.h * o.s + 10 && y + h + 10 > o.y; });
  for (let y = 40; y + h < STAGE.h - 60; y += SNAP) for (let x = 40; x + w < STAGE.w - 40; x += SNAP) if (!hit(x, y)) return { x, y };
  const n = list.length % 8; return { x: 80 + n * 30, y: 80 + n * 30 };
}
const topZ = (w: WidgetInst[]) => w.reduce((m, o) => Math.max(m, o.z), 0) + 1;

export function addWidget(type: WidgetType, at?: { x: number; y: number }, extra?: Partial<WidgetInst>): string {
  const id = nid('w');
  commit((list) => {
    const sz = WIDGET_SIZE[type];
    const pos = at ?? freeSpot(list, sz.w, sz.h);
    return [...list, { id, type, x: pos.x, y: pos.y, s: 1, z: topZ(list), ...extra }];
  });
  sfx('paper-stick');
  return id;
}
export function moveWidget(id: string, x: number, y: number): void {
  commit((list) => { const top = topZ(list); return list.map((o) => (o.id === id ? { ...o, x: snap(x), y: snap(y), z: top } : o)); });
}
export function scaleWidget(id: string, s: number): void {
  commit((list) => list.map((o) => (o.id === id ? { ...o, s: Math.round(clamp(s, 0.6, 1.6) * 20) / 20 } : o)));
}
/** Pengaturan per-widget. record=false untuk ketikan (tidak masuk riwayat). */
export function updateWidget(id: string, patch: Partial<Pick<WidgetInst, 'title' | 'tint' | 'locked'>>, record = true): void {
  if (record) commit((list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  else mutate((d) => ({ ...d, widgets: d.widgets.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));
}
export function layerWidget(id: string, dir: 'front' | 'back'): void {
  commit((list) => {
    const zs = list.map((o) => o.z);
    const z = dir === 'front' ? Math.max(...zs) + 1 : Math.min(...zs) - 1;
    return list.map((o) => (o.id === id ? { ...o, z } : o));
  });
  sfx('tick');
}
export function duplicateWidget(id: string): void {
  const src = getState().data.widgets.find((o) => o.id === id);
  if (!src || src.type === 'pet') return;
  const nidv = nid('w');
  const sz = WIDGET_SIZE[src.type];
  commit((list) => [...list, { ...src, id: nidv, x: Math.min(STAGE.w - sz.w * src.s, src.x + 40), y: Math.min(STAGE.h - sz.h * src.s, src.y + 40), z: topZ(list), locked: false }]);
  const data = getState().data.wdata[id];
  if (data !== undefined) mutate((d) => ({ ...d, wdata: { ...d.wdata, [nidv]: JSON.parse(JSON.stringify(data)) } }));
  sfx('paper-stick');
}
export function removeWidget(id: string): void {
  const item = getState().data.widgets.find((o) => o.id === id);
  if (!item || item.locked) return;
  commit((list) => list.filter((o) => o.id !== id));
  sfx('paper-peel');
  toast('widget dilepas', { label: T.undo, run: undoBoard });
}
export function clearWidgets(): void {
  commit(() => []);
  sfx('paper-crumple');
  toast('papan dikosongkan', { label: T.undo, run: undoBoard });
}
export function applyTemplate(t: { type: WidgetType; x: number; y: number; s?: number }[]): void {
  commit(() => t.map((o, i) => ({ id: nid('w'), type: o.type, x: o.x, y: o.y, s: o.s ?? 1, z: i + 1 })));
  sfx('unlock');
}

// ---------- Banyak papan ----------
export function switchBoard(id: string): void {
  const d = getState().data;
  if (id === d.board || !d.boards.some((b) => b.id === id)) return;
  const from = d.boards.findIndex((b) => b.id === d.board), to = d.boards.findIndex((b) => b.id === id);
  setUi({ boardDir: to > from ? 1 : -1 });
  mutate((x) => {
    const boards = x.boards.map((b) => (b.id === x.board ? { ...b, widgets: x.widgets } : b));
    const target = boards.find((b) => b.id === id)!;
    return { ...x, boards, board: id, widgets: target.widgets };
  });
  clearHistory();
  sfx('page-flip');
}
export function addBoard(name?: string, widgets: WidgetInst[] = []): string {
  const id = nid('b');
  mutate((d) => ({ ...d, boards: [...d.boards.map((b) => (b.id === d.board ? { ...b, widgets: d.widgets } : b)), { id, name: (name ?? `Papan ${d.boards.length + 1}`).slice(0, 24), widgets }] }));
  switchBoard(id);
  return id;
}
export function renameBoard(id: string, name: string): void {
  mutate((d) => ({ ...d, boards: d.boards.map((b) => (b.id === id ? { ...b, name: name.slice(0, 24) } : b)) }));
}
export function deleteBoard(id: string): void {
  const d = getState().data;
  if (d.boards.length <= 1) return;
  if (id === d.board) switchBoard(d.boards.find((b) => b.id !== id)!.id);
  mutate((x) => ({ ...x, boards: x.boards.filter((b) => b.id !== id), stickies: x.stickies.filter((s) => (s.board ?? 'main') !== id), pins: x.pins.filter((p) => (p.board ?? 'main') !== id) }));
  sfx('paper-crumple');
}
export function nextBoard(dir: 1 | -1): void {
  const d = getState().data; if (d.boards.length < 2) return;
  const i = d.boards.findIndex((b) => b.id === d.board);
  switchBoard(d.boards[(i + dir + d.boards.length) % d.boards.length].id);
}

// ---------- Bagikan template papan (kode teks) ----------
const CODE_PREFIX = 'PEGDOCK1:';
export function boardCode(): string {
  const d = getState().data;
  const name = d.boards.find((b) => b.id === d.board)?.name ?? 'Papan';
  const items = d.widgets.map(({ type, x, y, s, title, tint }) => ({ type, x, y, s, title, tint }));
  return CODE_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify({ name, items }))));
}
/** Kembalikan jumlah widget yang diimpor, atau null bila kode tidak valid. Isi pribadi (to-do, habit, dst.) tidak ikut. */
export function importBoardCode(code: string): number | null {
  try {
    const raw = code.trim();
    if (!raw.startsWith(CODE_PREFIX)) return null;
    const obj = JSON.parse(decodeURIComponent(escape(atob(raw.slice(CODE_PREFIX.length))))) as { name?: string; items?: unknown[] };
    if (!Array.isArray(obj.items)) return null;
    const widgets: WidgetInst[] = [];
    for (const it of obj.items.slice(0, 40) as Record<string, unknown>[]) {
      const type = it.type as WidgetType;
      if (!(type in WIDGET_SIZE) || typeof it.x !== 'number' || typeof it.y !== 'number') continue;
      const s = clamp(typeof it.s === 'number' ? it.s : 1, 0.6, 1.6);
      widgets.push({ id: nid('w'), type, x: clamp(snap(it.x), 0, STAGE.w - 40), y: clamp(snap(it.y), 0, STAGE.h - 40), s, z: widgets.length + 1,
        title: typeof it.title === 'string' ? it.title.slice(0, 30) : undefined, tint: typeof it.tint === 'string' ? it.tint.slice(0, 12) : undefined });
    }
    if (!widgets.length) return null;
    addBoard(typeof obj.name === 'string' ? obj.name : 'Papan impor', widgets);
    return widgets.length;
  } catch { return null; }
}

// ---------- Dock (aplikasi yang dipin) ----------
export function addDockApp(path: string, label: string): void {
  mutate((d) => (d.dock.apps.some((a) => a.path.toLowerCase() === path.toLowerCase()) ? d : { ...d, dock: { apps: [...d.dock.apps, { id: nid('a'), path, label }] } }));
  sfx('paper-stick');
}
export function removeDockApp(id: string): void {
  mutate((d) => ({ ...d, dock: { apps: d.dock.apps.filter((a) => a.id !== id) } }));
  sfx('paper-peel');
}
