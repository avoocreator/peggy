import { useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { mutate, getState } from '../../store/store';
import { award, revoke } from '../../store/rewards';
import { toast } from '../../store/actions';
import { addDays, dateKey, HARI_PENDEK } from '../../lib/date';
import { nid } from '../../lib/ids';
import { sfx } from '../../audio/engine';

interface Habit { id: string; name: string; done: Record<string, 1> }
interface Data { habits: Habit[] }
const EMPTY: Data = { habits: [] };
const t = dateKey(new Date(Date.now() - 864e5 * 0)), y1 = dateKey(addDays(new Date(), -1)), y2 = dateKey(addDays(new Date(), -2));
const SAMPLE: Data = { habits: [{ id: 'a', name: 'minum air', done: { [t]: 1, [y1]: 1, [y2]: 1 } }, { id: 'b', name: 'baca 10 menit', done: { [y1]: 1 } }, { id: 'c', name: 'jalan kaki', done: { [t]: 1, [y2]: 1 } }] };
const PER_PAGE = 2;

function streak(h: Habit): number {
  let n = 0; let d = new Date();
  if (!h.done[dateKey(d)]) d = addDays(d, -1);
  while (h.done[dateKey(d)]) { n++; d = addDays(d, -1); }
  return n;
}

export function HabitTracker({ inst }: { inst: WidgetInst }) {
  const [data, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const [text, setText] = useState('');
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i - 6));
  const today = dateKey();

  const totalPages = Math.max(1, Math.ceil(data.habits.length / PER_PAGE));
  const curPage = Math.min(page, totalPages - 1);
  const visible = data.habits.slice(curPage * PER_PAGE, curPage * PER_PAGE + PER_PAGE);

  const goPage = (next: number) => {
    const clamped = Math.max(0, Math.min(totalPages - 1, next));
    if (clamped === curPage) return;
    setDir(clamped > curPage ? 1 : -1);
    setPage(clamped);
    sfx('page-flip', { gain: .55, rate: 1.2 });
  };

  const toggle = (id: string, key: string) => {
    const was = !!data.habits.find((h) => h.id === id)?.done[key];
    set((d) => ({ habits: d.habits.map((h) => { if (h.id !== id) return h; const done = { ...h.done }; if (done[key]) delete done[key]; else done[key] = 1; return { ...h, done }; }) }));
    sfx(was ? 'uncheck' : 'stamp');
    if (key !== today) return;
    const hs = getState().data.wdata[inst.id] as Data | undefined;
    const list = hs?.habits ?? [];
    const ref = `habit:${inst.id}:${today}`;
    if (list.length >= 2 && list.every((h) => h.done[today])) {
      let got = false;
      mutate((d) => { const r = award(d, 'habit', ref); got = !!r.entry; return r.data; });
      if (got) { sfx('coin'); toast('Semua kebiasaan hari ini beres! +3 koin'); }
    } else mutate((d) => revoke(d, ref));
  };

  const add = () => {
    const n = text.trim();
    if (!n || data.habits.length >= 6) return;
    const nextLen = data.habits.length + 1;
    set((d) => ({ habits: [...d.habits, { id: nid('h'), name: n.slice(0, 36), done: {} }] }));
    setText('');
    setDir(1);
    setPage(Math.max(0, Math.ceil(nextLen / PER_PAGE) - 1));
    sfx('paper-stick');
  };

  return (
    <div className="wcard habit">
      <div className="hb-bar">
        <h3 className="wtitle">{inst.title || 'kebiasaan'}</h3>
        {totalPages > 1 && (
          <div className="hb-pager">
            <button disabled={curPage === 0} onClick={() => goPage(curPage - 1)} aria-label="halaman sebelumnya">‹</button>
            <div className="hb-dots">
              {Array.from({ length: totalPages }, (_, i) => (
                <button key={i} className={i === curPage ? 'on' : ''} onClick={() => goPage(i)} aria-label={`halaman ${i + 1}`} />
              ))}
            </div>
            <button disabled={curPage >= totalPages - 1} onClick={() => goPage(curPage + 1)} aria-label="halaman berikutnya">›</button>
          </div>
        )}
      </div>

      <div className={`hb-deck ${dir > 0 ? 'slide-r' : 'slide-l'}`} key={curPage}>
        {visible.map((h) => {
          const st = streak(h);
          return (
            <div className="hb-item" key={h.id}>
              <div className="hb-top">
                <span className="hb-name" title={h.name}>{h.name}</span>
                <div className="hb-meta">
                  {st > 0 && <span className="hb-streak" title={`${st} hari beruntun`}>{st}h</span>}
                  <button className="hb-del" aria-label={`hapus ${h.name}`} onClick={() => { set((d) => ({ habits: d.habits.filter((x) => x.id !== h.id) })); sfx('paper-peel'); }}>✕</button>
                </div>
              </div>
              <div className="hb-days">
                {days.map((d) => {
                  const k = dateKey(d);
                  const on = !!h.done[k];
                  const isToday = k === today;
                  const lbl = HARI_PENDEK[d.getDay()].slice(0, 1);
                  return (
                    <button
                      key={k}
                      className={`hb-day ${on ? 'on' : ''} ${isToday ? 'today' : ''}`}
                      onClick={() => toggle(h.id, k)}
                      aria-pressed={on}
                      aria-label={`${h.name} ${HARI_PENDEK[d.getDay()]} ${k}`}
                      title={`${HARI_PENDEK[d.getDay()]} (${k})`}
                    >
                      <span className="hb-dlbl">{lbl}</span>
                      <span className="hb-box">
                        {on && <svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" /><path d="M6.2 10.5l2.8 2.8 5-5.6" /></svg>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {!data.habits.length && <p className="wempty">tambah kebiasaan kecil, centang tiap hari</p>}
      </div>

      {data.habits.length < 6 && (
        <div className="todo-input"><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="kebiasaan baru…" maxLength={36} /><button className="btn accent sm" onClick={add} aria-label="tambah">+</button></div>
      )}
    </div>
  );
}
