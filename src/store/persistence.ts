import { AppData } from './schema';
import { migrate } from './migrations';
import { invoke, isTauri } from '../lib/tauri';
import { getState, setState, setUi, subscribeData } from './store';
import { T } from '../lib/strings';

const LS_KEY = 'peg-dock:state';
let timer: number | undefined;
let pending = false;
let saving = false;
let loadFailed = false;

export interface LoadResult { data: AppData; recovered: boolean }

export async function loadData(): Promise<LoadResult> {
  if (isTauri) {
    try {
      const r = await invoke<{ json: string | null; recovered: boolean }>('load_state');
      loadFailed = false;
      if (r.json) return { data: migrate(JSON.parse(r.json)), recovered: r.recovered };
    } catch (e) {
      loadFailed = true;
      console.error('load_state', e);
      void invoke('log_startup_error', { msg: String(e) }).catch(() => {});
    }
    return { data: migrate(null), recovered: false };
  }
  try {
    const s = localStorage.getItem(LS_KEY) ?? localStorage.getItem('pelan-pelan:state');
    if (s) return { data: migrate(JSON.parse(s)), recovered: false };
  } catch {}
  return { data: migrate(null), recovered: false };
}

async function writeNow(): Promise<void> {
  if (loadFailed || saving) { if (!loadFailed) pending = true; return; }
  saving = true;
  pending = false;
  const json = JSON.stringify(getState().data);
  try {
    if (isTauri) await invoke('save_state', { json });
    else localStorage.setItem(LS_KEY, json);
    if (getState().ui.saveError) setUi({ saveError: false });
  } catch (e) {
    console.error('save', e);
    if (!getState().ui.saveError) {
      setUi({ saveError: true });
      setState((s) => ({ ...s, ui: { ...s.ui, toasts: [...s.ui.toasts, { id: 'save-err', text: T.diskFail, ttl: 8000 }] } }));
    }
  } finally {
    saving = false;
    if (pending) writeNow();
  }
}

export function flushSave(): Promise<void> {
  window.clearTimeout(timer);
  return writeNow();
}

export function startAutosave(): () => void {
  if (loadFailed) return () => {};
  const un = subscribeData(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(writeNow, 500);
  });
  const onHide = () => { if (document.visibilityState === 'hidden') flushSave(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('beforeunload', flushSave);
  return () => { un(); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('beforeunload', flushSave); };
}

export async function readCache(name: string): Promise<string | null> {
  try {
    if (isTauri) return await invoke<string | null>('read_cache', { name });
    return localStorage.getItem('peg-dock:cache:' + name);
  } catch { return null; }
}
export async function writeCache(name: string, text: string): Promise<void> {
  try {
    if (isTauri) await invoke('write_cache', { name, text });
    else localStorage.setItem('peg-dock:cache:' + name, text);
  } catch (e) { console.warn('cache', e); }
}
