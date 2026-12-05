import { useEffect, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { sfx } from '../../audio/engine';

interface Data { running: boolean; startAt: number; base: number; laps: number[] }
const EMPTY: Data = { running: false, startAt: 0, base: 0, laps: [] };
const SAMPLE: Data = { running: false, startAt: 0, base: 754_320, laps: [210_000, 480_500] };
const fmt = (ms: number) => { const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100; return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`; };

export function Stopwatch({ inst }: { inst: WidgetInst }) {
  const [d, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const [, tick] = useState(0);
  useEffect(() => {
    if (!d.running) return;
    let raf = 0; const loop = () => { tick((n) => n + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [d.running]);
  const ms = d.base + (d.running ? Date.now() - d.startAt : 0);
  return (
    <div className="wcard stopwatch">
      <h3 className="wtitle">{inst.title || 'stopwatch'}</h3>
      <div className={`sw-lcd ${d.running ? 'run' : ''}`}>{fmt(ms)}</div>
      <div className="sw-btns">
        <button className="btn accent sm" onClick={() => { sfx(d.running ? 'click' : 'radio-start', { gain: .8 }); set(d.running ? { ...d, running: false, base: ms } : { ...d, running: true, startAt: Date.now() }); }}>{d.running ? 'jeda' : ms > 0 ? 'lanjut' : 'mulai'}</button>
        <button className="btn sm" disabled={!d.running && ms === 0} onClick={() => { if (d.running) { set({ ...d, laps: [...d.laps, ms].slice(-20) }); sfx('tick'); } else { set(EMPTY); sfx('paper-crumple', { gain: .6 }); } }}>{d.running ? 'putaran' : 'reset'}</button>
      </div>
      <ol className="sw-laps">{[...d.laps].reverse().slice(0, 2).map((l, i) => <li key={d.laps.length - i}><span>#{d.laps.length - i}</span>{fmt(l)}</li>)}</ol>
    </div>
  );
}
