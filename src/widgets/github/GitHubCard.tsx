import { useCallback, useEffect, useMemo, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData } from '../../store/wdata';
import { fetchGitHub, GitHubPayload, GhDay } from '../../lib/system';
import { isTauri } from '../../lib/tauri';
import { sfx } from '../../audio/engine';
import { toast } from '../../store/actions';

type RangeKey = '3m' | '6m' | '1y';

interface GhWidgetState {
  username: string;
  token: string;
  range: RangeKey;
  cache: GitHubPayload | null;
  fetchedAt: number;
}

const DEFAULT_STATE: GhWidgetState = {
  username: '',
  token: '',
  range: '3m',
  cache: null,
  fetchedAt: 0,
};

const RANGES: { id: RangeKey; label: string; days: number }[] = [
  { id: '3m', label: '3B', days: 91 },
  { id: '6m', label: '6B', days: 182 },
  { id: '1y', label: '1T', days: 365 },
];

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const LANG_COLOR: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#e5b80b',
  Rust: '#d97745',
  Python: '#3572a5',
  Go: '#00add8',
  HTML: '#e34c26',
  CSS: '#663399',
  Java: '#b07219',
  'C++': '#f34b7d',
  'C#': '#178600',
  PHP: '#4f5d95',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Dart: '#00b4ab',
  Kotlin: '#a97bff',
  Swift: '#f05138',
};

function localIsoToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtDateId(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) return isoDate;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return `${HARI_ID[d.getDay()]}, ${d.getDate()} ${BULAN_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function fmtMonthYear(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (!m) return '';
  return `${BULAN_ID[+m[2] - 1]} ${m[1]}`;
}

function relTime(iso: string): string {
  if (!iso) return '';
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'baru saja';
  if (mins < 60) return `${mins}m lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}j lalu`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}h lalu`;
  const mos = Math.floor(days / 30);
  return `${mos}bln lalu`;
}

function calcStreak(days: GhDay[], todayIso: string): number {
  if (days.length === 0) return 0;
  let idx = days.length - 1;
  while (idx > 0 && days[idx].date > todayIso) idx--;
  if (days[idx].date === todayIso && days[idx].count === 0 && idx > 0) {
    idx--;
  }
  let streak = 0;
  while (idx >= 0 && days[idx].count > 0) {
    streak++;
    idx--;
  }
  return streak;
}

async function openExternal(url: string) {
  if (!url) return;
  if (!isTauri) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const { openUrl } = await import('@tauri-apps/plugin-opener');
  await openUrl(url);
}

const OctocatSvg = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
  </svg>
);

export function GitHubCard({ inst }: { inst: WidgetInst }) {
  const [state, setState] = useWData<GhWidgetState>(inst.id, DEFAULT_STATE);
  const [editing, setEditing] = useState(!state.username);
  const [userInput, setUserInput] = useState(state.username);
  const [tokenInput, setTokenInput] = useState(state.token ?? '');
  const [showToken, setShowToken] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hovered, setHovered] = useState<GhDay | null>(null);

  const range: RangeKey = state.range ?? '3m';
  const payload = state.cache;
  const todayIso = useMemo(() => localIsoToday(), []);

  const load = useCallback(
    async (uname: string, tok?: string) => {
      const clean = uname.trim().replace(/^@/, '');
      if (!clean) return;
      setLoading(true);
      setErr(null);
      try {
        const res = await fetchGitHub(clean, tok?.trim() || undefined);
        setState((prev) => ({
          ...prev,
          username: clean,
          token: tok?.trim() ?? prev.token,
          cache: res,
          fetchedAt: Date.now(),
        }));
        setEditing(false);
      } catch (e) {
        setErr(typeof e === 'string' ? e : 'Gagal memuat data GitHub.');
      } finally {
        setLoading(false);
      }
    },
    [setState],
  );

  useEffect(() => {
    if (!state.username) return;
    const stale = !state.cache || Date.now() - (state.fetchedAt || 0) > 10 * 60_000;
    if (stale) void load(state.username, state.token);
  }, [state.username]); // eslint-disable-line react-hooks/exhaustive-deps

  const { gridDays, totalContribs, monthLabels, streakDays, todayCount, rangeLabel } = useMemo(() => {
    const days = payload?.days ?? [];
    const meta = RANGES.find((r) => r.id === range) ?? RANGES[0];
    const sliced = days.slice(-meta.days);
    const total = sliced.reduce((acc, d) => acc + d.count, 0);
    const streak = calcStreak(days, todayIso);
    const todayEntry = days.find((d) => d.date === todayIso) ?? days[days.length - 1];
    const tCount = todayEntry && todayEntry.date === todayIso ? todayEntry.count : 0;

    if (sliced.length === 0) {
      return {
        gridDays: [] as (GhDay | null)[],
        totalContribs: 0,
        monthLabels: [] as { col: number; label: string }[],
        streakDays: streak,
        todayCount: tCount,
        rangeLabel: '',
      };
    }

    const first = sliced[0].date.split('-').map(Number);
    const firstDow = new Date(first[0], first[1] - 1, first[2]).getDay();
    const padded: (GhDay | null)[] = [...Array(firstDow).fill(null), ...sliced];

    const labels: { col: number; label: string }[] = [];
    let lastMo = -1;
    for (let i = 0; i < padded.length; i++) {
      const d = padded[i];
      if (!d) continue;
      const mo = Number(d.date.slice(5, 7)) - 1;
      const col = Math.floor(i / 7);
      if (mo !== lastMo && (labels.length === 0 || col - labels[labels.length - 1].col >= 3)) {
        labels.push({ col, label: BULAN_ID[mo] });
        lastMo = mo;
      }
    }

    const startLbl = fmtMonthYear(sliced[0].date);
    const endLbl = fmtMonthYear(sliced[sliced.length - 1].date);
    return {
      gridDays: padded,
      totalContribs: total,
      monthLabels: labels,
      streakDays: streak,
      todayCount: tCount,
      rangeLabel: startLbl && endLbl ? `${startLbl} – ${endLbl}` : '',
    };
  }, [payload?.days, range, todayIso]);

  const weekCols = Math.max(1, Math.ceil(gridDays.length / 7));
  const gridColsCss =
    range === '3m'
      ? `repeat(${weekCols}, 14px)`
      : range === '6m'
        ? `repeat(${weekCols}, 11px)`
        : `repeat(${weekCols}, minmax(0, 1fr))`;

  const submitUser = () => {
    const clean = userInput.trim().replace(/^@/, '');
    if (!clean) return;
    sfx('unlock');
    void load(clean, tokenInput);
  };

  if (editing || !state.username) {
    return (
      <div className="gh-card gh-setup">
        <div className="gh-setup-head">
          <span className="gh-logo-pill"><OctocatSvg /> GitHub</span>
          {state.username && (
            <button className="gh-mini-btn" onClick={() => { sfx('click'); setEditing(false); }}>batal</button>
          )}
        </div>
        <p className="gh-setup-desc">Masukkan username GitHub untuk menampilkan graph kontribusi, 3 repo terbaru, dan 3 commit terbaru milikmu.</p>
        <div className="gh-setup-row">
          <input
            autoFocus
            type="text"
            placeholder="username (mis. avoocreator)"
            value={userInput}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => setUserInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitUser()}
          />
          <button className="btn accent sm" disabled={!userInput.trim() || loading} onClick={submitUser}>
            {loading ? '…' : 'Hubungkan'}
          </button>
        </div>
        <button
          className="gh-tok-toggle"
          onClick={() => { sfx('click'); setShowToken((v) => !v); }}
        >
          {showToken ? '▾ Sembunyikan token opsional' : '▸ Punya Personal Access Token? (opsional)'}
        </button>
        {showToken && (
          <input
            type="password"
            className="gh-tok-in"
            placeholder="ghp_… (opsional, untuk limit API lebih besar)"
            value={tokenInput}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => setTokenInput(e.target.value)}
          />
        )}
        {err && <div className="gh-err">{err}</div>}
      </div>
    );
  }

  const profileUrl = payload?.profile_url || `https://github.com/${state.username}`;
  const reposList = (payload?.repos ?? []).slice(0, 3);
  const commitsList = (payload?.commits ?? []).slice(0, 3);

  return (
    <div className="gh-card">
      <div className="gh-top">
        <div className="gh-id-group">
          <button
            className="gh-user-pill"
            title="Klik untuk ganti username GitHub"
            onClick={() => {
              sfx('click');
              setUserInput(state.username);
              setTokenInput(state.token ?? '');
              setEditing(true);
            }}
          >
            <OctocatSvg />
            <span>@{state.username}</span>
          </button>

          <span className="gh-contrib-pill">{totalContribs} kontribusi</span>

          {streakDays > 0 && (
            <span className="gh-streak" title={`Streak kontribusi aktif ${streakDays} hari berturut-turut`}>
              <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
                <path d="M8.8 1.2c.2 2-.8 3.2-1.8 4.4C6 6.8 5.2 7.8 5.2 9.4c0 1.6 1.2 2.9 2.8 2.9s2.8-1.3 2.8-3c0-.9-.4-1.8-1-2.5-.1.9-.6 1.5-1.3 1.7.4-1.4.8-3.6.3-7.3zM8 14.5c-2.6 0-4.6-2-4.6-4.7 0-2 1.1-3.4 2.2-4.7C6.8 3.7 7.8 2.5 7.7.6c0-.4.4-.6.7-.4 1.8 1.1 2.5 3.1 2.2 5 .9.9 1.9 2.2 1.9 4.5 0 2.7-2 4.8-4.5 4.8z" />
              </svg>
              <span>{streakDays}h</span>
            </span>
          )}
        </div>

        <div className="gh-controls">
          <div className="gh-ranges" role="tablist" aria-label="Rentang kontribusi">
            {RANGES.map((r) => (
              <button
                key={r.id}
                className={`gh-rbtn ${range === r.id ? 'on' : ''}`}
                onClick={() => {
                  sfx('tick', { gain: 0.85 });
                  setHovered(null);
                  setState((prev) => ({ ...prev, range: r.id }));
                }}
              >
                {r.label}
              </button>
            ))}
          </div>

          <button
            className={`gh-ico-btn ${loading ? 'spin' : ''}`}
            title="Muat ulang data GitHub"
            aria-label="muat ulang"
            disabled={loading}
            onClick={() => {
              sfx('pop');
              void load(state.username, state.token);
            }}
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.6" />
              <path d="M13.5 2.5v2.7h-2.7" />
            </svg>
          </button>

          <button
            className="gh-ext-btn"
            title={`Lihat selengkapnya di github.com/${state.username}`}
            aria-label="lihat selengkapnya di GitHub"
            onClick={() => {
              sfx('pop');
              openExternal(profileUrl).catch(() => toast('Tidak bisa membuka GitHub.'));
            }}
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5.5 3h7.5v7.5M13 3L4.5 11.5" />
            </svg>
          </button>
        </div>
      </div>

      {err && <div className="gh-err">{err}</div>}

      <div className="gh-infobar">
        <span className={`gh-hover-info ${hovered ? 'active' : ''}`}>
          {hovered ? (
            <>
              <b>{hovered.count} kontribusi</b> · {fmtDateId(hovered.date)}
            </>
          ) : (
            'Arahkan kursor ke kotak untuk detail harian'
          )}
        </span>
        <span className="gh-today-stat">Hari ini: {todayCount} commit</span>
      </div>

      <div className="gh-graph-box" onMouseLeave={() => setHovered(null)}>
        {gridDays.length > 0 ? (
          <div className="gh-grid-wrap">
            <div className="gh-months-row">
              <span className="gh-dow-spacer" aria-hidden="true" />
              <div className="gh-months" style={{ gridTemplateColumns: gridColsCss }}>
                {monthLabels.map((m) => (
                  <span key={`${m.col}-${m.label}`} style={{ gridColumnStart: m.col + 1 }}>{m.label}</span>
                ))}
              </div>
            </div>

            <div className="gh-grid-body">
              <div className="gh-dows" aria-hidden="true">
                <span />
                <span>Sen</span>
                <span />
                <span>Rab</span>
                <span />
                <span>Jum</span>
                <span />
              </div>
              <div
                className={`gh-grid rng-${range}`}
                style={{ gridTemplateColumns: gridColsCss }}
              >
                {gridDays.map((d, idx) =>
                  d ? (
                    <button
                      key={d.date}
                      type="button"
                      className={`gh-cell lv-${d.level}${d.date === todayIso ? ' today' : ''}${hovered?.date === d.date ? ' hi' : ''}`}
                      aria-label={`${d.count} kontribusi pada ${fmtDateId(d.date)}`}
                      title={`${d.count} kontribusi · ${fmtDateId(d.date)}`}
                      onMouseEnter={() => {
                        setHovered(d);
                        sfx('hover', { gain: 0.1 });
                      }}
                      onFocus={() => setHovered(d)}
                    />
                  ) : (
                    <span key={`pad-${idx}`} className="gh-cell pad" aria-hidden="true" />
                  ),
                )}
              </div>
            </div>

            <div className="gh-graph-foot">
              <span className="gh-range-lbl">{rangeLabel}</span>
              <span className="gh-legend" aria-hidden="true">
                <span>Less</span>
                <i className="lv-0" /><i className="lv-1" /><i className="lv-2" /><i className="lv-3" /><i className="lv-4" />
                <span>More</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="gh-empty">{loading ? 'Memuat kontribusi…' : 'Belum ada data kontribusi.'}</div>
        )}
      </div>

      <div className="gh-sec">
        <div className="gh-sec-head">
          <span className="gh-sec-title">
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 2.5h8.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 4 2.5" />
              <path d="M3 11.5h9.5" />
            </svg>
            REPO TERBARU
          </span>
          <button
            className="gh-sec-more"
            onClick={() => {
              sfx('pop');
              openExternal(`${profileUrl}?tab=repositories`).catch(() => toast('Tidak bisa membuka GitHub.'));
            }}
          >
            Lihat semua ↗
          </button>
        </div>

        <div className="gh-rows">
          {reposList.length ? (
            reposList.map((r) => (
              <button
                key={r.full_name}
                className="gh-row"
                title={`Buka ${r.full_name} di GitHub`}
                onClick={() => {
                  sfx('pop');
                  openExternal(r.url).catch(() => toast('Tidak bisa membuka repo.'));
                }}
              >
                <i className="gh-lang-dot" style={{ background: LANG_COLOR[r.language] ?? '#8b949e' }} />
                <span className="gh-repo-name">{r.name}</span>
                {r.language && <span className="gh-lang-txt">{r.language}</span>}
                <span className="gh-spacer" />
                <span className="gh-time mono">{relTime(r.pushed_at)}</span>
                <span className="gh-stars mono" title={`${r.stars} bintang`}>★ {r.stars}</span>
              </button>
            ))
          ) : (
            <div className="gh-empty">{loading ? 'Memuat repo…' : 'Belum ada repo publik.'}</div>
          )}
        </div>
      </div>

      <div className="gh-sec">
        <div className="gh-sec-head">
          <span className="gh-sec-title">
            <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="8" cy="8" r="2.7" />
              <path d="M1.5 8h3.8M10.7 8h3.8" />
            </svg>
            COMMIT TERBARU MILIKMU
          </span>
          <button
            className="gh-sec-more"
            onClick={() => {
              sfx('pop');
              openExternal(profileUrl).catch(() => toast('Tidak bisa membuka GitHub.'));
            }}
          >
            GitHub ↗
          </button>
        </div>

        <div className="gh-rows">
          {commitsList.length ? (
            commitsList.map((c) => (
              <button
                key={`${c.repo}-${c.sha}`}
                className="gh-row"
                title={`${c.repo} (${c.sha}) — ${c.message}`}
                onClick={() => {
                  sfx('pop');
                  openExternal(c.url).catch(() => toast('Tidak bisa membuka commit.'));
                }}
              >
                <span className="gh-sha mono">{c.sha}</span>
                <span className="gh-commit-msg">{c.message}</span>
                <span className="gh-commit-repo">{c.repo}</span>
                <span className="gh-time mono">{relTime(c.date)}</span>
              </button>
            ))
          ) : (
            <div className="gh-empty">{loading ? 'Memuat commit…' : 'Belum ada commit milikmu.'}</div>
          )}
        </div>
      </div>
    </div>
  );
}
