import { useEffect, useRef, useState } from 'react';
import { useData } from '../../store/store';
import { setPolaroid } from '../../store/actions';
import { importPhoto, pickPath, usePhotoUrl } from '../../lib/files';
import { isTauri } from '../../lib/tauri';
import { T } from '../../lib/strings';
import { sfx } from '../../audio/engine';
import type { PhotoFrameStyle, PolaroidSlot } from '../../store/schema';

const PEG = ['#f08bb4', '#6aa8f0', '#7ac07a', '#f5b81c'];
const ROT = [-3, 2.5, -1.5, 3.2];

const FRAME_STYLES: { id: PhotoFrameStyle; name: string; icon: string }[] = [
  { id: 'polaroid', name: 'Polaroid', icon: '▭' },
  { id: 'none', name: 'Tanpa frame', icon: '◻' },
  { id: 'classic', name: 'Frame biasa', icon: '▣' },
  { id: 'washi', name: 'Washi tape', icon: '▨' },
  { id: 'pushpin', name: 'Paku payung', icon: '📌' },
  { id: 'wood', name: 'Bingkai kayu', icon: '▤' },
  { id: 'film', name: 'Film strip', icon: '🎞' },
];

const Placeholder = ({ i }: { i: number }) => {
  const k = i % 4;
  return (
    <svg viewBox="0 0 90 70" preserveAspectRatio="xMidYMid slice">
      {k === 0 && <><rect width="90" height="38" fill="#f5a623" /><rect y="38" width="90" height="32" fill="#4a90d9" /></>}
      {k === 1 && <><rect width="90" height="70" fill="#f6c3d6" /><circle cx="45" cy="35" r="17" fill="#fff" /><circle cx="45" cy="35" r="9" fill="#f5b81c" /></>}
      {k === 2 && <><rect width="90" height="70" fill="#bfd8ee" /><path d="M0 70C10 36 42 26 64 36 78 42 86 54 90 70z" fill="#4c7a43" /></>}
      {k === 3 && <><rect width="90" height="70" fill="#ffe9a8" /><circle cx="64" cy="22" r="10" fill="#f08a4b" /><path d="M0 70l26-30 18 18 14-12 32 24z" fill="#8a6fb8" /></>}
    </svg>
  );
};

function Slot({ s, i }: { s: PolaroidSlot; i: number }) {
  const url = usePhotoUrl(s.file);
  const [shot, setShot] = useState(false);
  const [edit, setEdit] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const frame: PhotoFrameStyle = s.frame ?? 'polaroid';
  const curStyle = FRAME_STYLES.find((f) => f.id === frame) ?? FRAME_STYLES[0];

  const flash = () => { setShot(true); window.setTimeout(() => setShot(false), 520); };
  useEffect(() => {
    const h = (e: Event) => { if ((e as CustomEvent).detail === s.id) { flash(); sfx('shutter'); } };
    window.addEventListener('pp:shot', h); return () => window.removeEventListener('pp:shot', h);
  }, [s.id]);

  const choose = async () => {
    if (isTauri) { const p = await pickPath(false, true); if (!p) return; const f = await importPhoto(p); if (f) { setPolaroid(s.id, { file: f }); flash(); sfx('shutter'); } }
    else fileRef.current?.click();
  };

  const nextFrame = (e: React.MouseEvent) => {
    e.stopPropagation();
    const idx = FRAME_STYLES.findIndex((f) => f.id === frame);
    const nxt = FRAME_STYLES[(idx + 1) % FRAME_STYLES.length];
    setPolaroid(s.id, { frame: nxt.id });
    sfx('tick', { gain: .9 });
  };

  const x = 6 + i * 113 + (i % 2) * 4;
  const showCap = frame === 'polaroid' || frame === 'classic' || frame === 'film';

  return (
    <div className={`pola f-${frame} ${shot ? 'shot' : ''}`} data-slot={s.id} style={{ left: x, ['--r2' as string]: `${-ROT[i] * 1.6}deg`, transform: `rotate(${ROT[i]}deg)` }}
      onMouseEnter={() => sfx('tick', { gain: .5 })}>
      {frame === 'polaroid' && <i className="pegc" style={{ background: PEG[i] }} />}
      {frame === 'washi' && <><i className="washi-l" /><i className="washi-r" /></>}
      {frame === 'pushpin' && <i className="pushpin-dot" style={{ background: PEG[i] }} />}
      <button className="stbtn" aria-label={`ganti gaya bingkai (${curStyle.name})`} title={`Gaya: ${curStyle.name} — klik untuk ganti`} onClick={nextFrame}>
        {curStyle.icon}
      </button>
      {s.file && <button className="x rm" aria-label="kosongkan foto" onClick={(e) => { e.stopPropagation(); setPolaroid(s.id, { file: null }); sfx('paper-peel'); }}>✕</button>}
      <div className="ph" onClick={choose} title="klik atau seret foto ke sini">
        {s.file && url ? <img src={url} alt={s.caption || 'foto'} draggable={false} /> : <Placeholder i={i} />}
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const d = await importPhoto(f); if (d) { setPolaroid(s.id, { file: d }); flash(); sfx('shutter'); } } e.target.value = ''; }} />
      {showCap && (
        <div className="cap" onClick={() => setEdit(true)}>
          {edit
            ? <input autoFocus maxLength={22} defaultValue={s.caption} onBlur={(e) => { setEdit(false); setPolaroid(s.id, { caption: e.target.value }); }} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).blur()} />
            : s.caption || <span className="p">{T.polaroidCaption}</span>}
        </div>
      )}
    </div>
  );
}

export function Polaroids() {
  const slots = useData((d) => d.polaroids);
  const hasHanging = slots.some((s) => (s.frame ?? 'polaroid') === 'polaroid');
  return (
    <div className="polas">
      {hasHanging && (
        <svg className="string" width="470" height="60" viewBox="0 0 470 60"><path d="M0 8Q235 46 470 6" stroke="var(--line)" strokeWidth="2.500" fill="none" /></svg>
      )}
      {slots.map((s, i) => <Slot key={s.id} s={s} i={i} />)}
    </div>
  );
}
