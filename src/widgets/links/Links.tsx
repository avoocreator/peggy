import { useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData, useInit } from '../../store/wdata';
import { isTauri } from '../../lib/tauri';
import { nid } from '../../lib/ids';
import { sfx } from '../../audio/engine';
import { toast } from '../../store/actions';

interface Link { id: string; label: string; url: string }
interface Data { links: Link[] }
const EMPTY: Data = { links: [] };
const SAMPLE: Data = { links: [{ id: 'a', label: 'Gmail', url: 'https://mail.google.com' }, { id: 'b', label: 'GitHub', url: 'https://github.com' }, { id: 'c', label: 'Notion', url: 'https://notion.so' }, { id: 'd', label: 'YouTube', url: 'https://youtube.com' }] };
const HUES = [12, 38, 150, 200, 265, 330];
const hue = (s: string) => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
const norm = (u: string) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);

async function open(url: string) {
  if (!isTauri) { window.open(url, '_blank', 'noopener'); return; }
  const { openUrl } = await import('@tauri-apps/plugin-opener');
  await openUrl(url);
}

export function Links({ inst }: { inst: WidgetInst }) {
  const [data, set] = useWData<Data>(inst.id, useInit(inst, EMPTY, SAMPLE));
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState(''); const [url, setUrl] = useState('');
  const [swing, setSwing] = useState<Record<string, number>>({});
  const save = () => {
    if (!url.trim()) return;
    let host = label.trim();
    if (!host) { try { host = new URL(norm(url.trim())).hostname.replace(/^www\./, '').split('.')[0]; } catch { host = 'link'; } }
    set((d) => ({ links: [...d.links, { id: nid('l'), label: host.slice(0, 12), url: norm(url.trim()) }].slice(0, 14) }));
    setLabel(''); setUrl(''); setAdding(false); sfx('paper-stick');
  };
  return (
    <div className="appdock links" role="toolbar" aria-label={inst.title || 'tautan cepat'}>
      <div className="dk-rail" />
      <div className="dk-row">
        {data.links.map((l) => (
          <div className="dk-item" key={l.id} onPointerEnter={() => { setSwing((m) => ({ ...m, [l.id]: (m[l.id] ?? 0) + 1 })); sfx('hover', { gain: .35 }); }}>
            <i className="dk-peg" /><i className="dk-string" />
            <div className="dk-swing" key={swing[l.id] ?? 0}>
              <button className="dk-tag" onClick={() => { sfx('pop'); open(l.url).catch(() => toast('Tidak bisa membuka tautan.')); }} title={l.url} aria-label={`buka ${l.label}`}><b style={{ ['--h' as string]: hue(l.label) }}>{l.label.slice(0, 1).toUpperCase()}</b></button>
              <span className="dk-label">{l.label}</span>
              <span className="dk-acts"><button aria-label={`hapus ${l.label}`} title="hapus" onClick={() => { set((d) => ({ links: d.links.filter((x) => x.id !== l.id) })); sfx('paper-peel'); }}>✕</button></span>
            </div>
          </div>
        ))}
        <div className="dk-item add"><i className="dk-peg" /><i className="dk-string" />
          <div className="dk-swing">
            {adding ? (
              <div className="lk-form">
                <input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} placeholder="nama" maxLength={12} />
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="alamat web" onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setAdding(false); }} />
                <button className="btn accent sm" onClick={save}>tempel</button>
              </div>
            ) : <><button className="dk-tag plus" onClick={() => { sfx('click'); setAdding(true); }} aria-label="tambah tautan">+</button><span className="dk-label">tautan</span></>}
          </div>
        </div>
      </div>
    </div>
  );
}
