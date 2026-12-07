import { useState } from 'react';
import { useData, setUi } from '../../store/store';
import { WidgetInst } from '../../store/schema';
import { useWeather, refreshWeather, Sky, SKY_LABEL } from '../window-room/weather';
import { HARI_PENDEK, parseKey } from '../../lib/date';
import { sfx } from '../../audio/engine';

function SkyArt({ sky, isDay, mini = false }: { sky: Sky; isDay: boolean; mini?: boolean }) {
  const sz = mini ? 26 : 58;
  return (
    <svg className={`wx-svg sky-${sky}`} viewBox="0 0 64 64" width={sz} height={sz} aria-hidden="true">
      {sky === 'clear' && isDay && (
        <g className="wx-sun">
          <circle cx="32" cy="32" r="14" fill="#ffd24c" stroke="var(--line)" strokeWidth="2.6" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <line key={a} x1="32" y1="8" x2="32" y2="13" stroke="var(--line)" strokeWidth="2.8" strokeLinecap="round" transform={`rotate(${a} 32 32)`} />
          ))}
        </g>
      )}
      {sky === 'clear' && !isDay && (
        <g className="wx-moon">
          <path d="M39 16a16 16 0 1 0 9 28 13 13 0 1 1-9-28z" fill="#ffe694" stroke="var(--line)" strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="48" cy="18" r="2.2" fill="var(--accent)" />
          <circle cx="52" cy="28" r="1.6" fill="var(--accent)" />
        </g>
      )}
      {(sky === 'cloudy' || sky === 'fog') && (
        <g className="wx-cloud">
          {isDay && <circle cx="24" cy="24" r="10" fill="#ffd24c" stroke="var(--line)" strokeWidth="2.4" />}
          <path d="M18 44h28a10 10 0 0 0 1-19.9A13 13 0 0 0 22 21a11 11 0 0 0-4 23z" fill="var(--paper)" stroke="var(--line)" strokeWidth="2.6" strokeLinejoin="round" />
          {sky === 'fog' && <><line x1="16" y1="51" x2="48" y2="51" stroke="var(--line)" strokeWidth="2.4" strokeLinecap="round" opacity=".6" /><line x1="22" y1="56" x2="44" y2="56" stroke="var(--line)" strokeWidth="2.4" strokeLinecap="round" opacity=".45" /></>}
        </g>
      )}
      {sky === 'rain' && (
        <g>
          <path className="wx-cloud" d="M18 37h28a9 9 0 0 0 1-18A12 12 0 0 0 23 16a10 10 0 0 0-5 21z" fill="var(--info)" stroke="var(--line)" strokeWidth="2.6" strokeLinejoin="round" />
          <line className="wx-drop d1" x1="23" y1="43" x2="20" y2="53" stroke="var(--line)" strokeWidth="2.6" strokeLinecap="round" />
          <line className="wx-drop d2" x1="33" y1="43" x2="30" y2="55" stroke="var(--line)" strokeWidth="2.6" strokeLinecap="round" />
          <line className="wx-drop d3" x1="43" y1="43" x2="40" y2="53" stroke="var(--line)" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}
      {sky === 'storm' && (
        <g>
          <path className="wx-cloud" d="M18 35h28a9 9 0 0 0 1-18A12 12 0 0 0 23 14a10 10 0 0 0-5 21z" fill="#8b9bb4" stroke="var(--line)" strokeWidth="2.6" strokeLinejoin="round" />
          <polygon className="wx-bolt" points="34,35 25,49 32,49 29,60 41,44 34,44" fill="#ffd24c" stroke="var(--line)" strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      )}
      {sky === 'snow' && (
        <g>
          <path className="wx-cloud" d="M18 37h28a9 9 0 0 0 1-18A12 12 0 0 0 23 16a10 10 0 0 0-5 21z" fill="#e6f2ff" stroke="var(--line)" strokeWidth="2.6" strokeLinejoin="round" />
          <circle className="wx-drop d1" cx="23" cy="48" r="2.6" fill="var(--paper)" stroke="var(--line)" strokeWidth="1.8" />
          <circle className="wx-drop d2" cx="33" cy="52" r="2.6" fill="var(--paper)" stroke="var(--line)" strokeWidth="1.8" />
          <circle className="wx-drop d3" cx="43" cy="48" r="2.6" fill="var(--paper)" stroke="var(--line)" strokeWidth="1.8" />
        </g>
      )}
    </svg>
  );
}

const fmtDeg = (c: number, unit: 'C' | 'F') => (unit === 'C' ? c : Math.round((c * 9) / 5 + 32));

export function WeatherCard({ inst }: { inst: WidgetInst }) {
  const preview = inst.id === 'preview';
  const loc = useData((d) => d.settings.location);
  const live = useWeather();
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const [tab, setTab] = useState<'now' | 'days'>('now');
  const [spin, setSpin] = useState(false);

  const w = preview
    ? {
        sky: 'clear' as Sky,
        temp: 29,
        feelsLike: 31,
        humidity: 68,
        wind: 12,
        isDay: true,
        at: Date.now(),
        daily: [
          { date: '2026-12-06', sky: 'clear' as Sky, min: 24, max: 31 },
          { date: '2026-12-07', sky: 'cloudy' as Sky, min: 23, max: 30 },
          { date: '2026-12-08', sky: 'rain' as Sky, min: 22, max: 28 },
          { date: '2026-12-09', sky: 'clear' as Sky, min: 24, max: 31 },
        ],
      }
    : live;

  const doRefresh = async () => {
    setSpin(true);
    sfx('pop', { rate: 1.15 });
    await refreshWeather();
    window.setTimeout(() => setSpin(false), 550);
  };

  const flipUnit = () => {
    setUnit((u) => (u === 'C' ? 'F' : 'C'));
    sfx('tick', { rate: 1.35 });
  };

  const switchTab = (next: 'now' | 'days') => {
    if (next === tab) return;
    setTab(next);
    sfx('page-flip', { gain: .55, rate: 1.2 });
  };

  const cityName = preview ? 'Probolinggo' : (loc?.name.split(',')[0] ?? '');

  return (
    <div className="wcard wx-card">
      <div className="wx-head">
        <div className="wx-loc">
          <h3 className="wtitle">{inst.title || 'cuaca'}</h3>
          {cityName && <span className="wx-city" title={loc?.name}>{cityName}</span>}
        </div>
        <div className="wx-head-acts">
          <div className="wx-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'now'} className={tab === 'now' ? 'on' : ''} onClick={() => switchTab('now')}>kini</button>
            <button role="tab" aria-selected={tab === 'days'} className={tab === 'days' ? 'on' : ''} onClick={() => switchTab('days')}>4 hari</button>
          </div>
          {loc && <button className={`wx-ref ${spin ? 'spin' : ''}`} onClick={doRefresh} aria-label="perbarui cuaca" title="perbarui">↻</button>}
        </div>
      </div>

      {!preview && !loc ? (
        <div className="wx-noloc">
          <SkyArt sky="cloudy" isDay />
          <p>Pilih kotamu dulu supaya cuaca &amp; suhu tampil langsung di sini.</p>
          <button className="btn accent sm" onClick={() => { sfx('whoosh-open'); setUi({ panel: 'settings' }); }}>atur lokasi</button>
        </div>
      ) : !w || w.temp === null ? (
        <div className="wx-noloc">
          <SkyArt sky="cloudy" isDay />
          <p>Memuat data cuaca…</p>
        </div>
      ) : tab === 'now' ? (
        <div className="wx-body wx-fade" key="now">
          <div className="wx-hero">
            <SkyArt sky={w.sky} isDay={w.isDay ?? true} />
            <div className="wx-temp-wrap">
              <button className="wx-temp" onClick={flipUnit} title="Klik untuk ganti °C / °F">
                <b className="display">{fmtDeg(w.temp, unit)}°</b>
                <span className="mono">{unit}</span>
              </button>
              <div className="wx-desc">{SKY_LABEL[w.sky]}</div>
            </div>
          </div>
          <div className="wx-stats">
            <div className="wx-stat"><span>terasa</span><b className="mono">{w.feelsLike != null ? `${fmtDeg(w.feelsLike, unit)}°` : '—'}</b></div>
            <div className="wx-stat"><span>lembap</span><b className="mono">{w.humidity != null ? `${w.humidity}%` : '—'}</b></div>
            <div className="wx-stat"><span>angin</span><b className="mono">{w.wind != null ? `${w.wind} km/j` : '—'}</b></div>
          </div>
        </div>
      ) : (
        <div className="wx-days wx-fade" key="days">
          {(w.daily ?? []).map((d, i) => {
            const dt = parseKey(d.date);
            const lbl = i === 0 ? 'Hari ini' : HARI_PENDEK[dt.getDay()];
            return (
              <div className={`wx-drow ${i === 0 ? 'today' : ''}`} key={d.date}>
                <span className="wx-dlbl">{lbl}</span>
                <SkyArt sky={d.sky} isDay mini />
                <span className="wx-dsky">{SKY_LABEL[d.sky]}</span>
                <span className="wx-drange mono">{fmtDeg(d.min, unit)}° / <b>{fmtDeg(d.max, unit)}°</b></span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
