import { useEffect, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { quickState, quickToggle, QuickState } from '../../lib/system';
import { isPreview } from '../../store/wdata';
import { sfx } from '../../audio/engine';

export function QuickToggles({ inst }: { inst: WidgetInst }) {
  const [q, setQ] = useState<QuickState>(isPreview(inst) ? { dark: true, dnd: false } : { dark: null, dnd: null });
  const [swing, setSwing] = useState<Record<string, number>>({});
  useEffect(() => { if (!isPreview(inst)) quickState().then(setQ); }, [inst]);
  const tiles: { id: 'dark' | 'dnd' | 'screenshot' | 'lock'; icon: string; label: string; on?: boolean | null }[] = [
    { id: 'dark', icon: '☾', label: 'gelap', on: q.dark }, { id: 'dnd', icon: '🔕', label: 'senyap', on: q.dnd },
    { id: 'screenshot', icon: '✂', label: 'tangkap' }, { id: 'lock', icon: '🔒', label: 'kunci' },
  ];
  const click = async (t: (typeof tiles)[number]) => {
    sfx(t.id === 'screenshot' ? 'shutter' : 'click');
    if (isPreview(inst)) return;
    if (t.id === 'dark' || t.id === 'dnd') { const next = !t.on; setQ((s) => ({ ...s, [t.id]: next })); setQ(await quickToggle(t.id, next)); }
    else await quickToggle(t.id);
  };
  return (
    <div className="status quick">
      <div className="dk-rail" />
      <div className="st-row">
        {tiles.map((t) => (
          <div className="st-item" key={t.id} onPointerEnter={() => setSwing((m) => ({ ...m, [t.id]: (m[t.id] ?? 0) + 1 }))}>
            <i className={`dk-peg ${t.on ? 'lit' : ''}`} /><i className="dk-string" />
            <div className="dk-swing" key={swing[t.id] ?? 0}>
              <button className={`st-tag qt ${t.on ? 'on' : ''}`} disabled={t.on === null} onClick={() => click(t)} aria-pressed={t.on ?? undefined} aria-label={t.label}><span className="qt-i">{t.icon}</span><b>{t.label}</b></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
