import { AppData, SCHEMA_VERSION, defaultData, DEFAULT_LAYOUT, STAGE, WidgetInst, WidgetType, WIDGET_SIZE } from './schema';

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
/** Gabung dalam-dalam: nilai tersimpan menimpa default, field baru tetap terisi. */
export function deepMerge<T>(base: T, over: unknown): T {
  if (!isObj(base) || !isObj(over)) return (over === undefined || over === null ? base : (over as T));
  const out: Record<string, unknown> = { ...base };
  for (const k of Object.keys(over)) {
    const b = (base as Record<string, unknown>)[k];
    if (Array.isArray(b) || !isObj(b)) out[k] = over[k] ?? b;
    else out[k] = deepMerge(b, over[k]);
  }
  return out as T;
}

type Mig = (d: Record<string, unknown>) => Record<string, unknown>;
// Daftar migrasi: index i mengubah versi i -> i+1
const LEGACY: Record<string, WidgetType> = { shelf: 'shelf', polaroids: 'polaroids', datePill: 'date', clockPill: 'clock', todo: 'todo', calendar: 'calendar', radio: 'radio', windowRoom: 'windowRoom', brand: 'brand', progress: 'progress', journalBook: 'journal' };
const MIGRATIONS: Mig[] = [
  // v1 -> v2: tata letak tetap menjadi daftar widget. Pengguna baru mulai dengan papan kosong.
  (d) => {
    const settings = (isObj(d.settings) ? d.settings : {}) as Record<string, unknown>;
    if (settings.onboarded !== true) return d;
    const lay = (isObj(d.layout) ? d.layout : {}) as Record<string, { x: number; y: number }>;
    const widgets: WidgetInst[] = Object.entries(DEFAULT_LAYOUT).map(([k, def], i) => {
      const o = lay[k] ?? def;
      return { id: 'w_' + k, type: LEGACY[k], x: Math.round((o.x / 100) * STAGE.w), y: Math.round((o.y / 100) * STAGE.h), s: 1, z: i + 1 };
    });
    widgets.push({ id: 'w_pet', type: 'pet', x: 0, y: 0, s: 1, z: 99 });
    return { ...d, widgets };
  },
  // v2 -> v3: banyak papan + data per-widget
  (d) => {
    const widgets = Array.isArray(d.widgets) ? d.widgets : [];
    return { ...d, boards: [{ id: 'main', name: 'Papan 1', widgets }], board: 'main', wdata: {} };
  },
];

const cleanWidgets = (list: WidgetInst[]): WidgetInst[] => list.filter((w) => w && w.type in WIDGET_SIZE);

export function migrate(raw: unknown): AppData {
  const def = defaultData();
  if (!isObj(raw)) return def;
  let d = raw as Record<string, unknown>;
  let v = typeof d.schemaVersion === 'number' ? d.schemaVersion : 0;
  while (v < SCHEMA_VERSION) {
    const m = MIGRATIONS[v];
    if (m) d = m(d);
    v++;
  }
  d.schemaVersion = SCHEMA_VERSION;
  const merged = deepMerge(def, d);
  // fix: slot polaroid selalu 4
  if (!Array.isArray(merged.polaroids) || merged.polaroids.length < 4) merged.polaroids = def.polaroids;
  // bersihkan widget lama yang sudah dipindah jadi permanen (mis. appdock)
  merged.widgets = cleanWidgets(merged.widgets);
  merged.boards = merged.boards.map((b) => ({ ...b, widgets: cleanWidgets(b.widgets ?? []) }));
  return merged;
}
