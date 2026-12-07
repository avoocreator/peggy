import { useMemo, useState } from 'react';
import { useData, setUi, getState } from '../../store/store';
import { saveJournal, finishJournal, emptyEntry, toast } from '../../store/actions';
import { dateKey, parseKey, fmtLong, BULAN, addDays } from '../../lib/date';
import { T } from '../../lib/strings';
import { sfx } from '../../audio/engine';
import { invoke, isTauri } from '../../lib/tauri';

const FACE = (m: number) => {
  const mouth = ['M10 24q7-5 14 0', 'M10 23h14', 'M10 22q7 4 14 0', 'M9 21q8 8 16 0', 'M9 20q8 11 16 0z'][m];
  const eyes = m === 4 ? <><path d="M10 14q2-3 4 0M20 14q2-3 4 0" stroke="var(--line)" strokeWidth="2" fill="none" strokeLinecap="round" /></> : m === 0 ? <><path d="M10 15h4M20 15h4" stroke="var(--line)" strokeWidth="2" strokeLinecap="round" /></> : <><circle cx="12" cy="14" r="1.700" fill="var(--line)" /><circle cx="22" cy="14" r="1.700" fill="var(--line)" /></>;
  return <svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill={['#c8d6ea', '#e8dcc0', '#f9e48a', '#f9c76a', '#f59aa8'][m]} stroke="var(--line)" strokeWidth="2.200" /><g transform="translate(0 2)">{eyes}<path d={mouth} stroke="var(--line)" strokeWidth="2" fill={m === 4 ? '#7a2e3a' : 'none'} strokeLinecap="round" transform="translate(0 2)" /></g></svg>;
};

export function JournalBook() {
  return (
    <div className="book-closed" role="button" aria-label="buka jurnal" onClick={() => { sfx('book-open', { gain: .9 }); setUi({ panel: 'journal' }); }}>
      <svg viewBox="0 0 84 104"><rect x="6" y="6" width="68" height="92" rx="6" fill="var(--accent)" stroke="var(--line)" strokeWidth="3" /><rect x="6" y="6" width="12" height="92" rx="4" fill="var(--accent-dark)" stroke="var(--line)" strokeWidth="3" /><rect x="28" y="22" width="36" height="26" rx="3" fill="var(--paper)" stroke="var(--line)" strokeWidth="2.500" /><path d="M33 31h26M33 38h18" stroke="var(--line)" strokeWidth="2.500" strokeLinecap="round" /><path d="M54 98v-14l6 5 6-5v14" fill="var(--sticky-yellow)" stroke="var(--line)" strokeWidth="2.500" /></svg>
      <span className="display" style={{ position: 'absolute', left: 0, right: 0, bottom: -22, textAlign: 'center', fontSize: 15, color: 'var(--on-board)' }}>{T.journal}</span>
    </div>
  );
}

export function exportMarkdown(): string {
  const by = getState().data.journal.byDate;
  return Object.keys(by).sort().reverse().map((k) => {
    const e = by[k]; const g = e.gratitude.filter(Boolean).map((x) => `- ${x}`).join('\n');
    return `## ${fmtLong(parseKey(k))} ${k.slice(0, 4)}\n\nMood: ${e.mood ? T.moods[e.mood - 1] : '-'}\n\n${g ? `Rasa syukur:\n${g}\n\n` : ''}${e.text}\n`;
  }).join('\n---\n\n');
}

export function JournalModal() {
  const today = dateKey();
  const [day, setDay] = useState(today);
  const [flip, setFlip] = useState<null | 'f' | 'b'>(null);
  const [month, setMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [q, setQ] = useState('');
  const by = useData((d) => d.journal.byDate);
  const e = by[day] ?? emptyEntry();

  const close = () => { finishJournal(day); sfx('whoosh-close', { gain: .7 }); setUi({ panel: null }); };

  const go = (k: string) => {
    if (k === day || flip) return;
    const dir = k > day ? 'f' : 'b';
    setFlip(dir);
    sfx('page-flip', { gain: .95, rate: dir === 'f' ? 1.02 : 0.92 });
    const parsed = parseKey(k);
    setMonth({ y: parsed.getFullYear(), m: parsed.getMonth() });
    window.setTimeout(() => setDay(k), 230);
    window.setTimeout(() => { setFlip(null); sfx('paper-stick', { gain: .25, rate: 1.25 }); }, 560);
    finishJournal(day);
  };

  const stepDay = (delta: number) => go(dateKey(addDays(parseKey(day), delta)));

  const first = new Date(month.y, month.m, 1);
  const start = addDays(first, -((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase(); if (s.length < 2) return [];
    return Object.entries(by).filter(([, v]) => (v.text + v.gratitude.join(' ')).toLowerCase().includes(s)).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 6);
  }, [q, by]);

  const doExport = async () => {
    const md = exportMarkdown();
    if (isTauri) { try { const p = await invoke<string>('export_text', { name: 'jurnal-peg-dock.md', content: md }); toast(`Diekspor ke ${p}`); } catch { toast('Gagal mengekspor.'); } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = 'jurnal-peg-dock.md'; a.click(); }
    sfx('paper-stick');
  };

  return (
    <div className="scrim" onPointerDown={(ev) => { if (ev.target === ev.currentTarget) close(); }}>
      <div className={`open-book jrn-v2 ${flip ? `turning-${flip}` : ''}`} role="dialog" aria-label="jurnal harian">
        <button className="iconbtn xclose" onClick={close} aria-label="tutup jurnal"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>

        {/* HALAMAN KIRI: Tanggal + Kalender Arsip + Mood + Ekspor */}
        <section className="page l jrn-left">
          <div className="jrn-top">
            <div>
              <h2 className="display">{day === today ? 'hari ini' : fmtLong(parseKey(day))}</h2>
              <div className="mono jrn-sub">{fmtLong(parseKey(day))} {day.slice(0, 4)}</div>
            </div>
            <div className="jrn-daynav">
              <button className="btn sm" onClick={() => stepDay(-1)} aria-label="hari sebelumnya" title="Kemarin">‹</button>
              {day !== today && <button className="btn sm" onClick={() => go(today)}>kini</button>}
              <button className="btn sm" onClick={() => stepDay(1)} aria-label="hari berikutnya" title="Besok">›</button>
            </div>
          </div>

          <div className="jrn-calbox">
            <div className="jrn-calhead">
              <button className="btn sm" onClick={() => { setMonth((m) => { const d = new Date(m.y, m.m - 1, 1); return { y: d.getFullYear(), m: d.getMonth() }; }); sfx('tick'); }} aria-label="bulan lalu">‹</button>
              <b className="mono">{BULAN[month.m]} {month.y}</b>
              <button className="btn sm" onClick={() => { setMonth((m) => { const d = new Date(m.y, m.m + 1, 1); return { y: d.getFullYear(), m: d.getMonth() }; }); sfx('tick'); }} aria-label="bulan depan">›</button>
            </div>
            <div className="minical">
              {['S', 'S', 'R', 'K', 'J', 'S', 'M'].map((d, i) => <span key={i} className="mc-dow">{d}</span>)}
              {cells.map((c) => {
                const k = dateKey(c);
                return (
                  <button
                    key={k}
                    className={`${by[k] && (by[k].text || by[k].mood) ? 'has' : ''} ${k === day ? 'sel' : ''} ${k === today ? 'tdy' : ''}`}
                    style={{ opacity: c.getMonth() === month.m ? 1 : .3 }}
                    onClick={() => go(k)}
                  >
                    {c.getDate()}
                  </button>
                );
              })}
            </div>
          </div>

          <h3>mood hari ini</h3>
          <div className="moods">
            {[1, 2, 3, 4, 5].map((m) => (
              <button key={m} className={`mood ${e.mood === m ? 'on' : ''}`} aria-label={T.moods[m - 1]} onClick={() => { saveJournal(day, { mood: m }); sfx('pop', { rate: .85 + m * .09 }); }}>
                {FACE(m - 1)}<span>{T.moods[m - 1]}</span>
              </button>
            ))}
          </div>

          <div className="jrn-foot">
            <input className="search" placeholder="cari di arsip…" value={q} onChange={(ev) => setQ(ev.target.value)} aria-label="cari jurnal" />
            <button className="btn sm" onClick={doExport} title="Ekspor seluruh jurnal ke Markdown">ekspor .md</button>
          </div>
          {hits.length > 0 && (
            <div className="jrn-hits">
              {hits.map(([k, v]) => (
                <div key={k} className="hit" onClick={() => { go(k); setQ(''); }}>
                  <b>{fmtLong(parseKey(k))}</b>
                  <small>{(v.text || v.gratitude.join(', ')).slice(0, 64)}</small>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* HALAMAN KANAN: Tiga Rasa Syukur + Catatan Bebas luas dengan custom scrollbar */}
        <section className="page r jrn-right">
          <h3 style={{ marginTop: 0 }}>tiga rasa syukur</h3>
          <div className="jrn-grat">
            {[0, 1, 2].map((i) => (
              <input
                key={day + i}
                className="line-in"
                defaultValue={e.gratitude[i]}
                placeholder={`${i + 1}. hal kecil yang disyukuri…`}
                maxLength={80}
                onChange={(ev) => {
                  const g = [...e.gratitude] as [string, string, string];
                  g[i] = ev.target.value;
                  saveJournal(day, { gratitude: g });
                  if (Math.random() < .45) sfx('key', { gain: .35 });
                }}
              />
            ))}
          </div>

          <h3>catatan bebas</h3>
          <textarea
            key={day}
            className="diary jrn-diary"
            defaultValue={e.text}
            placeholder="ceritakan hari ini dengan santai…"
            onChange={(ev) => {
              saveJournal(day, { text: ev.target.value });
              if (Math.random() < .35) sfx('key', { gain: .35 });
            }}
          />
        </section>

        {/* Lembar balik halaman 3D nyata */}
        {flip && <div className={`book-leaf ${flip === 'f' ? 'leaf-fwd' : 'leaf-back'}`} aria-hidden="true" />}
      </div>
    </div>
  );
}
