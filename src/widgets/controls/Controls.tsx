import { useEffect, useRef, useState } from 'react';
import { useData, setUi, useApp } from '../../store/store';
import { updateSettings, undoBoard, redoBoard, switchBoard } from '../../store/actions';
import { coinBalance } from '../../store/rewards';
import { Icon } from '../common';
import { sfx } from '../../audio/engine';

/** Kontrol kecil di pojok papan: koin (jika ada pet), tambah widget, edit, pengaturan. */
export function Controls() {
  const coins = useData(coinBalance);
  const hasPet = useData((d) => d.widgets.some((w) => w.type === 'pet'));
  const edit = useData((d) => d.settings.editLayout);
  const open = useApp((s) => s.ui.panel === 'drawer');
  const hist = useApp((st) => st.ui.hist);
  const boards = useData((d) => d.boards);
  const board = useData((d) => d.board);
  const prev = useRef(coins);
  const [pulse, setPulse] = useState(false);
  useEffect(() => { if (coins > prev.current) { setPulse(true); const t = window.setTimeout(() => setPulse(false), 900); prev.current = coins; return () => window.clearTimeout(t); } prev.current = coins; }, [coins]);
  return (
    <div className="controls">
      {boards.length > 1 && (
        <div className="boardtabs" role="tablist" aria-label="papan">
          {boards.map((b) => <button key={b.id} role="tab" aria-selected={b.id === board} className={`bt ${b.id === board ? 'on' : ''}`} onClick={() => switchBoard(b.id)} title={b.name}><i />{b.id === board && <span>{b.name}</span>}</button>)}
        </div>
      )}
      {edit && <>
        <button className="iconbtn" disabled={!hist.u} onClick={undoBoard} aria-label="urungkan" title="urungkan (Ctrl+Z)">↶</button>
        <button className="iconbtn" disabled={!hist.r} onClick={redoBoard} aria-label="ulangi" title="ulangi (Ctrl+Shift+Z)">↷</button>
      </>}
      {hasPet && <button className={`coinchip ${pulse ? 'pulse' : ''}`} onClick={() => { sfx('whoosh-open'); setUi({ panel: 'wardrobe' }); }} aria-label={`${coins} koin fokus, buka wardrobe`}><i />{coins}</button>}
      <button className={`iconbtn plus ${open ? 'on' : ''}`} onClick={() => { sfx('whoosh-open'); updateSettings({ editLayout: true }); setUi({ panel: open ? null : 'drawer' }); }} aria-label="tambah widget" title="tambah widget">＋</button>
      <button className={`iconbtn ${edit ? 'on' : ''}`} onClick={() => { updateSettings({ editLayout: !edit }); sfx('click'); }} aria-label="mode atur" aria-pressed={edit} title="atur widget (geser, ubah ukuran, lepas)">{Icon.layout}</button>
      <button className="iconbtn" onClick={() => { sfx('whoosh-open'); setUi({ panel: 'settings' }); }} aria-label="pengaturan" title="pengaturan">{Icon.gear}</button>
    </div>
  );
}
