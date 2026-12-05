import { ReactNode, useEffect, useRef, useState } from 'react';
import { getStatus, setVolume, SysStatus } from '../../lib/system';
import { WidgetInst } from '../../store/schema';
import { clamp } from '../../lib/ids';
import { sfx } from '../../audio/engine';

function Tag({ children, label, onClick, className = '' }: { children: ReactNode; label: string; onClick?: () => void; className?: string }) {
  const [swing, setSwing] = useState(0);
  return (
    <div className={`st-item ${className}`} onPointerEnter={() => setSwing((n) => n + 1)}>
      <i className="dk-peg" /><i className="dk-string" />
      <div className="dk-swing" key={swing}>
        <button className="st-tag" onClick={onClick} aria-label={label} title={label}>{children}</button>
      </div>
    </div>
  );
}

export function StatusTags({ inst }: { inst?: WidgetInst }) {
  const preview = inst?.id === 'preview';
  const [st, setSt] = useState<SysStatus | null>(null);
  const drag = useRef<{ y: number; v: number } | null>(null);
  useEffect(() => {
    if (preview) { getStatus().then(setSt); return; }
    let dead = false;
    const tick = () => getStatus().then((s) => { if (!dead && !drag.current) setSt(s); });
    tick(); const t = window.setInterval(tick, 4000);
    return () => { dead = true; window.clearInterval(t); };
  }, []);
  if (!st) return <div className="status" />;
  const vol = st.volume;
  const setVol = (level: number, muted: boolean) => { setSt((s) => (s ? { ...s, volume: { level, muted } } : s)); setVolume(level, muted); };
  const knobDown = (e: React.PointerEvent) => {
    if (!vol) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, v: vol.level };
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!drag.current) return;
      const d = (drag.current.y - ev.clientY) / 120;
      if (Math.abs(d) > .02) moved = true;
      if (moved) { const l = clamp(drag.current.v + d, 0, 1); setVol(l, false); }
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const was = moved; drag.current = null;
      if (!was) { setVol(vol.level, !vol.muted); sfx('click'); } else sfx('knob');
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return (
    <div className="status">
      <div className="dk-rail" />
      <div className="st-row">
        {st.battery && (
          <Tag label={`baterai ${st.battery.percent}%`} className="bat">
            <svg viewBox="0 0 40 22" className="st-ico"><rect x="2" y="3" width="31" height="16" rx="3.5" fill="none" strokeWidth="2.4" /><rect x="34.5" y="8" width="3.5" height="6" rx="1.2" /><rect x="5" y="6" width={Math.max(1, st.battery.percent * 0.25)} height="10" rx="1.6" className={`fill ${st.battery.percent < 20 ? 'low' : ''}`} /></svg>
            <b>{st.battery.percent}%</b>{st.battery.charging && <em>⚡</em>}
          </Tag>
        )}
        {vol && (
          <div className="st-item vol"><i className="dk-peg" /><i className="dk-string" />
            <div className="dk-swing">
              <div className="knobtag" onPointerDown={knobDown} role="slider" aria-label="volume" aria-valuenow={Math.round(vol.level * 100)} aria-valuemin={0} aria-valuemax={100} title="geser naik/turun, klik untuk bisu">
                <div className="kn" style={{ rotate: `${-135 + vol.level * 270}deg` }} />
                <b>{vol.muted ? 'mute' : Math.round(vol.level * 100)}</b>
              </div>
            </div>
          </div>
        )}
        {st.wifi && (
          <Tag label={st.wifi.connected ? `wifi ${st.wifi.ssid}` : 'wifi mati'} className="wifi">
            <svg viewBox="0 0 28 22" className="st-ico"><path d="M2 8a17 17 0 0 1 24 0M6 12.500a11 11 0 0 1 16 0M10 17a5 5 0 0 1 8 0" fill="none" strokeWidth="2.400" strokeLinecap="round" opacity={st.wifi.connected ? 1 : .35} /><circle cx="14" cy="20" r="1.700" /></svg>
            <b>{st.wifi.connected ? st.wifi.ssid.slice(0, 9) : 'off'}</b>
          </Tag>
        )}
        {!st.battery && !vol && !st.wifi && <span className="st-empty">status sistem tidak tersedia</span>}
      </div>
    </div>
  );
}
