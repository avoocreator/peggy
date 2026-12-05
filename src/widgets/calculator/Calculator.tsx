import { useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { sfx } from '../../audio/engine';

type Op = '+' | '−' | '×' | '÷';
interface S { disp: string; acc: number | null; op: Op | null; fresh: boolean }
const INIT: S = { disp: '0', acc: null, op: null, fresh: true };
const calc = (a: number, b: number, op: Op) => (op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : b === 0 ? NaN : a / b);
const show = (n: number) => (Number.isFinite(n) ? String(Math.round(n * 1e9) / 1e9) : 'error');
const KEYS = ['C', '±', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '⌫', '='];

export function Calculator({ inst }: { inst: WidgetInst }) {
  const [s, setS] = useState<S>(inst.id === 'preview' ? { disp: '1.250', acc: null, op: null, fresh: true } : INIT);
  const press = (k: string) => {
    sfx('key', { gain: .7 });
    setS((p) => {
      if (p.disp === 'error' && k !== 'C') return p;
      if (/^\d$/.test(k)) return p.fresh ? { ...p, disp: k, fresh: false } : { ...p, disp: p.disp === '0' ? k : (p.disp.length < 12 ? p.disp + k : p.disp) };
      if (k === '.') return p.fresh ? { ...p, disp: '0.', fresh: false } : p.disp.includes('.') ? p : { ...p, disp: p.disp + '.' };
      if (k === 'C') return INIT;
      if (k === '⌫') return p.fresh || p.disp.length <= 1 ? { ...p, disp: '0', fresh: true } : { ...p, disp: p.disp.slice(0, -1) };
      if (k === '±') return { ...p, disp: p.disp.startsWith('-') ? p.disp.slice(1) : p.disp === '0' ? p.disp : '-' + p.disp };
      if (k === '%') return { ...p, disp: show(parseFloat(p.disp) / 100), fresh: true };
      const cur = parseFloat(p.disp);
      if (k === '=') { if (p.op === null || p.acc === null) return p; return { disp: show(calc(p.acc, cur, p.op)), acc: null, op: null, fresh: true }; }
      const acc = p.op !== null && p.acc !== null && !p.fresh ? calc(p.acc, cur, p.op) : cur;
      return { disp: show(acc), acc, op: k as Op, fresh: true };
    });
  };
  return (
    <div className="wcard calc">
      <div className="cl-lcd" aria-live="polite">{s.disp}<small>{s.op ?? ''}</small></div>
      <div className="cl-keys">{KEYS.map((k) => <button key={k} className={`cl-k ${/[÷×−+=]/.test(k) ? 'op' : k === 'C' || k === '±' || k === '%' ? 'fn' : ''} ${s.op === k && s.fresh ? 'armed' : ''} ${k === '0' ? '' : ''}`} onClick={() => press(k)} aria-label={k}>{k}</button>)}</div>
    </div>
  );
}
