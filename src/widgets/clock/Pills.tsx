import { useNow } from '../../lib/hooks';
import { fmtLong } from '../../lib/date';

export function DatePill() {
  const now = useNow(30_000);
  return <div className="pill-date display" style={{ width: '100%' }}>{fmtLong(now)}</div>;
}
export function ClockPill() {
  const now = useNow(1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return <div className="pill-clock" style={{ width: '100%' }} aria-label="jam">{p(now.getHours())}<span className="colon">:</span>{p(now.getMinutes())}</div>;
}
