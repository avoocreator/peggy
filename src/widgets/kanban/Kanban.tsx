import { useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { nid } from '../../lib/ids';
import { sfx } from '../../audio/engine';

interface Card { id: string; text: string; col: 0 | 1 | 2 }
interface Data { cards: Card[] }
const EMPTY: Data = { cards: [] };
const SAMPLE: Data = { cards: [{ id: 'a', text: 'riset kompetitor', col: 0 }, { id: 'b', text: 'tulis proposal', col: 1 }, { id: 'c', text: 'desain logo', col: 1 }, { id: 'd', text: 'kirim invoice', col: 2 }] };
const COLS = ['mau dikerjakan', 'lagi jalan', 'beres'] as const;
const TONE = ['var(--sticky-yellow)', 'var(--sticky-blue)', 'var(--sticky-sage)'];

export function Kanban({ inst }: { inst: WidgetInst }) {
  const [data, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const [draft, setDraft] = useState('');
  const move = (id: string, dir: -1 | 1) => { set((d) => ({ cards: d.cards.map((c) => (c.id === id ? { ...c, col: Math.min(2, Math.max(0, c.col + dir)) as Card['col'] } : c)) })); sfx(dir > 0 ? 'stamp' : 'paper-stick', { gain: .7 }); };
  const add = () => { const t = draft.trim(); if (!t) return; set((d) => ({ cards: [...d.cards, { id: nid('k'), text: t.slice(0, 60), col: 0 }] })); setDraft(''); sfx('paper-stick'); };
  return (
    <div className="wcard kanban">
      <div className="kb-head"><h3 className="wtitle">{inst.title || 'kanban'}</h3>
        <div className="todo-input"><input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="kartu baru…" maxLength={60} /><button className="btn accent sm" onClick={add} aria-label="tambah">+</button></div></div>
      <div className="kb-cols">
        {COLS.map((name, ci) => {
          const cards = data.cards.filter((c) => c.col === ci);
          return (
            <div className="kb-col" key={name}>
              <div className="kb-colhead">{name}<b>{cards.length}</b></div>
              <div className="kb-cards">
                {cards.map((c) => (
                  <div className="kb-card" key={c.id} style={{ background: TONE[ci] }}>
                    <span>{c.text}</span>
                    <span className="kb-acts">
                      {ci > 0 && <button aria-label="mundur" onClick={() => move(c.id, -1)}>◂</button>}
                      {ci < 2 && <button aria-label="maju" onClick={() => move(c.id, 1)}>▸</button>}
                      <button aria-label="hapus" onClick={() => { set((d) => ({ cards: d.cards.filter((x) => x.id !== c.id) })); sfx('paper-crumple', { gain: .6 }); }}>✕</button>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
