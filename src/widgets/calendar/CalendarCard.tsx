import { useMemo, useState } from 'react';
import { useCalendarEvents, syncCalendar } from './calendar';
import { expand, onDay, Instance } from './ics';
import { useData, setUi } from '../../store/store';
import { BULAN, HARI_PENDEK, addDays, fmtAgenda, fmtTime, sameDay, startOfDay } from '../../lib/date';
import { useNow } from '../../lib/hooks';
import { T } from '../../lib/strings';
import { sfx } from '../../audio/engine';

const DOW = ['SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB', 'MIN'];

export function CalendarCard() {
  const now = useNow(60_000);
  const events = useCalendarEvents();
  const cal = useData((d) => d.calendar);
  const [view, setView] = useState(() => ({ y: now.getFullYear(), m: now.getMonth() }));
  const [sel, setSel] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);

  const first = new Date(view.y, view.m, 1);
  const gridStart = addDays(first, -((first.getDay() + 6) % 7));
  const cells = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)), [view.y, view.m]); // eslint-disable-line
  const inst = useMemo(() => expand(events, gridStart, addDays(gridStart, 60)), [events, view.y, view.m]); // eslint-disable-line
  const agendaFrom = sel ?? startOfDay(now);
  const agenda = useMemo(() => {
    const list = expand(events, agendaFrom, addDays(agendaFrom, 21));
    const groups: { day: Date; items: Instance[] }[] = [];
    for (let i = 0; i < 21 && groups.length < 5; i++) {
      const day = addDays(agendaFrom, i);
      const items = onDay(list, day);
      if (items.length) groups.push({ day, items });
    }
    return groups;
  }, [events, agendaFrom.getTime()]); // eslint-disable-line

  const nav = (n: number) => { const d = new Date(view.y, view.m + n, 1); setView({ y: d.getFullYear(), m: d.getMonth() }); sfx('page-flip', { gain: .5, rate: 1.3 }); };
  const refresh = async () => { setBusy(true); await syncCalendar(); setBusy(false); sfx('pop'); };
  const t = cal.lastSyncAt ? fmtTime(new Date(cal.lastSyncAt)) : '';
  const connected = !!cal.icalUrl;

  return (
    <div className="card cal">
      <div className="cal-head">
        <div><div className="m display">{BULAN[view.m]}</div><div className="y mono">{view.y}</div></div>
        <div className="cal-nav"><button aria-label="bulan lalu" onClick={() => nav(-1)}>‹</button><button aria-label="bulan ini" onClick={() => { setView({ y: now.getFullYear(), m: now.getMonth() }); setSel(null); sfx('tick'); }}>•</button><button aria-label="bulan depan" onClick={() => nav(1)}>›</button></div>
      </div>
      <div className="cal-grid" role="grid">
        {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
        {cells.map((c) => {
          const has = onDay(inst, c).length > 0;
          const cls = ['d', c.getMonth() !== view.m && 'out', sameDay(c, now) && 'today', sel && sameDay(c, sel) && 'sel'].filter(Boolean).join(' ');
          return <div key={c.getTime()} className={cls} onClick={() => { setSel(sel && sameDay(sel, c) ? null : c); sfx('tick'); }}>{c.getDate()}{has && <i className="ev" />}</div>;
        })}
      </div>
      <div className="agenda">
        <div className="display" style={{ fontSize: 20, color: 'var(--head)' }}>{T.agenda}</div>
        {!connected && <div className="cal-connect"><p>Lihat jadwal Google Calendar di sini.</p><button className="btn accent" onClick={() => setUi({ panel: 'settings' })}>{T.calConnect}</button></div>}
        {connected && agenda.length === 0 && <div className="empty" style={{ padding: 12 }}>{T.calEmpty}</div>}
        {agenda.map((g) => (
          <div key={g.day.getTime()}>
            <h4>{fmtAgenda(g.day, now)}</h4>
            {g.items.map((e, i) => (
              <div className="ev" key={e.uid + i}><span className="tag">{e.allDay ? T.allDay : fmtTime(new Date(e.start))}</span><span className="t" title={e.title}>{e.title}</span></div>
            ))}
          </div>
        ))}
      </div>
      {connected && (
        <div className="cal-foot">
          <span>{cal.error ? T.calOffline(t || '-') : t ? T.calSynced(t) : '…'}</span>
          <button onClick={refresh} disabled={busy}>{busy ? '…' : '↻ refresh'}</button>
        </div>
      )}
    </div>
  );
}
export { HARI_PENDEK };
