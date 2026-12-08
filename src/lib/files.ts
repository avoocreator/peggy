import { useEffect, useState } from 'react';
import { invoke, isTauri } from './tauri';
import { addPin, setPolaroid, toast } from '../store/actions';
import { setUi, getState } from '../store/store';
import { STAGE } from '../store/schema';

export const stageBox = { left: 0, top: 0, scale: 1 };
export const clientToStage = (cx: number, cy: number) => ({ x: (cx - stageBox.left) / stageBox.scale, y: (cy - stageBox.top) / stageBox.scale });
export const stageToPct = (x: number, y: number) => ({ x: (x / STAGE.w) * 100, y: (y / STAGE.h) * 100 });

const IMG = /\.(png|jpe?g|webp|gif|bmp)$/i;

export async function checkPaths(paths: string[]): Promise<Record<string, boolean>> {
  if (!isTauri) return Object.fromEntries(paths.map((p) => [p, true]));
  try { return await invoke<Record<string, boolean>>('check_paths', { paths }); } catch { return {}; }
}
export async function pickPath(directory: boolean, images = false): Promise<string | null> {
  if (!isTauri) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const r = await open({ directory, multiple: false, filters: images ? [{ name: 'Gambar', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }] : undefined });
  return typeof r === 'string' ? r : null;
}

// Foto
async function resizeToDataUrl(file: File, max = 800): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
export async function importPhoto(src: string | File): Promise<string | null> {
  try {
    if (typeof src === 'string') return await invoke<string>('import_photo', { path: src });
    return await resizeToDataUrl(src);
  } catch (e) { console.error(e); toast('Foto gagal diimpor.'); return null; }
}
const urlCache = new Map<string, string>();
export async function photoUrl(file: string): Promise<string> {
  if (file.startsWith('data:')) return file;
  const hit = urlCache.get(file); if (hit) return hit;
  const bytes = await invoke<ArrayBuffer>('read_app_file', { sub: 'photos', name: file });
  const u = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
  urlCache.set(file, u);
  return u;
}
export function usePhotoUrl(file: string | null): string | null {
  const [u, setU] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!file) { setU(null); return; }
    photoUrl(file).then((x) => alive && setU(x)).catch(() => alive && setU(null));
    return () => { alive = false; };
  }, [file]);
  return u;
}

// Drag Drop
async function handleDrop(items: { path: string; file?: File }[], cx: number, cy: number) {
  const el = document.elementFromPoint(cx, cy) as HTMLElement | null;
  const photoEl = el?.closest('[data-photo-widget]') as HTMLElement | null;
  const slotEl = el?.closest('[data-slot]') as HTMLElement | null;
  const st = clientToStage(cx, cy);
  let n = 0;
  for (const it of items) {
    const name = it.path.split(/[\\/]/).pop() ?? it.path;
    if (photoEl && IMG.test(name)) {
      const f = await importPhoto(it.file ?? it.path);
      if (f) { window.dispatchEvent(new CustomEvent('pp:photo-drop', { detail: { id: photoEl.dataset.photoWidget, file: f } })); }
      continue;
    }
    if (slotEl && IMG.test(name)) {
      const f = await importPhoto(it.file ?? it.path);
      if (f) { setPolaroid(slotEl.dataset.slot!, { file: f }); window.dispatchEvent(new CustomEvent('pp:shot', { detail: slotEl.dataset.slot })); }
      continue;
    }
    let kind: 'file' | 'folder' = 'file';
    if (isTauri) {
      try { const k = await invoke<string>('path_kind', { path: it.path }); if (k === 'missing') continue; kind = k === 'folder' ? 'folder' : 'file'; } catch {}
    }
    const p = stageToPct(st.x - 56 + n * 18, st.y - 40 + n * 18);
    addPin(it.path, kind, p);
    n++;
  }
}

export async function installDragDrop(): Promise<() => void> {
  const cleanups: (() => void)[] = [];
  if (isTauri) {
    const { getCurrentWebview } = await import('@tauri-apps/api/webview');
    const un = await getCurrentWebview().onDragDropEvent((e) => {
      const p = e.payload as { type: string; paths?: string[]; position?: { x: number; y: number } };
      const dpr = window.devicePixelRatio || 1;
      if (p.type === 'enter' || p.type === 'over') { if (!getState().ui.dropActive) setUi({ dropActive: true }); }
      else if (p.type === 'leave') setUi({ dropActive: false });
      else if (p.type === 'drop' && p.paths && p.position) {
        setUi({ dropActive: false });
        handleDrop(p.paths.map((x) => ({ path: x })), p.position.x / dpr, p.position.y / dpr);
      }
    });
    cleanups.push(un);
  } else {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); if (!getState().ui.dropActive) setUi({ dropActive: true }); } };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setUi({ dropActive: false }); };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault(); setUi({ dropActive: false });
      handleDrop(Array.from(e.dataTransfer.files).map((f) => ({ path: f.name, file: f })), e.clientX, e.clientY);
    };
    window.addEventListener('dragover', over); window.addEventListener('dragleave', leave); window.addEventListener('drop', drop);
    cleanups.push(() => { window.removeEventListener('dragover', over); window.removeEventListener('dragleave', leave); window.removeEventListener('drop', drop); });
  }
  return () => cleanups.forEach((f) => f());
}
