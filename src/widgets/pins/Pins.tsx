import { useEffect, useRef, useState } from 'react';
import { useData } from '../../store/store';
import { STAGE, Pin as PinT } from '../../store/schema';
import { updatePin, removePin, toast } from '../../store/actions';
import { checkPaths, pickPath } from '../../lib/files';
import { openPath, revealPath, isTauri } from '../../lib/tauri';
import { stageScale } from '../../lib/hooks';
import { clamp } from '../../lib/ids';
import { sfx } from '../../audio/engine';
import { T } from '../../lib/strings';
import { ClipDeco } from '../common';

const EXT_COLOR: Record<string, string> = { pdf: '#d2452b', doc: '#3f6fd0', docx: '#3f6fd0', xls: '#2f8a4f', xlsx: '#2f8a4f', ppt: '#e0803a', pptx: '#e0803a', zip: '#8a6a3a', rar: '#8a6a3a', png: '#9a5ad0', jpg: '#9a5ad0', jpeg: '#9a5ad0', mp3: '#d0508a', mp4: '#d0508a', txt: '#6a7a8a', md: '#6a7a8a', js: '#d0b020', ts: '#3a7ac0', py: '#3a7ac0', fig: '#a259ff', psd: '#2a5fb0', lnk: '#4a8a8a' };

function Ico({ p }: { p: PinT }) {
  if (p.kind === 'folder') return (
    <svg className="ico" viewBox="0 0 54 62"><path d="M3 18a4 4 0 0 1 4-4h14l5 6h21a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill="#f2c14e" stroke="var(--line)" strokeWidth="2.500" strokeLinejoin="round" /><path d="M3 28h48" stroke="var(--line)" strokeWidth="2.500" /><path d="M8 34h20" stroke="#fff" opacity=".5" strokeWidth="3" strokeLinecap="round" /></svg>
  );
  const c = EXT_COLOR[p.ext] ?? '#7a8aa0';
  return (
    <svg className="ico" viewBox="0 0 54 62"><path d="M8 4h26l14 14v38a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" fill="#fffdf4" stroke="var(--line)" strokeWidth="2.500" strokeLinejoin="round" /><path d="M34 4v14h14" fill="#e9e1c8" stroke="var(--line)" strokeWidth="2.500" strokeLinejoin="round" /><rect x="9" y="34" width="36" height="15" rx="3" fill={c} stroke="var(--line)" strokeWidth="2" /><text x="27" y="45.500" textAnchor="middle" fontSize="10.500" fontWeight="800" fill="#fff" fontFamily="var(--font-mono)">{(p.ext || 'file').toUpperCase()}</text><path d="M12 14h14M12 22h20" stroke="var(--line)" opacity=".25" strokeWidth="2.500" strokeLinecap="round" /></svg>
  );
}

function PinCard({ p, missing, onReconnect }: { p: PinT; missing: boolean; onReconnect: (p: PinT) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const [rename, setRename] = useState(false);
  const [val, setVal] = useState(p.label);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    const node = el.current!; const sx = e.clientX, sy = e.clientY; let moved = false; let tx = 0, ty = 0;
    node.setPointerCapture(e.pointerId);
    const px = (p.x / 100) * STAGE.w, py = (p.y / 100) * STAGE.h;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / stageScale, dy = (ev.clientY - sy) / stageScale;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) { moved = true; node.classList.add('lifting'); sfx('lift'); }
      tx = clamp(px + dx, 0, STAGE.w - 112) - px; ty = clamp(py + dy, 0, STAGE.h - 130) - py;
      node.style.translate = `${tx}px ${ty}px`;
    };
    const up = () => {
      node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up);
      if (!moved) { if (!missing) { sfx('click'); openPath(p.path).catch(() => toast('Gagal membuka.')); } return; }
      node.classList.remove('lifting'); node.style.translate = '';
      updatePin(p.id, { x: ((px + tx) / STAGE.w) * 100, y: ((py + ty) / STAGE.h) * 100 }); sfx('drop');
    };
    node.addEventListener('pointermove', move); node.addEventListener('pointerup', up);
  };
  const cycleClip = () => { const order = ['tape', 'pin', 'heart', 'bulldog', 'star']; updatePin(p.id, { clip: order[(order.indexOf(p.clip) + 1) % order.length] }); sfx('pop'); };
  return (
    <div ref={el} className={`card pin ${missing ? 'missing' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: 8 }} onPointerDown={onDown} title={p.path}>
      <ClipDeco style={p.clip} />
      <button className="x" aria-label={T.pinRemove} onClick={() => removePin(p.id)}>✕</button>
      <Ico p={p} />
      {rename
        ? <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => { setRename(false); updatePin(p.id, { label: val.trim() || p.label }); }} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).blur()} style={{ width: '100%', textAlign: 'center', font: 'inherit', fontSize: 12.5, fontWeight: 700, border: 0, borderBottom: '2px solid var(--accent)', background: 'transparent', outline: 'none', userSelect: 'text', color: 'var(--text)' }} />
        : <div className="lbl" onDoubleClick={() => { setVal(p.label); setRename(true); }}>{p.label}</div>}
      {missing && <div className="miss">{T.pinMissing}</div>}
      <div className="acts">
        {missing ? <button className="btn sm" onClick={() => onReconnect(p)}>{T.pinReconnect}</button>
          : <><button className="btn sm" title="buka lokasi" onClick={() => revealPath(p.path)}>↗</button><button className="btn sm" title="ganti gaya klip" onClick={cycleClip}>✦</button></>}
      </div>
    </div>
  );
}

export function Pins() {
  const board = useData((d) => d.board);
  const allPins = useData((d) => d.pins);
  const pins = allPins.filter((p) => (p.board ?? 'main') === board);
  const [miss, setMiss] = useState<Record<string, boolean>>({});
  const sig = pins.map((p) => p.path).join('|');
  useEffect(() => {
    if (!pins.length) return;
    let alive = true;
    const run = async () => { const r = await checkPaths(pins.map((p) => p.path)); if (alive) setMiss(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, !v]))); };
    run();
    const id = window.setInterval(run, 60_000);
    window.addEventListener('focus', run);
    return () => { alive = false; window.clearInterval(id); window.removeEventListener('focus', run); };
  }, [sig]); // eslint-disable-line
  const reconnect = async (p: PinT) => {
    if (!isTauri) return;
    const np = await pickPath(p.kind === 'folder');
    if (np) { updatePin(p.id, { path: np }); sfx('paper-stick'); }
  };
  return <>{pins.map((p) => <PinCard key={p.id} p={p} missing={!!miss[p.path]} onReconnect={reconnect} />)}</>;
}
