import { useMemo } from 'react';
import { useNow } from '../../lib/hooks';
import { useWeather } from './weather';
import { useData } from '../../store/store';
import { sfx } from '../../audio/engine';

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// [jam, atas, bawah]
const STOPS: [number, string, string][] = [
  [0, '#0b1230', '#1c2b5e'], [4.8, '#1d2a5c', '#6a5a9a'], [6, '#5b6fb5', '#f2a56b'], [7.5, '#6cb4ee', '#ffe0b0'],
  [11, '#4aa3e8', '#bfe6ff'], [15.5, '#5aa6e0', '#ffe3b8'], [17.3, '#f5964f', '#ffd27a'], [18.6, '#3e3170', '#e8695d'], [20, '#121838', '#2c3472'], [24, '#0b1230', '#1c2b5e'],
];
function sky(h: number): { top: string; bot: string } {
  let i = 0; while (i < STOPS.length - 2 && h >= STOPS[i + 1][0]) i++;
  const [h0, t0, b0] = STOPS[i], [h1, t1, b1] = STOPS[i + 1];
  const k = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  const mix = (a: string, b: string) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, j) => Math.round(v + (y[j] - v) * k)).join(',')})`; };
  return { top: mix(t0, t1), bot: mix(b0, b1) };
}

export function WindowRoom() {
  const now = useNow(60_000);
  const w = useWeather();
  const loc = useData((d) => d.settings.location);
  const h = now.getHours() + now.getMinutes() / 60;
  const { top, bot } = useMemo(() => sky(h), [Math.round(h * 4)]); // eslint-disable-line
  const night = h < 5.5 || h > 19.2;
  const overcast = w?.sky === 'rain' || w?.sky === 'storm' || w?.sky === 'fog';
  const clouds = w && (w.sky === 'cloudy' || overcast) ? 5 : 2;
  // posisi matahari/bulan sepanjang busur
  const dayFrac = (h - 6) / 12; const nightFrac = ((h + 6) % 24) / 12 - 0.0;
  const sunX = 25 + Math.min(1, Math.max(0, dayFrac)) * 120, sunY = 160 - Math.sin(Math.min(1, Math.max(0, dayFrac)) * Math.PI) * 100;
  const nf = h >= 18 ? (h - 18) / 12 : (h + 6) / 12;
  const moonX = 25 + Math.min(1, Math.max(0, nf)) * 120, moonY = 150 - Math.sin(Math.min(1, Math.max(0, nf)) * Math.PI) * 90;
  void nightFrac;
  const stars = useMemo(() => Array.from({ length: 22 }, (_, i) => ({ x: (i * 53) % 150 + 10, y: (i * 37) % 120 + 20, d: (i % 7) * 0.5 })), []);
  const drops = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ x: (i * 41) % 150 + 10, d: (i % 9) * 0.13, s: 0.55 + (i % 5) * 0.08 })), []);
  const id = 'wr';
  return (
    <div className="winroom" onClick={() => sfx('pop', { rate: .9 })} title={loc ? `${loc.name}${w?.temp != null ? ` • ${w.temp}°` : ''}` : 'atur lokasi di pengaturan'}>
      <svg viewBox="0 0 170 290">
        <defs>
          <clipPath id={`${id}-c`}><path d="M18 276V86C18 40 48 12 85 12s67 28 67 74v190z" /></clipPath>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bot} /></linearGradient>
        </defs>
        <path d="M10 284V86C10 34 44 4 85 4s75 30 75 82v198z" fill="var(--paper)" stroke="var(--line)" strokeWidth="3.500" />
        <g clipPath={`url(#${id}-c)`}>
          <rect x="0" y="0" width="170" height="290" fill={`url(#${id}-g)`} />
          {night && stars.map((s, i) => <circle key={i} className="star" cx={s.x} cy={s.y} r={i % 4 === 0 ? 1.8 : 1.1} fill="#fff" style={{ animationDelay: `${s.d}s` }} />)}
          {!night && !overcast && <g transform={`translate(${sunX} ${sunY})`}><circle r="22" fill="#fff6b0" opacity=".35" /><circle r="14" fill="#ffd54a" stroke="var(--line)" strokeWidth="2.500" /></g>}
          {night && <g transform={`translate(${moonX} ${moonY})`}><circle r="13" fill="#fff2c4" stroke="var(--line)" strokeWidth="2.500" /><circle cx="-4" cy="-3" r="2.500" fill="#e8d9a0" /><circle cx="4" cy="4" r="3.500" fill="#e8d9a0" /></g>}
          {Array.from({ length: clouds }, (_, i) => (
            <g key={i} className="cloud" style={{ animationDuration: `${46 + i * 13}s`, animationDelay: `${-i * 11}s` }} transform={`translate(0 ${34 + i * 22})`}>
              <g opacity={overcast ? 0.95 : 0.9}>
                <ellipse cx="40" cy="14" rx="22" ry="9" fill={overcast ? '#9aa4b5' : night ? '#4b5688' : '#fff'} />
                <ellipse cx="28" cy="18" rx="15" ry="8" fill={overcast ? '#8a94a6' : night ? '#424d7e' : '#f5f9ff'} />
                <ellipse cx="52" cy="18" rx="16" ry="8" fill={overcast ? '#8a94a6' : night ? '#424d7e' : '#f5f9ff'} />
              </g>
            </g>
          ))}
          <path d="M0 200C30 176 60 176 90 192S140 196 170 176V290H0z" fill={night ? '#1c3a3a' : '#4e8a55'} />
          <path d="M0 226C40 204 80 214 110 222S150 214 170 208V290H0z" fill={night ? '#16302f' : '#3d7348'} />
          <g fill={night ? '#f9d57a' : '#2b2118'} opacity={night ? 1 : .55}>
            <rect x="34" y="196" width="14" height="30" /><rect x="52" y="188" width="11" height="38" /><rect x="118" y="194" width="16" height="32" />
          </g>
          {(w?.sky === 'rain' || w?.sky === 'storm') && drops.map((d, i) => <line key={i} className="raindrop" x1={d.x} y1="0" x2={d.x - 3} y2="12" stroke="#cfe6ff" strokeWidth="1.600" strokeLinecap="round" style={{ animationDuration: `${d.s}s`, animationDelay: `${d.d}s` }} />)}
          {w?.sky === 'fog' && <rect x="0" y="120" width="170" height="120" fill="#fff" opacity=".3" />}
        </g>
        <path d="M18 276V86C18 40 48 12 85 12s67 28 67 74v190z" fill="none" stroke="var(--line)" strokeWidth="3.500" />
        <path d="M85 12v264M18 150h134" stroke="var(--line)" strokeWidth="3" opacity=".9" />
        <rect x="2" y="272" width="166" height="16" rx="3" fill="var(--shelf)" stroke="var(--line)" strokeWidth="3" />
        <g className="leaf" style={{ transformOrigin: '135px 272px' }}><path d="M135 272c-8-14-6-26 0-36 6 10 8 22 0 36z" fill="#5fb066" stroke="var(--line)" strokeWidth="2.200" /><path d="M135 272c-16-4-22-14-22-24 12 2 20 10 22 24z" fill="#4f9a55" stroke="var(--line)" strokeWidth="2.200" /></g>
      </svg>
    </div>
  );
}
