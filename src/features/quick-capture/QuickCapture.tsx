import { useEffect, useRef, useState } from 'react';
import { emit, invoke, isTauri } from '../../lib/tauri';
import { sfx } from '../../audio/engine';

type Dest = 'sticky' | 'todo' | 'journal';
const DESTS: { id: Dest; label: string }[] = [{ id: 'sticky', label: 'Sticky' }, { id: 'todo', label: 'To-Do' }, { id: 'journal', label: 'Jurnal' }];
const LS = 'pp-capture-dest';

export function QuickCapture({ onDone }: { onDone?: () => void }) {
  const [text, setText] = useState('');
  const [dest, setDest] = useState<Dest>(() => (localStorage.getItem(LS) as Dest) || 'sticky');
  const ta = useRef<HTMLTextAreaElement>(null);
  const hide = async () => { if (isTauri) await invoke('hide_capture'); onDone?.(); };
  useEffect(() => {
    ta.current?.focus();
    const reset = () => { setText(''); setDest((localStorage.getItem(LS) as Dest) || 'sticky'); setTimeout(() => ta.current?.focus(), 30); sfx('capture-open'); };
    let un: (() => void) | undefined;
    if (isTauri) import('@tauri-apps/api/event').then((m) => m.listen('capture:open', reset)).then((u) => { un = u; });
    sfx('capture-open');
    return () => un?.();
  }, []);
  const send = async () => {
    const t = text.trim();
    if (t) { localStorage.setItem(LS, dest); await emit('capture:submit', { text: t, dest }); sfx('capture-send'); }
    setText(''); await hide();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
    else if (e.key === 'Escape') { e.preventDefault(); setText(''); hide(); }
    else if (e.key === 'Tab') { e.preventDefault(); const i = DESTS.findIndex((d) => d.id === dest); setDest(DESTS[(i + (e.shiftKey ? 2 : 1)) % 3].id); sfx('tick'); }
  };
  return (
    <div className="card qc" role="dialog" aria-label="quick capture">
      <textarea ref={ta} value={text} onChange={(e) => { setText(e.target.value); if (Math.random() < .6) sfx('key', { gain: .5 }); }} onKeyDown={onKey} placeholder="tangkap ide mendadak…" aria-label="ide" />
      <div className="dests">
        {DESTS.map((d) => <button key={d.id} className={`chip ${dest === d.id ? 'on' : ''}`} onClick={() => { setDest(d.id); sfx('tick'); ta.current?.focus(); }}>{d.label}</button>)}
        <span className="hint">Enter kirim · Shift+Enter baris baru · Tab ganti tujuan · Esc batal</span>
      </div>
    </div>
  );
}
