import { useMemo, useState } from 'react';
import { useData, setUi } from '../../store/store';
import { addWidget, applyTemplate, clearWidgets, addSticky, addBoard, renameBoard, deleteBoard, switchBoard, boardCode, importBoardCode, toast } from '../../store/actions';
import { CATALOG, CATALOG_ORDER, CATS, Cat } from '../../widgets/catalog';
import { TEMPLATES } from '../../store/templates';
import { Icon } from '../../widgets/common';
import { WIDGET_SIZE, WidgetType } from '../../store/schema';
import { SHEET_URLS } from '../../assets/manifest';
import { sfx } from '../../audio/engine';

const BOX = { w: 212, h: 150 };

/** Gambar widget yang sebenarnya, diperkecil. Tidak bisa diklik (klik jatuh ke kartunya). */
function Preview({ type }: { type: WidgetType | 'sticky' }) {
  const petId = useData((d) => d.pet.lockedId);
  let w: number, h: number, inner;
  if (type === 'sticky') {
    w = 200; h = 180;
    inner = <div className="sticky c-yellow" style={{ position: 'relative', width: 200, height: 180, rotate: '-3deg', animation: 'none' }}><i className="tape" /><div className="body">catatan tempel…</div></div>;
  } else if (type === 'pet') {
    w = 96; h = 96;
    inner = <div style={{ width: 96, height: 96, backgroundImage: `url(${SHEET_URLS[petId]})`, backgroundSize: `${6 * 96}px ${7 * 96}px`, backgroundRepeat: 'no-repeat', imageRendering: 'pixelated' }} />;
  } else { ({ w, h } = WIDGET_SIZE[type]); inner = CATALOG[type].node!({ id: 'preview', type, x: 0, y: 0, s: 1, z: 0 }); }
  const k = Math.min((BOX.w - 16) / w, (BOX.h - 16) / h, 1);
  return (
    <div className="dr-prev" aria-hidden="true">
      <div className="dr-scale" style={{ width: w, height: h, scale: k, left: (BOX.w - w * k) / 2, top: (BOX.h - h * k) / 2 }}>{inner}</div>
    </div>
  );
}

/** Laci widget: tambah apa saja ke papan. Tidak modal, papan tetap bisa diatur di belakangnya. */
export function Drawer() {
  const widgets = useData((d) => d.widgets);
  const boards = useData((d) => d.boards);
  const board = useData((d) => d.board);
  const has = (t: string) => widgets.some((w) => w.type === t);
  const [just, setJust] = useState<string | null>(null);
  const [cat, setCat] = useState<Cat | 'all'>('all');
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const added = (k: string) => { setJust(k); window.setTimeout(() => setJust((j) => (j === k ? null : j)), 900); };
  const list = useMemo(() => CATALOG_ORDER.filter((t) => (cat === 'all' || CATALOG[t].cat === cat) && (`${CATALOG[t].title} ${CATALOG[t].desc}`.toLowerCase().includes(q.trim().toLowerCase()))), [cat, q]);
  const showSticky = (cat === 'all' || cat === 'kerja') && 'sticky note catatan tempel'.includes(q.trim().toLowerCase());
  const act = (fn: () => void) => ({ role: 'button' as const, tabIndex: 0, onClick: fn, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } } });

  const copyCode = async () => {
    try { await navigator.clipboard.writeText(boardCode()); toast('Kode papan disalin ✓'); sfx('coin', { gain: .5 }); } catch { setCode(boardCode()); toast('Salin kode dari kotak di bawah.'); }
  };
  const doImport = () => {
    const n = importBoardCode(code);
    if (n === null) { toast('Kode tidak valid.'); sfx('error'); } else { toast(`Papan baru dengan ${n} widget ✓`); setCode(''); }
  };

  return (
    <aside className="panel drawer" aria-label="laci widget">
      <header className="panel-head">
        <h2 className="display">tambah ke papan</h2>
        <button className="iconbtn" onClick={() => { sfx('whoosh-close'); setUi({ panel: null }); }} aria-label="tutup">✕</button>
      </header>
      <p className="muted" style={{ margin: '4px 0 10px' }}>Klik untuk menempelkan. Lalu geser, ubah ukuran lewat sudut kanan-bawah, atau atur lewat ⚙.</p>
      <input className="dr-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="cari widget…" aria-label="cari widget" />
      <div className="dr-cats" role="tablist">{CATS.map((c) => <button key={c.id} role="tab" aria-selected={cat === c.id} className={cat === c.id ? 'on' : ''} onClick={() => { setCat(c.id); sfx('tick'); }}>{c.name}</button>)}</div>
      <div className="dr-grid">
        {list.map((t) => {
          const c = CATALOG[t]; const dis = !!c.single && has(t);
          return (
            <div key={t} aria-disabled={dis} className={`dr-item ${just === t ? 'just' : ''}`} {...act(() => { if (!dis) { addWidget(t); added(t); } })} tabIndex={dis ? -1 : 0}>
              <Preview type={t} />
              <b>{c.title}</b><small>{dis ? 'sudah ada di papan' : just === t ? '✓ ditempel ke papan' : c.desc}</small>
            </div>
          );
        })}
        {showSticky && (
          <div className={`dr-item ${just === 'sticky' ? 'just' : ''}`} {...act(() => { addSticky('', 'yellow'); sfx('paper-stick'); added('sticky'); })}>
            <Preview type="sticky" /><b>Sticky note</b><small>{just === 'sticky' ? '✓ ditempel ke papan' : 'Catatan tempel, bisa banyak.'}</small>
          </div>
        )}
        {!list.length && !showSticky && <p className="muted">tidak ada yang cocok</p>}
      </div>

      <h3 className="display dr-h">papan</h3>
      <div className="dr-boards">
        {boards.map((b) => (
          <div className={`dr-board ${b.id === board ? 'on' : ''}`} key={b.id}>
            <button className="dr-bgo" onClick={() => switchBoard(b.id)} aria-label={`buka ${b.name}`} aria-current={b.id === board}>{b.id === board ? '●' : '○'}</button>
            <input value={b.name} maxLength={24} onChange={(e) => renameBoard(b.id, e.target.value)} aria-label="nama papan" />
            {boards.length > 1 && <button className="hb-del vis" onClick={() => deleteBoard(b.id)} aria-label={`hapus ${b.name}`}>✕</button>}
          </div>
        ))}
        {boards.length < 8 && <button className="btn sm" onClick={() => { sfx('whoosh-open'); addBoard(); }}>＋ papan baru</button>}
      </div>

      <h3 className="display dr-h">template</h3>
      <div className="dr-grid">
        {TEMPLATES.map((t) => <div key={t.id} className="dr-item tpl" {...act(() => applyTemplate(t.items))}><b>{t.name}</b><small>{t.desc}</small></div>)}
      </div>

      <h3 className="display dr-h">bagikan susunan</h3>
      <p className="muted" style={{ margin: '0 0 6px' }}>Salin kode papan ini untuk dikirim ke teman. Isi pribadi (tugas, kebiasaan, dll.) tidak ikut.</p>
      <div className="dr-share">
        <button className="btn sm" onClick={copyCode} disabled={!widgets.length}>salin kode papan</button>
      </div>
      <textarea className="dr-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="tempel kode papan di sini…" rows={2} aria-label="kode papan" />
      <button className="btn sm" disabled={!code.trim()} onClick={doImport}>impor sebagai papan baru</button>

      <button className="btn" style={{ marginTop: 18 }} disabled={widgets.length === 0} onClick={clearWidgets}>{Icon.reset} kosongkan papan ini</button>
    </aside>
  );
}
