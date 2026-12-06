import { useRef, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { nid } from '../../lib/ids';
import { sfx } from '../../audio/engine';

interface Card { id: string; text: string; col: 0 | 1 | 2 }
interface Data { cards: Card[] }
const EMPTY: Data = { cards: [] };
const SAMPLE: Data = {
  cards: [
    { id: 'a', text: 'riset kompetitor', col: 0 },
    { id: 'b', text: 'tulis proposal', col: 1 },
    { id: 'c', text: 'desain logo', col: 1 },
    { id: 'd', text: 'kirim invoice', col: 2 },
  ],
};
const COLS = ['mau dikerjakan', 'lagi jalan', 'beres'] as const;
const TONE = ['var(--sticky-yellow)', 'var(--sticky-blue)', 'var(--sticky-sage)'];
const PER_PAGE = 3;

export function Kanban({ inst }: { inst: WidgetInst }) {
  const [data, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const [draft, setDraft] = useState('');
  const [pages, setPages] = useState<[number, number, number]>([0, 0, 0]);
  const [editId, setEditId] = useState<string | null>(null);
  const [drag, setDrag] = useState<{
    id: string;
    fromCol: 0 | 1 | 2;
    text: string;
    overCol: 0 | 1 | 2;
    x: number;
    y: number;
    dx: number;
    dy: number;
  } | null>(null);

  const colRefs = useRef<(HTMLDivElement | null)[]>([null, null, null]);
  const overColRef = useRef<0 | 1 | 2>(0);

  const setColPage = (ci: 0 | 1 | 2, next: number) => {
    setPages((p) => {
      const copy: [number, number, number] = [...p];
      copy[ci] = next;
      return copy;
    });
    sfx('page-flip', { gain: .5, rate: 1.25 });
  };

  const add = () => {
    const t = draft.trim();
    if (!t) return;
    set((d) => ({ cards: [...d.cards, { id: nid('k'), text: t.slice(0, 60), col: 0 }] }));
    setDraft('');
    // lompat ke halaman terakhir kolom 0 agar kartu baru langsung terlihat
    const nextCount = data.cards.filter((c) => c.col === 0).length + 1;
    setPages((p) => [Math.max(0, Math.ceil(nextCount / PER_PAGE) - 1), p[1], p[2]]);
    sfx('paper-stick');
  };

  const removeCard = (id: string) => {
    set((d) => ({ cards: d.cards.filter((x) => x.id !== id) }));
    sfx('paper-crumple', { gain: .6 });
  };

  const saveEdit = (id: string, val: string) => {
    const clean = val.trim();
    if (clean) set((d) => ({ cards: d.cards.map((c) => (c.id === id ? { ...c, text: clean.slice(0, 60) } : c)) }));
    setEditId(null);
  };

  const detectCol = (clientX: number, fallback: 0 | 1 | 2): 0 | 1 | 2 => {
    for (let i = 0; i < 3; i++) {
      const r = colRefs.current[i]?.getBoundingClientRect();
      if (r && clientX >= r.left - 8 && clientX <= r.right + 8) return i as 0 | 1 | 2;
    }
    return fallback;
  };

  const onCardDown = (e: React.PointerEvent, card: Card) => {
    if (editId === card.id || (e.target as HTMLElement).closest('button, input')) return;
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    const sx = e.clientX, sy = e.clientY;
    let started = false;
    overColRef.current = card.col;
    el.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!started && Math.hypot(dx, dy) < 5) return;
      if (!started) {
        started = true;
        sfx('paper-peel', { gain: .75 });
      }
      const over = detectCol(ev.clientX, overColRef.current);
      if (over !== overColRef.current) {
        overColRef.current = over;
        sfx('hover', { gain: .35, rate: 1.1 + over * 0.1 });
      }
      setDrag({ id: card.id, fromCol: card.col, text: card.text, overCol: over, x: ev.clientX, y: ev.clientY, dx, dy });
    };

    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      if (started) {
        const target = overColRef.current;
        if (target !== card.col) {
          set((d) => ({ cards: d.cards.map((c) => (c.id === card.id ? { ...c, col: target } : c)) }));
          const targetCount = data.cards.filter((c) => c.col === target).length + 1;
          setPages((p) => {
            const copy: [number, number, number] = [...p];
            copy[target] = Math.max(0, Math.ceil(targetCount / PER_PAGE) - 1);
            return copy;
          });
          if (target === 2) { sfx('stamp', { gain: .85 }); window.setTimeout(() => sfx('coin', { gain: .45 }), 120); }
          else sfx('paper-stick', { gain: .8 });
        } else {
          sfx('drop', { gain: .45 });
        }
        setDrag(null);
      }
    };

    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  };

  return (
    <div className="wcard kanban">
      <div className="kb-head">
        <h3 className="wtitle">{inst.title || 'kanban'}</h3>
        <div className="todo-input">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="kartu baru…" maxLength={60} />
          <button className="btn accent sm" onClick={add} aria-label="tambah">+</button>
        </div>
      </div>

      <div className="kb-cols">
        {COLS.map((name, idx) => {
          const ci = idx as 0 | 1 | 2;
          const all = data.cards.filter((c) => c.col === ci);
          const totalPages = Math.max(1, Math.ceil(all.length / PER_PAGE));
          const curPage = Math.min(pages[ci], totalPages - 1);
          const slice = all.slice(curPage * PER_PAGE, curPage * PER_PAGE + PER_PAGE);
          const isOver = drag && drag.overCol === ci && drag.fromCol !== ci;

          return (
            <div
              key={name}
              ref={(el) => { colRefs.current[ci] = el; }}
              className={`kb-col ${isOver ? 'drop-over' : ''}`}
            >
              <div className="kb-colhead">
                <span>{name}</span>
                <b>{all.length}</b>
              </div>

              <div className="kb-cards" key={`${ci}-${curPage}`}>
                {slice.map((c) => {
                  const isDragging = drag?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      className={`kb-card ${isDragging ? 'ghost' : ''}`}
                      style={{ background: TONE[ci] }}
                      onPointerDown={(e) => onCardDown(e, c)}
                      onDoubleClick={() => setEditId(c.id)}
                      title="Seret ke kolom lain • Klik 2x untuk edit"
                    >
                      {editId === c.id ? (
                        <input
                          className="kb-edit"
                          autoFocus
                          defaultValue={c.text}
                          maxLength={60}
                          onBlur={(e) => saveEdit(c.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit(c.id, (e.target as HTMLInputElement).value);
                            if (e.key === 'Escape') setEditId(null);
                          }}
                        />
                      ) : (
                        <span className="kb-txt">{c.text}</span>
                      )}
                      <button className="kb-x" aria-label="hapus" onClick={(e) => { e.stopPropagation(); removeCard(c.id); }}>✕</button>
                    </div>
                  );
                })}
                {slice.length === 0 && (
                  <div className="kb-empty">{isOver ? 'lepas di sini' : 'seret kartu ke sini'}</div>
                )}
              </div>

              {totalPages > 1 && (
                <div className="kb-pager">
                  <button disabled={curPage === 0} onClick={() => setColPage(ci, curPage - 1)} aria-label="halaman sebelumnya">‹</button>
                  <span className="mono">{curPage + 1}/{totalPages}</span>
                  <button disabled={curPage >= totalPages - 1} onClick={() => setColPage(ci, curPage + 1)} aria-label="halaman berikutnya">›</button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {drag && (
        <div
          className="kb-drag-preview"
          style={{
            background: TONE[drag.overCol],
            transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(${Math.max(-6, Math.min(6, drag.dx * 0.04))}deg) scale(1.04)`,
            left: '50%',
            top: '50%',
          }}
        >
          {drag.text}
        </div>
      )}
    </div>
  );
}
