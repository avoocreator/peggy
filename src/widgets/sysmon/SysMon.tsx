import { useEffect, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { getSysmon, SysMon as SM } from '../../lib/system';
import { isPreview } from '../../store/wdata';

function Gauge({ label, v, warn }: { label: string; v: number; warn: number }) {
  const a = -80 + (Math.min(100, Math.max(0, v)) / 100) * 160;
  return (
    <div className={`sm-g ${v >= warn ? 'hot' : ''}`}>
      <svg viewBox="0 0 120 78" aria-hidden="true">
        <path d="M14 66 A46 46 0 0 1 106 66" className="sm-arc" />
        <path d="M14 66 A46 46 0 0 1 106 66" className="sm-red" pathLength="100" strokeDasharray={`${100 - warn} 200`} strokeDashoffset={-warn} />
        {Array.from({ length: 9 }, (_, i) => { const t = (-80 + i * 20) * Math.PI / 180; return <line key={i} x1={60 + Math.sin(t) * 40} y1={66 - Math.cos(t) * 40} x2={60 + Math.sin(t) * 46} y2={66 - Math.cos(t) * 46} className="sm-tick" />; })}
        <g className="sm-needle" style={{ rotate: `${a}deg`, transformOrigin: '60px 66px' }}><line x1="60" y1="66" x2="60" y2="28" /></g>
        <circle cx="60" cy="66" r="5" className="sm-hub" />
      </svg>
      <b>{Math.round(v)}%</b><small>{label}</small>
    </div>
  );
}

export function SysMon({ inst }: { inst: WidgetInst }) {
  const [s, setS] = useState<SM | null>(isPreview(inst) ? { cpu: 34, ram: 61 } : null);
  useEffect(() => {
    if (isPreview(inst)) return;
    let dead = false; const tick = () => getSysmon().then((x) => { if (!dead) setS(x); });
    tick(); const t = window.setInterval(tick, 2000); return () => { dead = true; window.clearInterval(t); };
  }, [inst]);
  return (
    <div className="wcard sysmon">
      {s ? <><Gauge label="CPU" v={s.cpu} warn={85} /><Gauge label="RAM" v={s.ram} warn={90} /></> : <p className="wempty">data sistem tidak tersedia</p>}
    </div>
  );
}
