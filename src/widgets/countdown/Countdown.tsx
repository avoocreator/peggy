import { useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { useNow } from '../../lib/hooks';
import { addDays, dateKey, parseKey, startOfDay } from '../../lib/date';
import { nid } from '../../lib/ids';
import { sfx } from '../../audio/engine';

interface Item { id: string; name: string; date: string }
interface Data { items: Item[] }
const EMPTY: Data = { items: [] };
const SAMPLE: Data = { items: [{ id: 'a', name: 'Libur akhir tahun', date: dateKey(addDays(new Date(), 27)) }, { id: 'b', name: 'Deadline proyek', date: dateKey(addDays(new Date(), 6)) }, { id: 'c', name: 'Ulang tahun Ibu', date: dateKey(addDays(new Date(), 0)) }] };

function label(days: number): { big: string; small: string } {
  if (days === 0) return { big: 'hari', small: 'ini!' };
  if (days === 1) return { big: '1', small: 'hari lagi' };
  if (days === -1) return { big: '1', small: 'hari lalu' };
  return days > 0 ? { big: String(days), small: 'hari lagi' } : { big: String(-days), small: 'hari lalu' };
}

export function Countdown({ inst }: { inst: WidgetInst }) {
  const [data, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const now = useNow(60_000);
  const [name, setName] = useState(''); const [date, setDate] = useState('');
  const today = startOfDay(now).getTime();
  const sorted = [...data.items].sort((a, b) => parseKey(a.date).getTime() - parseKey(b.date).getTime());
  const add = () => {
    if (!name.trim() || !date) return;
    set((d) => ({ items: [...d.items, { id: nid('c'), name: name.trim().slice(0, 28), date }].slice(-12) }));
    setName(''); setDate(''); sfx('paper-stick');
  };
  return (
    <div className="wcard countdown">
      <h3 className="wtitle">{inst.title || 'hitung mundur'}</h3>
      <div className="cd-list">
        {sorted.slice(0, 3).map((it) => {
          const days = Math.round((parseKey(it.date).getTime() - today) / 864e5);
          const l = label(days);
          return (
            <div className={`cd-item ${days < 0 ? 'past' : days <= 3 ? 'soon' : ''}`} key={it.id}>
              <div className="cd-num"><b>{l.big}</b><small>{l.small}</small></div>
              <span className="cd-name" title={it.name}>{it.name}</span>
              <button className="hb-del" aria-label={`hapus ${it.name}`} onClick={() => { set((d) => ({ items: d.items.filter((x) => x.id !== it.id) })); sfx('paper-peel'); }}>✕</button>
            </div>
          );
        })}
        {!sorted.length && <p className="wempty">tambah tanggal yang kamu tunggu-tunggu</p>}
      </div>
      <div className="cd-add"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="acara…" maxLength={28} onKeyDown={(e) => e.key === 'Enter' && add()} /><input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="tanggal" /><button className="btn accent sm" onClick={add} aria-label="tambah">+</button></div>
    </div>
  );
}
