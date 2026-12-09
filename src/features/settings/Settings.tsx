import { useEffect, useRef, useState } from 'react';
import { useData, setUi } from '../../store/store';
import { updateSettings, toast } from '../../store/actions';
import { THEMES, THEME_BY_ID } from '../../themes/themes';
import { extractPaletteFromImage, schemeFromPalette, schemeFromTheme } from '../../themes/palette';
import { setFocusSettings } from '../../widgets/focusfm/focus';
import { registerShortcuts, comboFromEvent } from '../../lib/shortcuts';
import { syncCalendar, disconnectCalendar, maskUrl, normalizeUrl } from '../../widgets/calendar/calendar';
import { geocode, refreshWeather } from '../../widgets/window-room/weather';
import { setTaskbarHidden, listMonitors, moveToMonitor, setAutostart, openDataDir, exportZip, importZip, importAudioFile, relaunchApp, exitApp, MonitorInfo } from '../../lib/system';
import { importPhoto, photoUrl, pickPath } from '../../lib/files';
import { localObjectUrls, sfx } from '../../audio/engine';
import { isTauri } from '../../lib/tauri';
import { flushSave } from '../../store/persistence';
import type { CustomColorScheme, ThemeId } from '../../store/schema';

const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => { set(!on); sfx('click'); }} />;
const Num = ({ v, set, min, max, label }: { v: number; set: (n: number) => void; min: number; max: number; label: string }) => <input type="number" aria-label={label} value={v} min={min} max={max} style={{ width: 64 }} onChange={(e) => { const n = Math.round(+e.target.value); if (n >= min && n <= max) set(n); }} />;

function ShortcutRow({ which, label }: { which: 'board' | 'capture'; label: string }) {
  const sc = useData((d) => d.settings.shortcuts);
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!rec) return;
    const h = async (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { setRec(false); return; }
      const c = comboFromEvent(e); if (!c) return;
      setRec(false);
      const next = { ...sc, [which]: c };
      const r = await registerShortcuts(next);
      if (r[which]) { setErr(`Gagal memakai ${c}: kemungkinan bentrok dengan aplikasi lain.`); await registerShortcuts(sc); sfx('error'); }
      else { setErr(null); updateSettings({ shortcuts: next }); sfx('unlock'); }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [rec]); // eslint-disable-line
  return (
    <div><div className="row"><label>{label}</label><button className={`kbd ${rec ? 'rec' : ''}`} onClick={() => { setRec(true); setErr(null); }}>{rec ? 'tekan kombinasi…' : sc[which]}</button></div>{err && <div style={{ color: '#b3261e', fontSize: 12.5 }}>{err}</div>}</div>
  );
}

const COLOR_FIELDS: { key: keyof Pick<CustomColorScheme, 'board' | 'paper' | 'accent' | 'text' | 'stickyYellow' | 'stickyPink' | 'stickySage' | 'stickyBlue'>; label: string }[] = [
  { key: 'board', label: 'Papan' },
  { key: 'paper', label: 'Kertas' },
  { key: 'accent', label: 'Aksen' },
  { key: 'text', label: 'Teks' },
  { key: 'stickyYellow', label: 'Sticky 1' },
  { key: 'stickyPink', label: 'Sticky 2' },
  { key: 'stickySage', label: 'Sticky 3' },
  { key: 'stickyBlue', label: 'Sticky 4' },
];

export function Settings() {
  const s = useData((d) => d.settings);
  const f = useData((d) => d.focus.settings);
  const cal = useData((d) => d.calendar);
  const [url, setUrl] = useState('');
  const [calMsg, setCalMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [palBusy, setPalBusy] = useState(false);
  const [city, setCity] = useState('');
  const [hits, setHits] = useState<{ name: string; lat: number; lon: number }[]>([]);
  const [mons, setMons] = useState<MonitorInfo[]>([]);
  const palInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { listMonitors().then(setMons); }, []);
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && setUi({ panel: null }); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const connect = async () => {
    setBusy(true); setCalMsg(null);
    const r = await syncCalendar(url);
    setBusy(false);
    if (r.ok) { setUrl(''); setCalMsg(`Tersambung (${r.count} acara).`); sfx('unlock'); } else { setCalMsg(r.error ?? 'Gagal'); sfx('error'); }
  };
  const search = async () => { try { setHits(await geocode(city)); } catch { toast('Tidak bisa mencari kota (offline?).'); } };
  const addAudio = async () => {
    if (isTauri) { const n = await importAudioFile(); if (n) setFocusSettings({ ambient: `local:${n}` }); }
    else { const i = document.createElement('input'); i.type = 'file'; i.accept = 'audio/*'; i.onchange = () => { const file = i.files?.[0]; if (file) { const k = `local:${file.name}`; localObjectUrls.set(k, URL.createObjectURL(file)); setFocusSettings({ ambient: k }); } }; i.click(); }
  };

  const activeScheme = s.customScheme ?? schemeFromTheme(THEME_BY_ID[s.theme] ?? THEMES[0]);
  const toggleCustom = (on: boolean) => {
    if (on) updateSettings({ customScheme: { ...activeScheme, enabled: true } });
    else if (s.customScheme) updateSettings({ customScheme: { ...s.customScheme, enabled: false } });
  };
  const patchColor = (key: (typeof COLOR_FIELDS)[number]['key'], val: string) => {
    updateSettings({ customScheme: { ...activeScheme, enabled: true, [key]: val.toUpperCase() } });
  };
  const applyFromSource = async (src: File | string) => {
    setPalBusy(true);
    try {
      const palette = await extractPaletteFromImage(src, 6);
      const next = schemeFromPalette(palette, 0);
      updateSettings({ customScheme: next });
      sfx('theme');
      toast('Skema warna diterapkan dari foto ✓');
    } catch {
      sfx('error');
      toast('Gagal mengekstrak warna dari foto.');
    } finally {
      setPalBusy(false);
    }
  };
  const pickPalettePhoto = async () => {
    if (isTauri) {
      const p = await pickPath(false, true);
      if (!p) return;
      const imported = await importPhoto(p);
      if (!imported) return;
      const u = await photoUrl(imported);
      await applyFromSource(u);
    } else {
      palInputRef.current?.click();
    }
  };
  const shufflePalette = () => {
    if (!activeScheme.palette?.length) return;
    const next = schemeFromPalette(activeScheme.palette, (activeScheme.variant ?? 0) + 1);
    updateSettings({ customScheme: next });
    sfx('pop', { rate: 1.15 });
  };

  return (
    <aside className="panel" role="dialog" aria-label="pengaturan">
      <button className="iconbtn" style={{ position: 'absolute', right: 14, top: 14 }} aria-label="tutup" onClick={() => { sfx('whoosh-close'); setUi({ panel: null }); }}><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      <h2 className="display">pengaturan</h2>

      <section><h3>tema</h3>
        <div className="themes">{THEMES.map((t) => (
          <button key={t.id} className={`themecard ${s.theme === t.id ? 'on' : ''}`} onClick={() => { updateSettings({ theme: t.id }); sfx('theme'); }} aria-pressed={s.theme === t.id}>
            <span className="swatch" style={{ borderColor: t.v['--line'] }}>{['--board', '--paper', '--accent', '--sticky-yellow', '--info'].map((k) => <i key={k} style={{ background: t.v[k] }} />)}</span>
            <b>{t.name}</b><small>{t.blurb}</small>
          </button>))}
        </div>

        <div className="cs-box">
          <div className="row" style={{ marginTop: 0 }}>
            <label>Skema warna kustom<small>tetap memakai tekstur tema di atas, warna bisa diatur sendiri atau dari foto</small></label>
            <Switch on={!!s.customScheme?.enabled} set={toggleCustom} label="skema warna kustom" />
          </div>

          <div className="cs-actions">
            <button className="btn accent sm" disabled={palBusy} onClick={pickPalettePhoto}>{palBusy ? 'mengambil…' : '🎨 Ambil warna dari foto…'}</button>
            {s.customScheme?.palette && s.customScheme.palette.length > 0 && (
              <button className="btn sm" onClick={shufflePalette} title="Putar peran warna ala Canva">↻ Acak kombinasi</button>
            )}
            {s.customScheme?.enabled && (
              <button className="btn sm" onClick={() => { updateSettings({ customScheme: null }); sfx('paper-peel'); }}>Reset</button>
            )}
            <input ref={palInputRef} type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) applyFromSource(file); e.target.value = ''; }} />
          </div>

          {s.customScheme?.enabled && (
            <>
              {s.customScheme.palette.length > 0 && (
                <div className="cs-pal" aria-label="palet warna referensi">
                  {s.customScheme.palette.map((hex, i) => (
                    <span key={hex + i} className="cs-chip" style={{ background: hex }} title={hex} />
                  ))}
                </div>
              )}
              <div className="cs-grid">
                {COLOR_FIELDS.map(({ key, label }) => (
                  <label key={key} className="cs-field">
                    <input type="color" value={activeScheme[key]} onChange={(e) => patchColor(key, e.target.value)} aria-label={`warna ${label}`} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="row"><label>Auto-dark di malam hari<small>pakai tema gelap pilihanmu pada jam malam</small></label><Switch on={s.autoDark.on} set={(v) => updateSettings({ autoDark: { ...s.autoDark, on: v } })} label="auto-dark" /></div>
        {s.autoDark.on && <>
          <div className="row"><label>Tema gelap</label><select value={s.autoDark.theme} onChange={(e) => updateSettings({ autoDark: { ...s.autoDark, theme: e.target.value as ThemeId } })}>{THEMES.filter((t) => t.dark).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
          <div className="row"><label>Dari jam / sampai jam</label><span style={{ display: 'flex', gap: 6 }}><Num v={s.autoDark.from} set={(n) => updateSettings({ autoDark: { ...s.autoDark, from: n } })} min={0} max={23} label="dari jam" /><Num v={s.autoDark.to} set={(n) => updateSettings({ autoDark: { ...s.autoDark, to: n } })} min={0} max={23} label="sampai jam" /></span></div>
        </>}
      </section>

      <section><h3>suara</h3>
        <div className="row"><label>Efek suara (SFX)</label><input type="range" min={0} max={1} step={0.05} value={s.sfxVol} aria-label="volume sfx" onChange={(e) => updateSettings({ sfxVol: +e.target.value })} onPointerUp={() => sfx('pop')} /></div>
        <div className="row"><label>Ambient</label><input type="range" min={0} max={1} step={0.05} value={s.ambVol} aria-label="volume ambient" onChange={(e) => updateSettings({ ambVol: +e.target.value })} /></div>
        <div className="row"><label>Bisukan semua</label><Switch on={s.muted} set={(v) => updateSettings({ muted: v })} label="mute" /></div>
      </section>

      <section><h3>fokus fm</h3>
        <div className="row"><label>Fokus / Rehat / Rehat panjang (menit)</label><span style={{ display: 'flex', gap: 5 }}><Num v={f.focusMin} set={(n) => setFocusSettings({ focusMin: n })} min={1} max={180} label="menit fokus" /><Num v={f.breakMin} set={(n) => setFocusSettings({ breakMin: n })} min={1} max={60} label="menit rehat" /><Num v={f.longMin} set={(n) => setFocusSettings({ longMin: n })} min={1} max={90} label="menit rehat panjang" /></span></div>
        <div className="row"><label>Lanjut otomatis ke mode berikutnya</label><Switch on={f.autoNext} set={(v) => setFocusSettings({ autoNext: v })} label="lanjut otomatis" /></div>
        <div className="row"><label>Durasi minimum untuk dapat koin<small>menit</small></label><Num v={f.minMinutes} set={(n) => setFocusSettings({ minMinutes: n })} min={1} max={60} label="menit minimum" /></div>
        <div className="row"><label>Notifikasi Windows</label><Switch on={s.notifications} set={(v) => updateSettings({ notifications: v })} label="notifikasi" /></div>
        <div className="row"><label>Ambient</label><span className="chips">{['rain', 'cafe', 'brown', 'off'].map((a) => <button key={a} className={`chip ${f.ambient === a ? 'on' : ''}`} onClick={() => setFocusSettings({ ambient: a })}>{({ rain: 'hujan', cafe: 'kafe', brown: 'brown noise', off: 'hening' } as Record<string, string>)[a]}</button>)}</span></div>
        <div className="row"><label>{f.ambient.startsWith('local:') ? `Audio lokal: ${f.ambient.slice(6)}` : 'Audio lokal sendiri'}</label><button className="btn sm" onClick={addAudio}>pilih file…</button></div>
      </section>

      <section><h3>shortcut</h3>
        <ShortcutRow which="board" label="Tampilkan / sembunyikan papan" />
        <ShortcutRow which="capture" label="Quick Capture" />
        <small style={{ color: 'var(--text-soft)' }}>Catatan: Alt+D biasanya memfokuskan address bar browser. Ganti bila mengganggu.</small>
      </section>

      <section><h3>google calendar</h3>
        <small style={{ color: 'var(--text-soft)', display: 'block', marginBottom: 6 }}>Buka Google Calendar → pengaturan kalender → “Alamat rahasia dalam format iCal”, lalu tempel di sini. Hanya baca.</small>
        {cal.icalUrl && <div className="row"><label className="mono" style={{ fontSize: 12 }}>{maskUrl(cal.icalUrl)}<small>{cal.error ?? (cal.lastSyncAt ? `sinkron terakhir ${new Date(cal.lastSyncAt).toLocaleTimeString('id-ID')}` : '')}</small></label><button className="btn sm" onClick={() => { disconnectCalendar(); sfx('paper-peel'); }}>putuskan</button></div>}
        <div className="row"><input type="url" placeholder="https://calendar.google.com/…/basic.ics" value={url} onChange={(e) => setUrl(e.target.value)} style={{ flex: 1 }} aria-label="url ical" /><button className="btn accent sm" disabled={!url || busy} onClick={connect}>{busy ? '…' : cal.icalUrl ? 'ganti' : 'sambungkan'}</button></div>
        {calMsg && <div style={{ fontSize: 12.5, color: calMsg.startsWith('Tersambung') ? 'var(--accent-dark)' : '#b3261e' }}>{calMsg}</div>}
        {url && normalizeUrl(url) !== url && <small style={{ color: 'var(--text-soft)' }}>webcal:// akan diubah ke https://</small>}
      </section>

      <section><h3>cuaca (jendela kamar)</h3>
        {s.location && <div className="row"><label>{s.location.name}</label><button className="btn sm" onClick={() => { updateSettings({ location: null }); refreshWeather(); }}>hapus</button></div>}
        <div className="row"><input type="text" placeholder="cari nama kota" value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} style={{ flex: 1 }} aria-label="kota" /><button className="btn sm" onClick={search}>cari</button></div>
        {hits.map((h) => <div key={h.name} className="hit" onClick={() => { updateSettings({ location: h }); setHits([]); setCity(''); setTimeout(refreshWeather, 50); sfx('unlock'); }}>{h.name}</div>)}
      </section>

      <section><h3>tampilan & sistem</h3>
        <div className="row"><label>Skala UI</label><input type="range" min={0.9} max={1.3} step={0.05} value={s.uiScale} aria-label="skala ui" onChange={(e) => updateSettings({ uiScale: +e.target.value })} /></div>
        <div className="row"><label>Ukuran Dock Bar<small>{Math.round((s.dockScale ?? 1) * 100)}%</small></label><input type="range" min={0.75} max={1.3} step={0.05} value={s.dockScale ?? 1} aria-label="ukuran dock bar" onChange={(e) => updateSettings({ dockScale: +e.target.value })} /></div>
        <div className="row"><label>Kurangi gerakan</label><select value={s.reduceMotion} onChange={(e) => updateSettings({ reduceMotion: e.target.value as 'system' | 'on' | 'off' })}><option value="system">ikuti Windows</option><option value="on">ya</option><option value="off">tidak</option></select></div>
        <div className="row"><label>Mode hemat<small>animasi berhenti saat papan di belakang</small></label><Switch on={s.lowPower} set={(v) => updateSettings({ lowPower: v })} label="mode hemat" /></div>
        <div className="row"><label>Carry-over tugas<small>tugas belum selesai pindah ke hari ini</small></label><Switch on={s.carryOver} set={(v) => updateSettings({ carryOver: v })} label="carry-over" /></div>
        <div className="row"><label>Jalankan saat Windows menyala</label><Switch on={s.autostart} set={async (v) => { const r = await setAutostart(v); updateSettings({ autostart: r }); }} label="auto-start" /></div>
        {mons.length > 1 && <div className="row"><label>Monitor untuk papan</label><select value={s.monitor} onChange={(e) => { updateSettings({ monitor: +e.target.value }); moveToMonitor(+e.target.value); }}>{mons.map((m) => <option key={m.index} value={m.index}>{m.name} ({m.width}×{m.height})</option>)}</select></div>}
        <div className="row"><label>Sembunyikan taskbar Windows<small>dock di papan menggantikannya; taskbar kembali saat aplikasi ditutup</small></label><Switch on={s.hideTaskbar} set={(v) => { updateSettings({ hideTaskbar: v }); setTaskbarHidden(v); }} label="sembunyikan taskbar" /></div>
        <div className="row"><label>Widget<small>tambah, geser, ubah ukuran, atau lepas widget</small></label><button className="btn sm" onClick={() => { updateSettings({ editLayout: true }); setUi({ panel: 'drawer' }); sfx('whoosh-open'); }}>buka laci</button></div>
      </section>

      <section><h3>data</h3>
        <div className="row"><label>Folder data</label><button className="btn sm" onClick={() => openDataDir()}>buka folder</button></div>
        <div className="row"><label>Ekspor semua data (zip)</label><button className="btn sm" onClick={async () => { try { const p = await exportZip(); if (p) toast(`Diekspor ke ${p}`); else if (!isTauri) toast('Ekspor hanya tersedia di aplikasi desktop.'); } catch { toast('Ekspor gagal.'); } }}>ekspor</button></div>
        <div className="row"><label>Impor dari zip / json<small>mengganti data sekarang, aplikasi dimulai ulang</small></label><button className="btn sm" onClick={async () => { try { await flushSave(); if (await importZip()) await relaunchApp(); } catch { toast('Impor gagal. File tidak valid?'); } }}>impor</button></div>
        <div className="row"><label>Tampilkan panduan awal lagi</label><button className="btn sm" onClick={() => { updateSettings({ onboarded: false }); setUi({ panel: null }); }}>tampilkan</button></div>
      </section>

      <section><h3>aplikasi</h3>
        <div className="row">
          <label>Tutup Peg-Dock sepenuhnya<small>mengakhiri proses aplikasi &amp; mengembalikan taskbar Windows asli</small></label>
          <button
            className="btn sm danger"
            onClick={async () => {
              sfx('whoosh-close');
              await flushSave();
              await exitApp();
            }}
          >
            keluar
          </button>
        </div>
      </section>
    </aside>
  );
}
