import { useEffect, useRef, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { sfx } from '../../audio/engine';

interface Stroke { c: string; w: number; p: number[] }
interface Data { strokes: Stroke[] }
const EMPTY: Data = { strokes: [] };
const wave = (): number[] => { const p: number[] = []; for (let i = 0; i <= 24; i++) p.push(20 + i * 11, 120 + Math.round(Math.sin(i / 2.2) * 36)); return p; };
const SAMPLE: Data = { strokes: [{ c: '#d9534f', w: 4, p: wave() }, { c: '#3b7dd8', w: 4, p: wave().map((v, i) => (i % 2 ? v + 30 : v)) }] };
const W = 300, H = 190;
const COLORS = ['#2b2118', '#d9534f', '#3b7dd8', '#3f9b55'];

function paint(ctx: CanvasRenderingContext2D, s: Stroke) {
  ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = s.c === 'erase' ? 'destination-out' : 'source-over';
  ctx.beginPath();
  const p = s.p;
  if (p.length === 2) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + .01, p[1]); }
  else {
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    ctx.lineTo(p[p.length - 2], p[p.length - 1]);
  }
  ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
}

export function Doodle({ inst }: { inst: WidgetInst }) {
  const [data, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const cv = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(3);
  const live = useRef<Stroke | null>(null);

  useEffect(() => {
    const c = cv.current!; const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    data.strokes.forEach((s) => paint(ctx, s));
  }, [data]);

  const pos = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  };
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    live.current = { c: color, w: color === 'erase' ? size * 4 : size, p: pos(e) };
    const ctx = cv.current!.getContext('2d')!; paint(ctx, live.current); sfx('pencil', { gain: .5 });
  };
  const move = (e: React.PointerEvent) => {
    const s = live.current; if (!s) return;
    const [x, y] = pos(e); const n = s.p.length;
    if (Math.abs(x - s.p[n - 2]) + Math.abs(y - s.p[n - 1]) < 2) return;
    s.p.push(x, y);
    // gambar hanya segmen terakhir agar ringan
    const ctx = cv.current!.getContext('2d')!;
    ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = s.c === 'erase' ? 'destination-out' : 'source-over';
    ctx.beginPath(); ctx.moveTo(s.p[n - 2], s.p[n - 1]); ctx.lineTo(x, y); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
  };
  const up = () => { const s = live.current; live.current = null; if (s) set((d) => ({ strokes: [...d.strokes, s].slice(-300) })); };

  return (
    <div className="wcard doodle">
      <div className="dd-tools">
        <h3 className="wtitle">{inst.title || 'papan coret'}</h3>
        <span className="dd-sp" />
        {COLORS.map((c) => <button key={c} className={`dd-c ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => { setColor(c); sfx('tick'); }} aria-label={`warna ${c}`} />)}
        <button className={`dd-c erase ${color === 'erase' ? 'on' : ''}`} onClick={() => { setColor('erase'); sfx('tick'); }} aria-label="penghapus" title="penghapus">⌫</button>
        <button className="dd-c size" onClick={() => { setSize((s) => (s >= 7 ? 2 : s + 2)); sfx('tick'); }} aria-label="ukuran pena" title="ukuran pena"><i style={{ width: size + 2, height: size + 2 }} /></button>
        <button className="dd-c" onClick={() => { set((d) => ({ strokes: d.strokes.slice(0, -1) })); sfx('paper-peel', { gain: .6 }); }} aria-label="urungkan coretan" title="urungkan">↶</button>
        <button className="dd-c" onClick={() => { set(EMPTY); sfx('paper-crumple'); }} aria-label="bersihkan" title="bersihkan">✕</button>
      </div>
      <canvas ref={cv} width={W} height={H} className="dd-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
    </div>
  );
}
