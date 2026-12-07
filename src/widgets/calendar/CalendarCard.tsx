import { useMemo, useState } from 'react';
import { useCalendarEvents, syncCalendar } from './calendar';
import { expand, onDay, Instance } from './ics';
import { useData, setUi } from '../../store/store';
import { addLocalCalEvent, updateLocalCalEvent, deleteLocalCalEvent } from '../../store/actions';
import { BULAN, HARI_PENDEK, addDays, dateKey, fmtAgenda, fmtTime, sameDay, startOfDay } from '../../lib/date';
import { useNow } from '../../lib/hooks';
import { T } from '../../lib/strings';
import { sfx } from '../../audio/engine';
import type { LocalCalEvent } from '../../store/schema';

const DOW = ['SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB', 'MIN'];

export function CalendarCard() {
  const now = useNow(60_000);
  const events = useCalendarEvents();
  const cal = useData((d) => d.calendar);
  const localEvents = cal.localEvents ?? [];

  const [view, setView] = useState(() => ({ y: now.getFullYear(), m: now.getMonth() }));
  const [sel, setSel] = useState<Date>(() => startOfDay(now));
  const [busy, setBusy] = useState(false);

  // Form tambah / edit acara & tugas langsung di kartu kalender
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [kind, setKind] = useState<'event' | 'task'>('event');

  const selKey = dateKey(sel);
  const first = new Date(view.y, view.m, 1);
  const gridStart = addDays(first, -((first.getDay() + 6) % 7));
  const cells = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)), [view.y, view.m]); // eslint-disable-line
  const inst = useMemo(() => expand(events, gridStart, addDays(gridStart, 60)), [events, view.y, view.m]); // eslint-disable-line

  const localByDate = useMemo(() => {
    const map = new Map<string, LocalCalEvent[]>();
    for (const ev of localEvents) {
      const list = map.get(ev.date);
      if (list) list.push(ev);
      else map.set(ev.date, [ev]);
    }
    map.forEach((l) => l.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')));
    return map;
  }, [localEvents]);

  const dayIcal: Instance[] = useMemo(() => onDay(inst, sel), [inst, sel]);
  const dayLocal: LocalCalEvent[] = localByDate.get(selKey) ?? [];

  const nav = (n: number) => {
    const d = new Date(view.y, view.m + n, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
    sfx('page-flip', { gain: .5, rate: 1.3 });
  };
  const refresh = async () => { setBusy(true); await syncCalendar(); setBusy(false); sfx('pop'); };

  const openAdd = () => {
    setEditId(null);
    setTitle('');
    setTime('');
    setKind('event');
    setFormOpen(true);
    sfx('click');
  };

  const openEdit = (ev: LocalCalEvent) => {
    setEditId(ev.id);
    setTitle(ev.title);
    setTime(ev.time ?? '');
    setKind(ev.kind);
    setFormOpen(true);
    sfx('tick');
  };

  const submitForm = () => {
    const clean = title.trim();
    if (!clean) return;
    if (editId) {
      updateLocalCalEvent(editId, { title: clean.slice(0, 60), time: time.trim() || undefined, kind });
      sfx('paper-stick');
    } else {
      addLocalCalEvent({ date: selKey, title: clean.slice(0, 60), time: time.trim() || undefined, kind });
    }
    setFormOpen(false);
    setEditId(null);
    setTitle('');
    setTime('');
  };

  const t = cal.lastSyncAt ? fmtTime(new Date(cal.lastSyncAt)) : '';
  const connected = !!cal.icalUrl;

  return (
    <div className="card cal">
      <div className="cal-head">
        <div><div className="m display">{BULAN[view.m]}</div><div className="y mono">{view.y}</div></div>
        <div className="cal-nav">
          <button aria-label="bulan lalu" onClick={() => nav(-1)}>‹</button>
          <button aria-label="hari ini" title="ke hari ini" onClick={() => { const td = startOfDay(now); setView({ y: td.getFullYear(), m: td.getMonth() }); setSel(td); sfx('tick'); }}>•</button>
          <button aria-label="bulan depan" onClick={() => nav(1)}>›</button>
        </div>
      </div>

      <div className="cal-grid" role="grid">
        {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
        {cells.map((c) => {
          const ck = dateKey(c);
          const hasIcal = onDay(inst, c).length > 0;
          const hasLocal = (localByDate.get(ck)?.length ?? 0) > 0;
          const cls = ['d', c.getMonth() !== view.m && 'out', sameDay(c, now) && 'today', sameDay(c, sel) && 'sel'].filter(Boolean).join(' ');
          return (
            <div
              key={c.getTime()}
              className={cls}
              onClick={() => { setSel(startOfDay(c)); setFormOpen(false); sfx('tick', { rate: 1.15 }); }}
            >
              {c.getDate()}
              {(hasIcal || hasLocal) && <i className={`ev ${hasLocal ? 'loc' : ''}`} />}
            </div>
          );
        })}
      </div>

      <div className="agenda">
        <div className="cal-ag-head">
          <div>
            <div className="display" style={{ fontSize: 19, color: 'var(--head)', lineHeight: 1.1 }}>{fmtAgenda(sel, now)}</div>
          </div>
          <button className="btn accent sm" onClick={() => (formOpen ? setFormOpen(false) : openAdd())} aria-label="tambah acara atau tugas">
            {formOpen ? 'batal' : '+ acara'}
          </button>
        </div>

        {formOpen && (
          <div className="cal-form">
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submitForm(); if (e.key === 'Escape') setFormOpen(false); }}
              placeholder={kind === 'task' ? 'nama tugas…' : 'nama acara…'}
              maxLength={60}
            />
            <div className="cal-form-row">
              <div className="cal-kind">
                <button className={kind === 'event' ? 'on' : ''} onClick={() => { setKind('event'); sfx('tick'); }}>Acara</button>
                <button className={kind === 'task' ? 'on' : ''} onClick={() => { setKind('task'); sfx('tick'); }}>Tugas</button>
              </div>
              <input className="cal-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="jam" title="Jam (opsional)" />
              <button className="btn accent sm" disabled={!title.trim()} onClick={submitForm}>{editId ? 'simpan' : 'tambah'}</button>
            </div>
          </div>
        )}

        <div className="cal-list">
          {dayLocal.map((ev) => (
            <div className={`ev local ${ev.done ? 'done' : ''}`} key={ev.id}>
              {ev.kind === 'task' ? (
                <button
                  className={`cal-chk ${ev.done ? 'on' : ''}`}
                  aria-label="tandai selesai"
                  onClick={() => {
                    updateLocalCalEvent(ev.id, { done: !ev.done });
                    sfx(ev.done ? 'uncheck' : 'check');
                  }}
                >
                  {ev.done ? '✓' : ''}
                </button>
              ) : (
                <span className="tag">{ev.time || T.allDay}</span>
              )}
              <span className="t" title="Klik untuk edit" onClick={() => openEdit(ev)}>
                {ev.kind === 'task' && ev.time ? <em className="mono">{ev.time} </em> : null}
                {ev.title}
              </span>
              <button className="cal-del" aria-label="hapus" onClick={() => deleteLocalCalEvent(ev.id)}>✕</button>
            </div>
          ))}

          {dayIcal.map((e, i) => (
            <div className="ev" key={e.uid + i}>
              <span className="tag">{e.allDay ? T.allDay : fmtTime(new Date(e.start))}</span>
              <span className="t" title={e.title}>{e.title}</span>
            </div>
          ))}

          {!dayLocal.length && !dayIcal.length && !formOpen && (
            <div className="empty" style={{ padding: '14px 8px' }}>belum ada agenda — klik <b>+ acara</b> untuk menambah</div>
          )}
        </div>
      </div>

      <div className="cal-foot">
        {connected ? (
          <>
            <span>{cal.error ? T.calOffline(t || '-') : t ? T.calSynced(t) : '…'}</span>
            <button onClick={refresh} disabled={busy}>{busy ? '…' : '↻ refresh'}</button>
          </>
        ) : (
          <>
            <span>kalender lokal aktif</span>
            <button onClick={() => setUi({ panel: 'settings' })}>+ Google Calendar</button>
          </>
        )}
      </div>
    </div>
  );
}
export { HARI_PENDEK };
