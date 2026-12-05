import { useEffect, useRef, useState } from 'react';
import { useApp, useData } from '../store/store';
import { STAGE, WIDGET_SIZE, WidgetInst } from '../store/schema';
import { moveWidget, scaleWidget, removeWidget, updateWidget, duplicateWidget, layerWidget } from '../store/actions';
import { stageBox } from '../lib/files';
import { setStageScale, stageScale } from '../lib/hooks';
import { clamp } from '../lib/ids';
import { sfx } from '../audio/engine';
import { T } from '../lib/strings';

import { Stickies } from '../widgets/stickies/Stickies';
import { Pins } from '../widgets/pins/Pins';
import { Pet } from '../widgets/pet/Pet';
import { Controls } from '../widgets/controls/Controls';
import { AppDock } from '../widgets/appdock/AppDock';
import { CATALOG } from '../widgets/catalog';
import { EmptyState } from '../features/drawer/EmptyState';

const booted = performance.now();
const TINTS: { id: string; name: string; css?: string }[] = [
  { id: '', name: 'bawaan' }, { id: 'yellow', name: 'kuning', css: 'var(--sticky-yellow)' }, { id: 'pink', name: 'merah muda', css: 'var(--sticky-pink)' },
  { id: 'sage', name: 'hijau', css: 'var(--sticky-sage)' }, { id: 'blue', name: 'biru', css: 'var(--sticky-blue)' }, { id: 'theme', name: 'aksen', css: 'var(--sticky-theme)' },
];
const tintStyle = (t?: string): Record<string, string> => {
  const c = TINTS.find((x) => x.id === t)?.css;
  return c ? { '--paper': c, '--paper-2': `color-mix(in srgb, ${c} 78%, #fff)`, '--text': 'var(--sticky-ink)' } : {};
};

function WidgetMenu({ inst, onClose }: { inst: WidgetInst; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titled = CATALOG[inst.type].titled;
  useEffect(() => {
    const h = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('.w-cfg')) onClose(); };
    window.addEventListener('pointerdown', h, true); return () => window.removeEventListener('pointerdown', h, true);
  }, [onClose]);
  return (
    <div ref={ref} className="w-menu" role="dialog" aria-label={`pengaturan ${CATALOG[inst.type].title}`}>
      <b>{CATALOG[inst.type].title}</b>
      {titled && <label>judul<input value={inst.title ?? ''} maxLength={24} placeholder="judul bawaan" onChange={(e) => updateWidget(inst.id, { title: e.target.value }, false)} /></label>}
      <div className="w-tints" role="radiogroup" aria-label="warna kertas">
        {TINTS.map((t) => <button key={t.id} role="radio" aria-checked={(inst.tint ?? '') === t.id} aria-label={t.name} title={t.name} className={`w-tint ${(inst.tint ?? '') === t.id ? 'on' : ''}`} style={{ background: t.css ?? 'var(--paper)' }} onClick={() => { updateWidget(inst.id, { tint: t.id || undefined }); sfx('tick'); }}>{!t.css && '∅'}</button>)}
      </div>
      <div className="w-menu-row">
        <button className="btn sm" onClick={() => { layerWidget(inst.id, 'front'); }}>ke depan</button>
        <button className="btn sm" onClick={() => { layerWidget(inst.id, 'back'); }}>ke belakang</button>
      </div>
      <div className="w-menu-row">
        <button className="btn sm" onClick={() => { duplicateWidget(inst.id); onClose(); }}>gandakan</button>
        <button className={`btn sm ${inst.locked ? 'accent' : ''}`} aria-pressed={!!inst.locked} onClick={() => { updateWidget(inst.id, { locked: !inst.locked }); sfx('click'); }}>{inst.locked ? '🔒 terkunci' : 'kunci posisi'}</button>
      </div>
    </div>
  );
}

function W({ inst, i }: { inst: WidgetInst; i: number }) {
  const edit = useData((d) => d.settings.editLayout);
  const ref = useRef<HTMLDivElement>(null);
  const sz = WIDGET_SIZE[inst.type];
  const node = CATALOG[inst.type].node;
  const [menu, setMenu] = useState(false);
  const delay = performance.now() - booted < 2500 ? Math.min(i, 12) : 0;

  const onDown = (e: React.PointerEvent) => {
    if (!edit || inst.locked || (e.target as HTMLElement).closest('.w-x, .w-grow, .w-cfg, .w-menu')) return;
    e.preventDefault();
    const el = ref.current!; const sx = e.clientX, sy = e.clientY;
    el.setPointerCapture(e.pointerId); el.classList.add('dragging'); sfx('lift', { gain: .6 });
    let nx = inst.x, ny = inst.y;
    const w = sz.w * inst.s, h = sz.h * inst.s;
    const move = (ev: PointerEvent) => {
      nx = clamp(inst.x + (ev.clientX - sx) / stageScale, 0, STAGE.w - w); ny = clamp(inst.y + (ev.clientY - sy) / stageScale, 0, STAGE.h - h);
      el.style.translate = `${nx - inst.x}px ${ny - inst.y}px`;
    };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
      // commit dari posisi saat ini (tanpa lompatan), lalu transisi left/top menariknya ke titik grid
      el.style.transition = 'none'; el.style.left = `${nx}px`; el.style.top = `${ny}px`; el.style.translate = '';
      void el.offsetWidth; el.style.transition = '';
      moveWidget(inst.id, nx, ny); sfx('paper-stick', { gain: .8 });
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };

  const onGrow = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const el = ref.current!; const grip = e.currentTarget as HTMLElement; grip.setPointerCapture(e.pointerId);
    const sx = e.clientX, w0 = sz.w * inst.s; let s = inst.s;
    const move = (ev: PointerEvent) => {
      s = clamp((w0 + (ev.clientX - sx) / stageScale) / sz.w, 0.6, 1.6);
      el.style.width = `${sz.w * s}px`; el.style.height = `${sz.h * s}px`;
      (el.firstElementChild as HTMLElement).style.scale = String(s);
    };
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); scaleWidget(inst.id, s); sfx('tick'); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up);
  };

  if (!node) return null;
  return (
    <div ref={ref} className={`w ${edit ? 'editing' : ''}`} data-widget={inst.type}
      style={{ left: inst.x, top: inst.y, width: sz.w * inst.s, height: sz.h * inst.s, zIndex: menu ? 9999 : inst.z, ['--i' as string]: delay }} onPointerDown={onDown}>
      <div className="wc" style={{ width: sz.w, height: sz.h, scale: inst.s, ['--j' as string]: i % 5, ...tintStyle(inst.tint) }}>{node(inst)}</div>
      {edit && <>
        {!inst.locked && <button className="w-x" aria-label="lepas widget" onClick={() => removeWidget(inst.id)}>✕</button>}
        {!inst.locked && <i className="w-grow" onPointerDown={onGrow} aria-label="ubah ukuran" />}
        <button className={`w-cfg ${inst.locked ? 'locked' : ''}`} aria-label="pengaturan widget" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{inst.locked ? '🔒' : '⚙'}</button>
        {menu && <WidgetMenu inst={inst} onClose={() => setMenu(false)} />}
      </>}
    </div>
  );
}

export function Board() {
  const uiScale = useData((d) => d.settings.uiScale);
  const front = useApp((s) => s.ui.front);
  const drop = useApp((s) => s.ui.dropActive);
  const stage = useRef<HTMLDivElement>(null);
  const widgets = useData((d) => d.widgets);
  const boardId = useApp((st) => st.data.board);
  const dir = useApp((st) => st.ui.boardDir);
  const hasPet = widgets.some((w) => w.type === 'pet');
  const panel = useApp((s) => s.ui.panel);
  const empty = useData((d) => d.widgets.length === 0 && d.stickies.length === 0 && d.pins.length === 0);

  useEffect(() => {
    const fit = () => {
      const k = Math.min(innerWidth / STAGE.w, innerHeight / STAGE.h);
      const s = Math.max(0.3, k * uiScale);
      // uiScale > 1 memperbesar dari tengah; konten tetap terpusat
      const left = (innerWidth - STAGE.w * s) / 2, top = (innerHeight - STAGE.h * s) / 2;
      if (stage.current) stage.current.style.transform = `translate(${left}px, ${top}px) scale(${s})`;
      stageBox.left = left; stageBox.top = top; stageBox.scale = s; setStageScale(s);
      document.documentElement.style.setProperty('--u', String(k));
    };
    fit(); addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [uiScale]);

  return (
    <>
      <div className="board-bg" />
      <div className="board-vignette" />
      <div ref={stage} className={`stage ${front ? 'front' : ''}`}>
        <div key={boardId} className={`bd-layer ${dir > 0 ? 'from-r' : 'from-l'}`}>
          {widgets.map((w, i) => w.type !== 'pet' && <W key={w.id} inst={w} i={i} />)}
          {hasPet && <><div className="floor" /><Pet /></>}
          <Pins />
          <Stickies />
        </div>
        {empty && !panel && <EmptyState />}
        <Controls />
      </div>
      <AppDock />
      {drop && <div className="dropzone"><span>{T.pinDrop}</span></div>}
    </>
  );
}
