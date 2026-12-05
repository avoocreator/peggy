import { useData } from '../../store/store';
import { dateKey } from '../../lib/date';
import { T } from '../../lib/strings';
import { Icon } from '../common';

export function todayStats(d: { focus: { sessions: { startedAt: number; minutes: number; completed: boolean }[] }; todos: { byDate: Record<string, { done: boolean }[]> } }, day = dateKey()) {
  const sessions = d.focus.sessions.filter((s) => s.completed && dateKey(new Date(s.startedAt)) === day);
  return { sessions: sessions.length, minutes: sessions.reduce((a, s) => a + s.minutes, 0), tasks: (d.todos.byDate[day] ?? []).filter((t) => t.done).length };
}

export function Progress() {
  const sessions = useData((d) => todayStats(d).sessions);
  const minutes = useData((d) => todayStats(d).minutes);
  const tasks = useData((d) => todayStats(d).tasks);
  return (
    <div className="card prog">
      <div className="display">{T.progress}</div>
      <div className="prow"><span style={{ color: '#d2452b' }}>{Icon.fire}</span><b key={sessions}>{sessions}</b> sesi fokus</div>
      <div className="prow">{Icon.clock}<b key={minutes}>{minutes}</b> menit</div>
      <div className="prow">{Icon.check}<b key={tasks}>{tasks}</b> tugas beres</div>
    </div>
  );
}
