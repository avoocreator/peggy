import { useSyncExternalStore } from 'react';
import { AppData, defaultData } from './schema';

export interface Ui {
  visible: boolean;          // papan terlihat (bukan minimize/hidden)
  front: boolean;            // papan sedang dipanggil ke depan
  panel: null | 'settings' | 'wardrobe' | 'journal' | 'help' | 'drawer';
  toasts: { id: string; text: string; action?: { label: string; run: () => void }; ttl: number }[];
  petReact: { kind: 'happy' | 'click' | null; at: number };
  now: number;
  saveError: boolean;
  dropActive: boolean;
  hist: { u: number; r: number };   // jumlah langkah undo/redo yang tersedia
  boardDir: 1 | -1;                 // arah animasi pindah papan
}
export interface AppState { data: AppData; ui: Ui; hydrated: boolean }

let state: AppState = {
  data: defaultData(),
  hydrated: false,
  ui: { visible: true, front: false, panel: null, toasts: [], petReact: { kind: null, at: 0 }, now: Date.now(), saveError: false, dropActive: false, hist: { u: 0, r: 0 }, boardDir: 1 },
};
const subs = new Set<() => void>();
const dataSubs = new Set<(d: AppData) => void>();

export const getState = () => state;
export function subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn); }; }
export function subscribeData(fn: (d: AppData) => void) { dataSubs.add(fn); return () => { dataSubs.delete(fn); }; }

export function setState(fn: (s: AppState) => AppState): void {
  const prev = state;
  state = fn(state);
  if (state === prev) return;
  subs.forEach((f) => f());
  if (state.data !== prev.data) dataSubs.forEach((f) => f(state.data));
}
/** Ubah bagian data dengan fungsi murni. */
export function mutate(fn: (d: AppData) => AppData): void {
  setState((s) => { const d = fn(s.data); return d === s.data ? s : { ...s, data: d }; });
}
export function setUi(p: Partial<Ui>): void {
  setState((s) => ({ ...s, ui: { ...s.ui, ...p } }));
}

/** Selector harus mengembalikan nilai stabil (primitif atau referensi yang sama). */
export function useApp<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state), () => sel(state));
}
export const useData = <T,>(sel: (d: AppData) => T): T => useApp((s) => sel(s.data));
