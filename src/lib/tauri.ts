/**
 * Pembungkus Tauri. Saat dijalankan di browser biasa (npm run dev) semua
 * perintah memakai fallback sederhana sehingga UI tetap bisa dikembangkan.
 */
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: inv } = await import('@tauri-apps/api/core');
  return inv<T>(cmd, args);
}

export async function listen<T>(event: string, cb: (payload: T) => void): Promise<() => void> {
  if (!isTauri) return () => {};
  const { listen: l } = await import('@tauri-apps/api/event');
  return l<T>(event, (e) => cb(e.payload));
}

export async function emit(event: string, payload?: unknown): Promise<void> {
  if (!isTauri) {
    window.dispatchEvent(new CustomEvent('pp:' + event, { detail: payload }));
    return;
  }
  const { emit: e } = await import('@tauri-apps/api/event');
  await e(event, payload);
}
/** Dengar event lokal (browser) atau Tauri */
export function onEvent<T>(event: string, cb: (p: T) => void): () => void {
  if (!isTauri) {
    const h = (e: Event) => cb((e as CustomEvent).detail as T);
    window.addEventListener('pp:' + event, h);
    return () => window.removeEventListener('pp:' + event, h);
  }
  let un: (() => void) | null = null;
  let dead = false;
  listen<T>(event, cb).then((u) => { if (dead) u(); else un = u; });
  return () => { dead = true; un?.(); };
}

export async function openPath(path: string): Promise<void> {
  if (!isTauri) { console.info('[open]', path); return; }
  await invoke('open_pin', { path });
}
export async function revealPath(path: string): Promise<void> {
  if (!isTauri) return;
  await invoke('reveal_pin', { path });
}
