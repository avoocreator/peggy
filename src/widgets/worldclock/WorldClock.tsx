import { useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { useNow } from '../../lib/hooks';
import { sfx } from '../../audio/engine';

interface Data { zones: string[] }
const DEFAULT = ['Asia/Jakarta', 'Europe/London', 'Asia/Tokyo', 'America/New_York'];
const EMPTY: Data = { zones: DEFAULT };
const SAMPLE: Data = { zones: DEFAULT };
const CITIES: Record<string, string> = { 'Asia/Jakarta': 'Jakarta', 'Asia/Makassar': 'Makassar', 'Asia/Jayapura': 'Jayapura', 'Asia/Singapore': 'Singapura', 'Asia/Tokyo': 'Tokyo', 'Asia/Seoul': 'Seoul', 'Asia/Dubai': 'Dubai', 'Asia/Kolkata': 'Delhi', 'Europe/London': 'London', 'Europe/Paris': 'Paris', 'Europe/Berlin': 'Berlin', 'Europe/Amsterdam': 'Amsterdam', 'America/New_York': 'New York', 'America/Chicago': 'Chicago', 'America/Los_Angeles': 'Los Angeles', 'Australia/Sydney': 'Sydney', 'Pacific/Auckland': 'Auckland' };

export function WorldClock({ inst }: { inst: WidgetInst }) {
  const [d, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const now = useNow(15_000);
  const [pick, setPick] = useState('');
  const parts = (tz: string) => {
    const f = new Intl.DateTimeFormat('id-ID', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(now);
    const g = (t: string) => f.find((p) => p.type === t)?.value ?? '';
    return { time: `${g('hour')}:${g('minute')}`, day: g('weekday'), hour: parseInt(g('hour'), 10) };
  };
  const free = Object.keys(CITIES).filter((z) => !d.zones.includes(z));
  return (
    <div className="wcard worldclock">
      <h3 className="wtitle">{inst.title || 'jam dunia'}</h3>
      <div className="wc-list">
        {d.zones.map((z) => { const p = parts(z); const night = p.hour < 6 || p.hour >= 18; return (
          <div className="wc-row" key={z}>
            <span className={`wc-ico ${night ? 'night' : 'day'}`} aria-hidden="true">{night ? '☾' : '☀'}</span>
            <span className="wc-city">{CITIES[z] ?? z.split('/').pop()}</span>
            <span className="wc-day">{p.day}</span>
            <b className="wc-time">{p.time}</b>
            <button className="hb-del" aria-label={`hapus ${CITIES[z]}`} onClick={() => { set({ zones: d.zones.filter((x) => x !== z) }); sfx('paper-peel'); }}>✕</button>
          </div>
        ); })}
      </div>
      {free.length > 0 && d.zones.length < 6 && (
        <select className="wc-add" value={pick} aria-label="tambah kota" onChange={(e) => { if (e.target.value) { set({ zones: [...d.zones, e.target.value] }); setPick(''); sfx('paper-stick'); } }}>
          <option value="">+ tambah kota…</option>{free.map((z) => <option key={z} value={z}>{CITIES[z]}</option>)}
        </select>
      )}
    </div>
  );
}
