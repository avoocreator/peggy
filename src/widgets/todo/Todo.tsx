import { useRef, useState, KeyboardEvent } from 'react';
import { useData } from '../../store/store';
import { dateKey } from '../../lib/date';
import { addTodo, toggleTodo, editTodo, deleteTodo, cyclePriority, reorderTodo } from '../../store/actions';
import { T } from '../../lib/strings';
import { stageScale } from '../../lib/hooks';
import { sfx } from '../../audio/engine';
import { Icon } from '../common';
import type { Todo as TodoT } from '../../store/schema';

const EMPTY: TodoT[] = [];

function Row({ t, day, onGrip, editing, setEditing }: { t: TodoT; day: string; onGrip: (e: React.PointerEvent, id: string) => void; editing: boolean; setEditing: (id: string | null) => void }) {
  const [val, setVal] = useState(t.text);
  const commit = () => { setEditing(null); if (val.trim() !== t.text) editTodo(t.id, val, day); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setVal(t.text); setEditing(null); } };
  return (
    <div className={`todo ${t.done ? 'done' : ''}`} data-id={t.id}>
      <span className="grip" onPointerDown={(e) => onGrip(e, t.id)} aria-hidden />
      <button className="cb" role="checkbox" aria-checked={t.done} aria-label={t.text} onClick={() => toggleTodo(t.id, day)}>{Icon.check}</button>
      <div style={{ flex: 1, minWidth: 0 }}>
        {editing
          ? <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} onBlur={commit} onKeyDown={onKey} style={{ width: '100%', border: 0, borderBottom: '2px solid var(--accent)', background: 'transparent', outline: 'none', font: 'inherit', fontSize: 15, userSelect: 'text', color: 'var(--text)' }} />
          : <span className="txt" onDoubleClick={() => { setVal(t.text); setEditing(t.id); }}>{t.text}</span>}
        {t.carriedFrom && !t.done && <span className="carried">↻ {T.carried}</span>}
      </div>
      <button className="pri" data-p={t.priority} aria-label="prioritas" title="prioritas: biasa / penting / urgent" onClick={() => cyclePriority(t.id, day)} />
      <button className="x del" aria-label="hapus" onClick={() => deleteTodo(t.id, day)}>✕</button>
    </div>
  );
}

export function Todo() {
  const day = dateKey();
  const list = useData((d) => d.todos.byDate[day] ?? EMPTY);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const done = list.filter((t) => t.done).length;

  const submit = () => { if (text.trim()) { addTodo(text, day); setText(''); requestAnimationFrame(() => listRef.current?.scrollTo({ top: 1e5, behavior: 'smooth' })); } };

  // drag urut dengan pegangan; baris lain bergeser saat melewati tengah
  const onGrip = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    const root = listRef.current!;
    const el = () => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
    const start = { y: e.clientY, top: el().offsetTop };
    el().classList.add('dragging'); sfx('lift');
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const row = el(); if (!row) return;
      const ty = (ev.clientY - start.y) / stageScale - (row.offsetTop - start.top);
      row.style.transform = `translateY(${ty}px) scale(1.03) rotate(-.8deg)`;
      const center = row.offsetTop + ty + row.offsetHeight / 2;
      const rows = Array.from(root.querySelectorAll<HTMLElement>('.todo'));
      const cur = rows.indexOf(row);
      for (let i = 0; i < rows.length; i++) {
        if (i === cur) continue;
        const r = rows[i];
        const mid = r.offsetTop + r.offsetHeight / 2;
        if ((i < cur && center < mid) || (i > cur && center > mid)) { reorderTodo(cur, i, day); sfx('tick'); break; }
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const row = el(); if (row) { row.classList.remove('dragging'); row.style.transform = ''; }
      sfx('drop', { gain: .6 });
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  return (
    <div className="clipboard">
      <div className="clip-paper">
        <h2 className="todo-title display">{T.todoTitle}</h2>
        <div className="todo-count">{list.length ? T.todoCount(done, list.length) : ' '}</div>
        <div className="todo-list" ref={listRef}>
          {list.length === 0 && <div className="empty"><b>✎</b>{T.todoEmpty}</div>}
          {list.map((t) => <Row key={t.id} t={t} day={day} onGrip={onGrip} editing={editing === t.id} setEditing={setEditing} />)}
        </div>
        <div className="todo-input">
          <input value={text} placeholder={T.todoPlaceholder} aria-label="tugas baru" onChange={(e) => { setText(e.target.value); if (Math.random() < 0.5) sfx('key', { gain: .5 }); }} onKeyDown={(e) => e.key === 'Enter' && submit()} />
          <button className="btn accent sm" onClick={submit} aria-label="tambah">+</button>
        </div>
      </div>
    </div>
  );
}
