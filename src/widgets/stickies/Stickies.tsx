import { useRef, useState, useEffect } from 'react';
import { useData } from '../../store/store';
import { STAGE, Sticky as StickyT } from '../../store/schema';
import { updateSticky, bringFront, deleteSticky, STICKY_COLORS } from '../../store/actions';
import { stageScale } from '../../lib/hooks';
import { clamp } from '../../lib/ids';
import { T } from '../../lib/strings';
import { sfx } from '../../audio/engine';
import { ClipDeco } from '../common';

const COLOR_VAR: Record<string, string> = { yellow: 'var(--sticky-yellow)', pink: 'var(--sticky-pink)', sage: 'var(--sticky-sage)', blue: 'var(--sticky-blue)', theme: 'var(--sticky-theme)' };

function Note({ s, clip }: { s: StickyT; clip: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(s.text);
  useEffect(() => setText(s.text), [s.text]);

  const onDown = (e: React.PointerEvent) => {
    const tg = e.target as HTMLElement;
    if (tg.closest('button, textarea, .grow')) return;
    const node = el.current!;
    bringFront(s.id);
    const sx = e.clientX, sy = e.clientY;
    let moved = false, lx = e.clientX, lt = performance.now(), vx = 0, tilt = 0, raf = 0;
    let tx = 0, ty = 0, cx = 0, cy = 0;   // target dan posisi tampil (mengejar target, jadi terasa berbobot)
    const base = s.rotation;
    node.setPointerCapture(e.pointerId);
    const frame = () => {
      tilt += (clamp(vx * 0.35, -14, 14) - tilt) * 0.2;
      vx *= 0.85;
      cx += (tx - cx) * 0.32; cy += (ty - cy) * 0.32;
      node.style.setProperty('--tx', `${cx}px`); node.style.setProperty('--ty', `${cy}px`);
      node.style.setProperty('--rot', `${base + tilt}deg`);
      raf = requestAnimationFrame(frame);
    };
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / stageScale, dy = (ev.clientY - sy) / stageScale;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) { moved = true; node.classList.add('lifting'); sfx('paper-peel'); sfx('lift', { gain: .5 }); raf = requestAnimationFrame(frame); }
      const px = (s.x / 100) * STAGE.w, py = (s.y / 100) * STAGE.h;
      tx = clamp(px + dx, 0, STAGE.w - s.w) - px; ty = clamp(py + dy, 0, STAGE.h - 60 - s.h * 0.5) - py;
      const now = performance.now(); const dt = Math.max(1, now - lt);
      vx = ((ev.clientX - lx) / dt) * 16; lx = ev.clientX; lt = now;
    };
    const up = () => {
      node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up);
      cancelAnimationFrame(raf);
      if (!moved) { setEditing(true); return; }
      // commit dari posisi yang sedang tampil supaya tidak ada lompatan
      const px = (s.x / 100) * STAGE.w + cx, py = (s.y / 100) * STAGE.h + cy;
      node.classList.remove('lifting');     // scale + rotasi kembali dengan spring (bouncy)
      node.style.setProperty('--tx', '0px'); node.style.setProperty('--ty', '0px'); node.style.setProperty('--rot', `${base}deg`);
      updateSticky(s.id, { x: (px / STAGE.w) * 100, y: (py / STAGE.h) * 100 });
      sfx('paper-stick'); sfx('drop', { gain: .7 });
    };
    node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  };

  const onGrow = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const sx = e.clientX, sy = e.clientY, w0 = s.w, h0 = s.h;
    const t = e.target as HTMLElement; t.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const w = Math.round(clamp(w0 + (ev.clientX - sx) / stageScale, 105, 440));
      const h = Math.round(clamp(h0 + (ev.clientY - sy) / stageScale, 95, 440));
      updateSticky(s.id, { w, h });
    };
    const up = () => { t.removeEventListener('pointermove', move); t.removeEventListener('pointerup', up); t.removeEventListener('pointercancel', up); sfx('tick'); };
    t.addEventListener('pointermove', move); t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
  };

  return (
    <div ref={el} className={`sticky c-${s.color}`} data-sticky={s.id}
      style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.w, height: s.h, zIndex: 10 + s.z, ['--rot' as string]: `${s.rotation}deg` }}
      onPointerDown={onDown}>
      <ClipDeco style={clip} />
      <button className="x" aria-label="hapus sticky" onClick={() => deleteSticky(s.id)}>✕</button>
      {editing
        ? <textarea autoFocus value={text} placeholder={T.stickyPlaceholder} onChange={(e) => { setText(e.target.value); updateSticky(s.id, { text: e.target.value }); if (Math.random() < .6) sfx('key', { gain: .4 }); }}
            onBlur={() => setEditing(false)} onKeyDown={(e) => e.key === 'Escape' && setEditing(false)} aria-label="isi sticky" />
        : <div className="body">{s.text || <span className="ph">{T.stickyPlaceholder}</span>}</div>}
      <div className="tools">
        {STICKY_COLORS.map((c) => <button key={c} className="dot" style={{ background: COLOR_VAR[c] }} aria-label={`warna ${c}`} onClick={() => { updateSticky(s.id, { color: c }); sfx('pop', { rate: 1.3 }); }} />)}
      </div>
      <i className="grow" onPointerDown={onGrow} />
    </div>
  );
}

export function Stickies() {
  const board = useData((d) => d.board);
  const all = useData((d) => d.stickies);
  const list = all.filter((s) => (s.board ?? 'main') === board);
  const clip = useData((d) => d.settings.clipStyle);
  return <>{list.map((s) => <Note key={s.id} s={s} clip={clip} />)}</>;
}
