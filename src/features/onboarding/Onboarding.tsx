import { useEffect, useState } from 'react';
import { useData } from '../../store/store';
import { updateSettings } from '../../store/actions';
import { listMonitors, moveToMonitor, setAutostart, MonitorInfo } from '../../lib/system';
import { sfx } from '../../audio/engine';
import { T } from '../../lib/strings';

export function Onboarding() {
  const sc = useData((d) => d.settings.shortcuts);
  const [mons, setMons] = useState<MonitorInfo[]>([]);
  const [auto, setAuto] = useState(false);
  const [mon, setMon] = useState(0);
  const [hide, setHide] = useState(true);
  useEffect(() => { listMonitors().then(setMons); }, []);
  const start = async () => {
    if (auto) await setAutostart(true);
    if (mons.length > 1) { updateSettings({ monitor: mon }); moveToMonitor(mon); }
    updateSettings({ onboarded: true, autostart: auto, hideTaskbar: hide });
    sfx('unlock');
  };
  return (
    <div className="card welcome" role="dialog" aria-label="selamat datang">
      <h2 className="display">{T.appName}</h2>
      <b>{T.hintsTitle}:</b>
      <ol>
        <li>Panggil papan ke depan dengan <span className="kbd" style={{ padding: '0 6px', minWidth: 0 }}>{sc.board}</span>. Tekan lagi untuk menyembunyikan.</li>
        <li>Sembunyikan ikon desktop Windows: klik kanan desktop, Lihat, hapus centang “Tampilkan ikon desktop”. Aplikasi tidak mengubahnya.</li>
        <li>Papan mulai kosong. Tekan <b>＋</b> di pojok untuk menempel widget, atau pilih template.</li>
        <li>Seret file atau folder dari Explorer ke papan untuk dipin. Seret foto ke polaroid.</li>
      </ol>
      <div className="row"><label>Jalankan otomatis saat Windows menyala<small>bisa diubah di pengaturan</small></label><button className={`switch ${auto ? 'on' : ''}`} role="switch" aria-checked={auto} onClick={() => setAuto(!auto)} aria-label="auto-start" /></div>
      <div className="row"><label>Sembunyikan taskbar Windows otomatis<small>diganti dock di papan; taskbar muncul lagi saat aplikasi ditutup</small></label><button className={`switch ${hide ? 'on' : ''}`} role="switch" aria-checked={hide} onClick={() => setHide(!hide)} aria-label="sembunyikan taskbar" /></div>
      {mons.length > 1 && <div className="row"><label>Monitor untuk papan</label><select value={mon} onChange={(e) => setMon(+e.target.value)} style={{ background: 'var(--paper-2)', border: '2px solid var(--line)', borderRadius: 8, padding: 4, color: 'var(--text)' }}>{mons.map((m) => <option key={m.index} value={m.index}>{m.name} ({m.width}×{m.height})</option>)}</select></div>}
      <div style={{ textAlign: 'right', marginTop: 12 }}><button className="btn accent" onClick={start}>mulai</button></div>
    </div>
  );
}
