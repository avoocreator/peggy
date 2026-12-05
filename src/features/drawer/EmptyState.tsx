import { setUi } from '../../store/store';
import { applyTemplate, updateSettings } from '../../store/actions';
import { TEMPLATES } from '../../store/templates';
import { sfx } from '../../audio/engine';

/** Papan baru: kosong. Beri jalan masuk ke template atau laci widget. */
export function EmptyState() {
  return (
    <div className="empty-board card" role="region" aria-label="papan kosong">
      <h2 className="display">papan masih kosong</h2>
      <p>Tempel widget apa pun yang kamu mau. Mulai dari template, atau susun sendiri.</p>
      <div className="tpl-row">
        {TEMPLATES.map((t) => <button key={t.id} className="btn" onClick={() => applyTemplate(t.items)}><b>{t.name}</b><small>{t.desc}</small></button>)}
      </div>
      <button className="btn accent" onClick={() => { sfx('whoosh-open'); updateSettings({ editLayout: true }); setUi({ panel: 'drawer' }); }}>＋ tambah widget sendiri</button>
    </div>
  );
}
