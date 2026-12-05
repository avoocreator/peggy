import { useEffect, useRef, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { isPreview } from '../../store/wdata';
import { isTauri } from '../../lib/tauri';
import { toast } from '../../store/actions';
import { sfx } from '../../audio/engine';

async function readClip(): Promise<string | null> {
  try {
    if (isTauri) { const { readText } = await import('@tauri-apps/plugin-clipboard-manager'); return (await readText()) ?? null; }
    return await navigator.clipboard.readText();
  } catch { return null; }
}
async function writeClip(t: string) {
  if (isTauri) { const { writeText } = await import('@tauri-apps/plugin-clipboard-manager'); await writeText(t); } else await navigator.clipboard.writeText(t);
}
const SAMPLE = ['https://github.com/anthropics', 'rapat besok jam 10.00', 'ide: dock yang bisa digantung', 'npm run tauri dev'];

/** Riwayat hanya di memori (tidak pernah disimpan ke disk) dan hanya terisi selama widget ada di papan aktif. */
export function ClipboardHistory({ inst }: { inst: WidgetInst }) {
  const [items, setItems] = useState<string[]>(isPreview(inst) ? SAMPLE : []);
  const [paused, setPaused] = useState(false);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (isPreview(inst) || paused) return;
    let dead = false;
    const tick = async () => {
      const t = await readClip();
      if (dead || !t || t === last.current) return;
      last.current = t;
      const clean = t.trim();
      if (!clean || clean.length > 500) return;
      setItems((l) => [clean, ...l.filter((x) => x !== clean)].slice(0, 12));
    };
    tick(); const id = window.setInterval(tick, 1500);
    return () => { dead = true; window.clearInterval(id); };
  }, [inst, paused]);
  return (
    <div className="wcard clip">
      <div className="dd-tools"><h3 className="wtitle">{inst.title || 'clipboard'}</h3><span className="dd-sp" />
        <button className={`dd-c ${paused ? 'on' : ''}`} onClick={() => { setPaused(!paused); sfx('click'); }} aria-pressed={paused} title={paused ? 'lanjutkan merekam' : 'jeda merekam'}>{paused ? '▶' : '⏸'}</button>
        <button className="dd-c" onClick={() => { setItems([]); sfx('paper-crumple'); }} title="bersihkan" aria-label="bersihkan">✕</button></div>
      <div className="cb-list">
        {items.map((t) => <button key={t} className="cb-item" onClick={() => { writeClip(t).then(() => toast('Disalin ✓')).catch(() => {}); sfx('click'); }} title="klik untuk menyalin lagi">{t}</button>)}
        {!items.length && <p className="wempty">salin sesuatu, riwayatnya muncul di sini</p>}
      </div>
      <small className="cb-note">hanya di memori, tidak disimpan</small>
    </div>
  );
}
