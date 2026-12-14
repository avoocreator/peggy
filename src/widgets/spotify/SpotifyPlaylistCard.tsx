import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { isPreview, useWData } from '../../store/wdata';
import {
  fetchSpotifyPlaylist,
  getMedia,
  mediaCmd,
  MediaInfo,
  openSpotifyUri,
  SpotifyPlaylist,
  SpotifyTrack,
} from '../../lib/system';
import { isTauri } from '../../lib/tauri';
import { sfx } from '../../audio/engine';
import { toast } from '../../store/actions';

interface SpWidgetState {
  url: string;
  cache: SpotifyPlaylist | null;
  fetchedAt: number;
}

const DEFAULT_STATE: SpWidgetState = {
  url: '',
  cache: null,
  fetchedAt: 0,
};

const PREVIEW_PLAYLIST: SpotifyPlaylist = {
  id: 'preview',
  kind: 'playlist',
  title: 'Ngoding Santai Malam',
  subtitle: 'avoocreator',
  cover: '',
  uri: 'spotify:playlist:preview',
  web_url: 'https://open.spotify.com',
  tracks: [
    { id: 't1', title: 'Midnight City', artist: 'M83', duration_ms: 243000, uri: 'spotify:track:t1', web_url: '', explicit: false },
    { id: 't2', title: 'Resonance', artist: 'HOME', duration_ms: 212000, uri: 'spotify:track:t2', web_url: '', explicit: false },
    { id: 't3', title: 'Nightcall', artist: 'Kavinsky', duration_ms: 258000, uri: 'spotify:track:t3', web_url: '', explicit: false },
    { id: 't4', title: 'After Dark', artist: 'Mr.Kitty', duration_ms: 257000, uri: 'spotify:track:t4', web_url: '', explicit: false },
  ],
};

function fmtDur(ms: number): string {
  if (!ms || ms <= 0) return '—';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function normStr(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tracksMatch(track: SpotifyTrack, media: MediaInfo | null): boolean {
  if (!media || !media.title) return false;
  const mt = normStr(media.title);
  const tt = normStr(track.title);
  if (!mt || !tt) return false;
  if (mt === tt) return true;
  if (mt.length >= 4 && tt.length >= 4 && (mt.includes(tt) || tt.includes(mt))) {
    const ma = normStr(media.artist || '');
    const ta = normStr(track.artist || '');
    if (!ma || !ta) return true;
    const firstArtist = ta.split(' ')[0];
    return ma.includes(firstArtist) || ta.includes(ma.split(' ')[0]);
  }
  return false;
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

const SpotifyMark = ({ size = 14 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12S6.2 22.5 12 22.5 22.5 17.8 22.5 12 17.8 1.5 12 1.5zm4.82 15.14a.82.82 0 0 1-1.13.27c-3.09-1.89-6.98-2.32-11.56-1.27a.82.82 0 1 1-.37-1.6c5.01-1.15 9.31-.65 12.79 1.47.39.24.51.74.27 1.13zm1.28-2.86a1.02 1.02 0 0 1-1.41.34c-3.54-2.18-8.94-2.81-13.13-1.54a1.03 1.03 0 1 1-.6-1.97c4.79-1.45 10.74-.75 14.8 1.75.48.3.64.93.34 1.42zm.11-2.98C13.97 8.28 7 8.05 2.95 9.28a1.23 1.23 0 1 1-.71-2.35c4.65-1.41 12.37-1.14 17.24 1.76a1.23 1.23 0 0 1-1.27 2.11z" />
  </svg>
);

const StereoWave = ({ active }: { active: boolean }) => (
  <span className={`sp-eq ${active ? 'play' : 'pause'}`} aria-hidden="true">
    <i className="b1" />
    <i className="b2" />
    <i className="b3" />
    <i className="b4" />
  </span>
);

export function SpotifyPlaylistCard({ inst }: { inst: WidgetInst }) {
  const preview = isPreview(inst);
  const [state, setState] = useWData<SpWidgetState>(inst.id, DEFAULT_STATE);
  const [editing, setEditing] = useState(!preview && !state.url);
  const [urlInput, setUrlInput] = useState(state.url);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [media, setMedia] = useState<MediaInfo | null>(
    preview ? { title: 'Resonance', artist: 'HOME', app: 'Spotify', playing: true } : null,
  );
  const [pickedId, setPickedId] = useState<string | null>(null);
  const pickedTimerRef = useRef<number | null>(null);

  const playlist = preview ? PREVIEW_PLAYLIST : state.cache;

  const load = useCallback(
    async (rawUrl: string) => {
      const clean = rawUrl.trim();
      if (!clean) return;
      setLoading(true);
      setErr(null);
      try {
        const res = await fetchSpotifyPlaylist(clean);
        setState((prev) => ({
          ...prev,
          url: clean,
          cache: res,
          fetchedAt: Date.now(),
        }));
        setEditing(false);
      } catch (e) {
        setErr(typeof e === 'string' ? e : 'Gagal memuat playlist Spotify.');
      } finally {
        setLoading(false);
      }
    },
    [setState],
  );

  useEffect(() => {
    if (preview || !state.url) return;
    const oldCover = !!state.cache?.cover && !state.cache.cover.startsWith('data:');
    const stale = !state.cache || oldCover || Date.now() - (state.fetchedAt || 0) > 30 * 60_000;
    if (stale) void load(state.url);
  }, [preview, state.url]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (preview) return;
    let dead = false;
    const tick = () => {
      getMedia().then((m) => {
        if (!dead) setMedia(m);
      });
    };
    tick();
    const t = window.setInterval(tick, 1800);
    return () => {
      dead = true;
      window.clearInterval(t);
    };
  }, [preview]);

  useEffect(() => {
    return () => {
      if (pickedTimerRef.current) window.clearTimeout(pickedTimerRef.current);
    };
  }, []);

  const matchedTrackId = useMemo(() => {
    if (!playlist?.tracks.length || !media) return null;
    const hit = playlist.tracks.find((tr) => tracksMatch(tr, media));
    return hit ? hit.id : null;
  }, [playlist?.tracks, media]);

  const activeTrackId = matchedTrackId ?? pickedId;
  const isPlaying = matchedTrackId ? !!media?.playing : !!pickedId;
  const isAnyPlaying = !!media?.playing;

  const handlePlayTrack = (tr: SpotifyTrack) => {
    if (matchedTrackId === tr.id) {
      sfx('click');
      mediaCmd('play_pause');
      setMedia((m) => (m ? { ...m, playing: !m.playing } : m));
      window.setTimeout(() => getMedia().then(setMedia), 500);
      return;
    }
    sfx('pop');
    setPickedId(tr.id);
    if (pickedTimerRef.current) window.clearTimeout(pickedTimerRef.current);
    pickedTimerRef.current = window.setTimeout(() => setPickedId(null), 12000);
    openSpotifyUri(`${tr.uri}:play`, tr.web_url).catch(() =>
      toast('Tidak bisa membuka Spotify Desktop.'),
    );
    window.setTimeout(() => getMedia().then(setMedia), 1500);
    window.setTimeout(() => getMedia().then(setMedia), 2800);
  };

  const handlePlayPlaylist = () => {
    if (!playlist) return;
    if (matchedTrackId) {
      sfx('click');
      mediaCmd('play_pause');
      setMedia((m) => (m ? { ...m, playing: !m.playing } : m));
      window.setTimeout(() => getMedia().then(setMedia), 500);
      return;
    }
    sfx('unlock');
    const first = playlist.tracks[0];
    if (first) {
      setPickedId(first.id);
      if (pickedTimerRef.current) window.clearTimeout(pickedTimerRef.current);
      pickedTimerRef.current = window.setTimeout(() => setPickedId(null), 12000);
    }
    openSpotifyUri(`${playlist.uri}:play`, playlist.web_url, first ? `${first.uri}:play` : undefined).catch(() =>
      toast('Tidak bisa membuka Spotify Desktop.'),
    );
    window.setTimeout(() => getMedia().then(setMedia), 1500);
    window.setTimeout(() => getMedia().then(setMedia), 2800);
  };

  const actTransport = (cmd: 'prev' | 'play_pause' | 'next') => {
    sfx(cmd === 'play_pause' ? 'click' : 'tick');
    mediaCmd(cmd);
    if (cmd === 'play_pause') {
      setMedia((m) => (m ? { ...m, playing: !m.playing } : m));
    }
    window.setTimeout(() => getMedia().then(setMedia), 550);
  };

  const submitUrl = () => {
    const clean = urlInput.trim();
    if (!clean) return;
    sfx('unlock');
    void load(clean);
  };

  if (!preview && (editing || !state.url)) {
    return (
      <div className="sp-card sp-setup">
        <div className="sp-setup-head">
          <span className="sp-logo-pill">
            <SpotifyMark size={14} /> Spotify Playlist
          </span>
          {state.url && (
            <button
              className="sp-mini-btn"
              onClick={() => {
                sfx('click');
                setEditing(false);
              }}
            >
              Batal
            </button>
          )}
        </div>
        <div className="sp-setup-row">
          <input
            autoFocus
            type="text"
            placeholder="Tempel tautan playlist Spotify publik…"
            value={urlInput}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitUrl()}
          />
          <button
            className="sp-pin-btn"
            disabled={!urlInput.trim() || loading}
            onClick={submitUrl}
          >
            {loading ? '…' : 'Pin'}
          </button>
        </div>
        {err && <div className="sp-err">{err}</div>}
      </div>
    );
  }

  const tracks = playlist?.tracks ?? [];
  const subParts = [playlist?.subtitle, tracks.length > 0 ? `${tracks.length} lagu` : ''].filter(Boolean);

  return (
    <div className={`sp-card ${isPlaying ? 'playing' : ''}`}>
      <div className="sp-hero">
        <button
          className={`sp-cover ${isPlaying ? 'pulse' : ''}`}
          title="Putar playlist di Spotify"
          onClick={handlePlayPlaylist}
        >
          {playlist?.cover ? (
            <img src={playlist.cover} alt={playlist.title} draggable={false} />
          ) : (
            <span className="sp-cover-fallback">
              <SpotifyMark size={28} />
            </span>
          )}
          <span className="sp-cover-badge" aria-hidden="true">
            <SpotifyMark size={11} />
          </span>
        </button>

        <div className="sp-meta">
          <h3 className="sp-title" title={playlist?.title}>
            {playlist?.title || (loading ? 'Memuat…' : 'Playlist')}
          </h3>
          {subParts.length > 0 && (
            <div className="sp-sub" title={subParts.join(' · ')}>
              {subParts.join(' · ')}
            </div>
          )}

          <div className="sp-hero-actions">
            <button
              className="sp-play-btn"
              title={isPlaying ? 'Jeda' : 'Putar playlist'}
              onClick={handlePlayPlaylist}
            >
              <span>{isPlaying ? '⏸' : '▶'}</span>
              <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
            </button>

            <button
              className={`sp-ico-btn ${loading ? 'spin' : ''}`}
              title="Muat ulang"
              aria-label="muat ulang"
              disabled={loading}
              onClick={() => {
                sfx('pop');
                void load(state.url);
              }}
            >
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.6" />
                <path d="M13.5 2.5v2.7h-2.7" />
              </svg>
            </button>

            <button
              className="sp-ico-btn"
              title="Ganti playlist"
              aria-label="ganti playlist"
              onClick={() => {
                sfx('click');
                setUrlInput(state.url);
                setEditing(true);
              }}
            >
              <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11.5 2.5l2 2-7.5 7.5-2.8.8.8-2.8 7.5-7.5z" />
              </svg>
            </button>

            <button
              className="sp-ext-btn"
              title="Buka di Spotify"
              aria-label="buka di Spotify"
              onClick={() => {
                sfx('pop');
                if (playlist?.web_url) {
                  openExternal(playlist.web_url).catch(() => toast('Tidak bisa membuka Spotify.'));
                }
              }}
            >
              <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5.5 3h7.5v7.5M13 3L4.5 11.5" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {err && <div className="sp-err">{err}</div>}

      <div
        className="sp-list"
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        {tracks.length > 0 ? (
          tracks.map((tr, idx) => {
            const isActive = activeTrackId === tr.id;
            const waveOn = isActive && isPlaying;
            return (
              <button
                key={`${tr.id}-${idx}`}
                type="button"
                className={`sp-track ${isActive ? 'active' : ''}`}
                title={`${tr.title} — ${tr.artist}`}
                onMouseEnter={() => sfx('hover', { gain: 0.06 })}
                onClick={() => handlePlayTrack(tr)}
              >
                <span className="sp-idx">
                  {isActive ? (
                    <StereoWave active={waveOn} />
                  ) : (
                    <>
                      <span className="sp-num mono">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="sp-play-ic" aria-hidden="true">▶</span>
                    </>
                  )}
                </span>

                <span className="sp-tinfo">
                  <span className="sp-tname">
                    {tr.title}
                    {tr.explicit && <i className="sp-exp">E</i>}
                  </span>
                  <span className="sp-tartist">{tr.artist}</span>
                </span>

                <span className="sp-tdur mono">{fmtDur(tr.duration_ms)}</span>
              </button>
            );
          })
        ) : (
          <div className="sp-empty">
            {loading ? 'Memuat daftar lagu…' : 'Belum ada daftar lagu.'}
          </div>
        )}
      </div>

      <div className={`sp-foot ${media?.title ? '' : 'compact'}`}>
        {media?.title && (
          <div className="sp-now">
            <StereoWave active={isAnyPlaying} />
            <span className="sp-now-txt" title={`${media.title}${media.artist ? ` — ${media.artist}` : ''}`}>
              {media.title}
            </span>
          </div>
        )}
        <div className="sp-trans">
          <button
            type="button"
            className="sp-tbtn"
            title="Sebelumnya"
            aria-label="sebelumnya"
            onClick={() => actTransport('prev')}
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
              <path d="M3.5 3.5h1.8v9H3.5v-9zm9 0L6.2 8l6.3 4.5v-9z" />
            </svg>
          </button>
          <button
            type="button"
            className="sp-tbtn main"
            title={isAnyPlaying ? 'Jeda' : 'Putar'}
            aria-label={isAnyPlaying ? 'jeda' : 'putar'}
            onClick={() => actTransport('play_pause')}
          >
            {isAnyPlaying ? (
              <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
                <rect x="3.5" y="3" width="3.2" height="10" rx="1" />
                <rect x="9.3" y="3" width="3.2" height="10" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
                <path d="M4.5 3.2l8.5 4.8-8.5 4.8V3.2z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="sp-tbtn"
            title="Berikutnya"
            aria-label="berikutnya"
            onClick={() => actTransport('next')}
          >
            <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
              <path d="M10.7 3.5h1.8v9h-1.8v-9zm-7.2 0L9.8 8l-6.3 4.5v-9z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
