import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../../store/store';
import { addDockApp, removeDockApp, updateSettings, toast } from '../../store/actions';
import {
  listWindows, activateWindow, closeWindow, killWindowProcess, launchApp, launchExe,
  appIcon, windowPreview, openStartMenu, openSearch, toggleBoard, dockSetExpanded,
  getStatus, setVolume, listWifiNetworks, connectWifi, disconnectWifi, openWindowsSettings,
  OpenWindow, SysStatus, WifiNetwork, SysNotification,
} from '../../lib/system';
import { pickPath } from '../../lib/files';
import { emit, onEvent, isTauri } from '../../lib/tauri';
import { sfx } from '../../audio/engine';

const HUES = [12, 38, 150, 200, 265, 330];
const hue = (s: string) => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
const exeName = (p: string) => (p.split(/[\\/]/).pop() ?? p).toLowerCase();
const baseName = (p: string) => (p.split(/[\\/]/).pop() ?? p).replace(/\.(exe|lnk|desktop)$/i, '');

interface Item {
  key: string;
  exeKey: string;
  label: string;
  icon: string | null;
  windows: OpenWindow[];
  pinId: string | null;
  path: string | null;
}

const BASE_W = 48;
const RADIUS = 135;
const MAX_BOOST = 0.45;

// Ikon
const WifiSvg = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {on ? (
      <>
        <path d="M2.5 7.5a11 11 0 0 1 15 0" />
        <path d="M5.5 10.8a7 7 0 0 1 9 0" />
        <path d="M8.5 14a2.8 2.8 0 0 1 3 0" />
        <circle cx="10" cy="16.5" r="1" fill="currentColor" stroke="none" />
      </>
    ) : (
      <>
        <path d="M2.5 7.5a11 11 0 0 1 15 0" opacity=".35" />
        <path d="M5.5 10.8a7 7 0 0 1 9 0" opacity=".35" />
        <path d="M3 17L17 3" />
      </>
    )}
  </svg>
);

const VolumeSvg = ({ level, muted }: { level: number; muted: boolean }) => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 8h3.5l4-3.5v11l-4-3.5H3z" fill="currentColor" />
    {muted || level === 0 ? (
      <path d="M13.5 7.5l4 5m0-5l-4 5" />
    ) : level < 0.5 ? (
      <path d="M13.5 7.5a4 4 0 0 1 0 5" />
    ) : (
      <>
        <path d="M13.2 7.5a3.8 3.8 0 0 1 0 5" />
        <path d="M15.8 5.2a7 7 0 0 1 0 9.6" />
      </>
    )}
  </svg>
);

const BatterySvg = ({ percent, charging }: { percent: number; charging: boolean }) => {
  const fillW = Math.max(1, Math.round((Math.min(100, Math.max(0, percent)) / 100) * 11));
  return (
    <svg viewBox="0 0 22 14" width="18" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="1.5" y="2.2" width="15.5" height="9.6" rx="2.2" />
      <path d="M19 5.2v3.6" strokeWidth="2.2" />
      <rect x="3.5" y="4.2" width={fillW} height="5.6" rx="1" fill={percent <= 20 && !charging ? '#d63a2f' : 'currentColor'} stroke="none" />
      {charging && <path d="M10.2 2.8L7.6 7.4h2.5L9 11.2l3.4-4.8H9.8l.4-3.6z" fill="var(--accent)" stroke="var(--line)" strokeWidth="0.8" />}
    </svg>
  );
};

const LockSvg = () => (
  <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="7" width="10" height="7" rx="1.8" />
    <path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" />
  </svg>
);

function DockTile({
  it,
  setRef,
  onEnter,
  onLeave,
  onClickTile,
  onContext,
}: {
  it: Item;
  setRef: (el: HTMLDivElement | null) => void;
  onEnter: (it: Item, el: HTMLDivElement | null) => void;
  onLeave: () => void;
  onClickTile: (it: Item, el: HTMLDivElement | null) => void;
  onContext: (e: React.MouseEvent, it: Item, el: HTMLDivElement | null) => void;
}) {
  const [pop, setPop] = useState(false);
  const localRef = useRef<HTMLDivElement | null>(null);
  const isRunning = it.windows.length > 0;
  const isActive = it.windows.some((w) => w.active);
  const multi = it.windows.length > 1;

  const click = () => {
    sfx('pop');
    setPop(true);
    window.setTimeout(() => setPop(false), 420);
    onClickTile(it, localRef.current);
  };

  return (
    <div
      ref={(el) => { localRef.current = el; setRef(el); }}
      className={`md-item ${isRunning ? 'on' : ''} ${isActive ? 'active' : ''} ${multi ? 'multi' : ''} ${pop ? 'pop' : ''}`}
      onPointerEnter={() => { sfx('hover', { gain: .2 }); onEnter(it, localRef.current); }}
      onPointerLeave={onLeave}
      onContextMenu={(e) => onContext(e, it, localRef.current)}
    >
      {!isRunning && <span className="md-tip">{it.label}</span>}
      <button className="md-btn" onClick={click} aria-label={isRunning ? `aktifkan ${it.label}` : `buka ${it.label}`}>
        {it.icon ? <img src={it.icon} alt="" draggable={false} /> : <b style={{ ['--h' as string]: hue(it.label) }}>{it.label.slice(0, 1).toUpperCase()}</b>}
        {multi && <i className="md-badge">{it.windows.length}</i>}
      </button>
      <span className="md-dot" aria-hidden="true" />
    </div>
  );
}

export function AppDock({ standalone = false }: { standalone?: boolean }) {
  const apps = useData((d) => d.dock.apps);
  const dockScale = useData((d) => d.settings.dockScale ?? 1);
  const hiddenApps = useData((d) => d.settings.hiddenApps ?? []);
  const [wins, setWins] = useState<OpenWindow[]>([]);
  const [icons, setIcons] = useState<Record<string, string | null>>({});
  const [status, setStatus] = useState<SysStatus>({ battery: null, volume: null, wifi: null });
  const [now, setNow] = useState(() => new Date());

  const unpinnedOrderRef = useRef<string[]>([]);

  const [preview, setPreview] = useState<{
    itemKey: string;
    x: number;
    thumbs: Record<number, string | null>;
    loading: boolean;
  } | null>(null);

  const [ctx, setCtx] = useState<{ itemKey: string; x: number } | null>(null);

  const [flyout, setFlyout] = useState<'wifi' | 'audio' | 'notify' | null>(null);
  const [notifs, setNotifs] = useState<SysNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [wifiList, setWifiList] = useState<WifiNetwork[]>([]);
  const [wifiBusy, setWifiBusy] = useState(false);
  const [wifiMsg, setWifiMsg] = useState<string | null>(null);
  const [pwSsid, setPwSsid] = useState<string | null>(null);
  const [pwVal, setPwVal] = useState('');

  const hoverTimer = useRef(0);
  const closeTimer = useRef(0);
  const trayRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const rafRef = useRef(0);
  const thumbCacheRef = useRef<Record<number, string | null>>({});
  const expandedRef = useRef(false);
  const previewOpenRef = useRef(false);
  previewOpenRef.current = Boolean(preview);

  const setExpanded = async (next: boolean) => {
    if (!standalone || expandedRef.current === next) return;
    expandedRef.current = next;
    await dockSetExpanded(next);
  };

  // Notifikasi
  useEffect(() => {
    const un = onEvent<SysNotification>('sys:notify', (n) => {
      setNotifs((cur) => [n, ...cur].slice(0, 20));
      setUnread((u) => Math.min(99, u + 1));
    });
    return () => un();
  }, []);

  const winsSigRef = useRef('');
  useEffect(() => {
    let dead = false;
    const tick = () => listWindows().then((w) => {
      if (dead) return;
      const sig = w.map((x) => `${x.id}:${x.active ? 1 : 0}:${x.title}`).join('|');
      if (sig !== winsSigRef.current) {
        winsSigRef.current = sig;
        setWins(w);
      }
      const live = new Set(w.map((x) => x.id));
      for (const k of Object.keys(thumbCacheRef.current)) {
        if (!live.has(Number(k))) delete thumbCacheRef.current[Number(k)];
      }
    });
    tick();
    const t = window.setInterval(tick, 1800);
    return () => { dead = true; window.clearInterval(t); };
  }, []);

  useEffect(() => {
    let dead = false;
    const poll = () => getStatus().then((st) => { if (!dead) setStatus(st); });
    poll();
    const t = window.setInterval(poll, 5000);
    return () => { dead = true; window.clearInterval(t); };
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    apps.forEach((a) => {
      if (!(a.path in icons)) {
        setIcons((m) => ({ ...m, [a.path]: null }));
        appIcon(a.path).then((ic) => setIcons((m) => ({ ...m, [a.path]: ic })));
      }
    });
  }, [apps, icons]);

  useEffect(() => {
    if (!ctx && !flyout) return;
    const onDown = (e: PointerEvent) => {
      const tg = e.target as HTMLElement;
      if (ctx && !tg.closest('.md-ctx')) setCtx(null);
      if (flyout && !tg.closest('.md-flyout, .md-stat, .md-clock')) {
        setFlyout(null);
        setPwSsid(null);
        setPwVal('');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCtx(null);
        setFlyout(null);
        setPwSsid(null);
        setPwVal('');
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctx, flyout]);

  useEffect(() => {
    if (!preview && !ctx && !flyout) void setExpanded(false);
  }, [preview, ctx, flyout]);

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    window.clearTimeout(hoverTimer.current);
    window.clearTimeout(closeTimer.current);
    if (standalone && expandedRef.current) {
      expandedRef.current = false;
      dockSetExpanded(false);
    }
  }, [standalone]);

  const syncPin = (exe: string, label: string) => {
    if (standalone && isTauri) emit('dock:pin-req', { path: exe, label });
    else addDockApp(exe, label);
  };
  const syncUnpin = (id: string) => {
    if (standalone && isTauri) emit('dock:unpin-req', { id });
    else removeDockApp(id);
  };
  const syncHideApp = (exeKey: string) => {
    if (standalone && isTauri) emit('dock:hide-app-req', { exeKey });
    else if (!hiddenApps.includes(exeKey)) updateSettings({ hiddenApps: [...hiddenApps, exeKey] });
  };

  const { pinned, runningOnly, allByKey } = useMemo(() => {
    const hiddenSet = new Set(hiddenApps.map((h) => h.toLowerCase()));
    const grouped = new Map<string, OpenWindow[]>();
    for (const w of wins) {
      const k = exeName(w.exe);
      if (hiddenSet.has(k)) continue;
      const list = grouped.get(k);
      if (list) list.push(w);
      else grouped.set(k, [w]);
    }
    grouped.forEach((list) => list.sort((a, b) => a.id - b.id));

    const pinnedExe = new Set<string>();
    const pinnedList: Item[] = apps.map((a) => {
      const k = exeName(a.path);
      pinnedExe.add(k);
      const ws = grouped.get(k) ?? [];
      return {
        key: a.id,
        exeKey: k,
        label: a.label,
        icon: ws[0]?.icon ?? icons[a.path] ?? null,
        windows: ws,
        pinId: a.id,
        path: a.path,
      };
    });

    const activeUnpinned = [...grouped.keys()].filter((k) => !pinnedExe.has(k));
    const activeSet = new Set(activeUnpinned);
    const nextOrder = unpinnedOrderRef.current.filter((k) => activeSet.has(k));
    for (const k of activeUnpinned) {
      if (!nextOrder.includes(k)) nextOrder.push(k);
    }
    unpinnedOrderRef.current = nextOrder;

    const runningList: Item[] = nextOrder.map((k) => {
      const ws = grouped.get(k)!;
      const first = ws[0];
      return {
        key: 'u:' + k,
        exeKey: k,
        label: first.name,
        icon: first.icon,
        windows: ws,
        pinId: null,
        path: first.exe,
      };
    });

    const map = new Map<string, Item>();
    pinnedList.forEach((it) => map.set(it.key, it));
    runningList.forEach((it) => map.set(it.key, it));
    return { pinned: pinnedList, runningOnly: runningList, allByKey: map };
  }, [apps, wins, icons, hiddenApps]);

  const bindRef = (key: string) => (el: HTMLDivElement | null) => {
    if (el) itemRefs.current.set(key, el);
    else itemRefs.current.delete(key);
  };

  const applyMagnify = (clientX: number | null) => {
    const reduced = document.documentElement.dataset.motion === 'reduced';
    itemRefs.current.forEach((el) => {
      if (clientX === null || reduced) {
        el.style.setProperty('--s', '1');
        el.style.setProperty('--lift', '0px');
        el.style.setProperty('--w', `${BASE_W}px`);
        return;
      }
      const rect = el.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const dist = Math.abs(clientX - center);
      if (dist < RADIUS) {
        const wave = Math.cos((dist / RADIUS) * (Math.PI / 2));
        const scale = 1 + MAX_BOOST * wave;
        const lift = 15 * wave;
        const w = BASE_W + 18 * wave;
        el.style.setProperty('--s', scale.toFixed(3));
        el.style.setProperty('--lift', `${lift.toFixed(1)}px`);
        el.style.setProperty('--w', `${w.toFixed(1)}px`);
      } else {
        el.style.setProperty('--s', '1');
        el.style.setProperty('--lift', '0px');
        el.style.setProperty('--w', `${BASE_W}px`);
      }
    });
  };

  const anchorX = (el: HTMLDivElement | null, halfW: number) => {
    const trayRect = trayRef.current?.getBoundingClientRect();
    const elRect = el?.getBoundingClientRect();
    const relX = trayRect && elRect ? (elRect.left + elRect.width / 2) - trayRect.left : halfW;
    return trayRect ? Math.max(halfW, Math.min(trayRect.width - halfW, relX)) : relX;
  };

  const openPreview = (it: Item, el: HTMLDivElement | null) => {
    if (ctx || flyout) return;
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(hoverTimer.current);
    if (!it.windows.length) {
      closePreviewSoon();
      return;
    }
    const delay = previewOpenRef.current ? 60 : 170;
    hoverTimer.current = window.setTimeout(async () => {
      const winsSlice = it.windows.slice(0, 4);
      const halfW = Math.min(480, winsSlice.length * 124);
      const x = anchorX(el, halfW);
      await setExpanded(true);

      const cached: Record<number, string | null> = {};
      let allCached = true;
      for (const w of winsSlice) {
        const prev = thumbCacheRef.current[w.id];
        if (typeof prev === 'string') cached[w.id] = prev;
        else allCached = false;
      }
      setPreview({ itemKey: it.key, x, thumbs: cached, loading: !allCached });

      const entries = await Promise.all(
        winsSlice.map(async (w) => [w.id, await windowPreview(w.id)] as const),
      );
      for (const [id, img] of entries) {
        if (img) thumbCacheRef.current[id] = img;
      }
      setPreview((cur) => {
        if (!cur || cur.itemKey !== it.key) return cur;
        const thumbs: Record<number, string | null> = {};
        for (const [id, img] of entries) thumbs[id] = img ?? thumbCacheRef.current[id] ?? null;
        return { ...cur, thumbs, loading: false };
      });
    }, delay);
  };

  const closePreviewSoon = () => {
    window.clearTimeout(hoverTimer.current);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setPreview(null);
      if (!ctx) void setExpanded(false);
    }, 320);
  };

  const keepPreview = () => {
    window.clearTimeout(closeTimer.current);
  };

  const handleTileClick = (it: Item, el: HTMLDivElement | null) => {
    setCtx(null);
    if (it.windows.length === 1) {
      activateWindow(it.windows[0].id);
      setPreview(null);
      void setExpanded(false);
    } else if (it.windows.length > 1) {
      const activeIdx = it.windows.findIndex((w) => w.active);
      if (preview?.itemKey === it.key) {
        const nxt = it.windows[(activeIdx + 1) % it.windows.length];
        activateWindow(nxt.id);
      } else {
        openPreview(it, el);
      }
    } else if (it.path) {
      launchApp(it.path).catch(() => toast('Tidak bisa membuka aplikasi.'));
    }
  };

  const handleContext = async (e: React.MouseEvent, it: Item, el: HTMLDivElement | null) => {
    e.preventDefault();
    e.stopPropagation();
    window.clearTimeout(hoverTimer.current);
    window.clearTimeout(closeTimer.current);
    setPreview(null);
    sfx('click');
    await setExpanded(true);
    setCtx({ itemKey: it.key, x: anchorX(el, 118) });
  };

  const onMove = (e: React.PointerEvent) => {
    const x = e.clientX;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => applyMagnify(x));
  };

  const onLeave = () => {
    cancelAnimationFrame(rafRef.current);
    applyMagnify(null);
    if (!ctx && !flyout) closePreviewSoon();
  };

  const add = async () => {
    sfx('click');
    const p = await pickPath(false);
    if (p) syncPin(p, baseName(p));
  };

  const refreshWifi = async () => {
    setWifiBusy(true);
    setWifiMsg(null);
    const list = await listWifiNetworks();
    setWifiList(list);
    setWifiBusy(false);
  };

  const toggleFlyout = async (kind: 'wifi' | 'audio' | 'notify') => {
    sfx('click');
    setCtx(null);
    setPreview(null);
    if (flyout === kind) {
      setFlyout(null);
      setPwSsid(null);
      setPwVal('');
      return;
    }
    await setExpanded(true);
    setFlyout(kind);
    if (kind === 'wifi') void refreshWifi();
    else if (kind === 'audio') getStatus().then(setStatus);
    else setUnread(0);
  };

  const toggleMute = () => {
    if (!status.volume) return;
    sfx('click');
    const nextMuted = !status.volume.muted;
    setStatus((st) => (st.volume ? { ...st, volume: { ...st.volume, muted: nextMuted } } : st));
    setVolume(status.volume.level, nextMuted);
  };

  const changeVol = (pct: number) => {
    const level = Math.max(0, Math.min(1, pct / 100));
    const muted = level === 0;
    setStatus((st) => ({ ...st, volume: { level, muted } }));
    setVolume(level, muted);
  };

  const doConnectWifi = async (net: WifiNetwork, password?: string) => {
    if (!net.saved && net.secured && !password) {
      setPwSsid(net.ssid);
      setPwVal('');
      setWifiMsg(null);
      return;
    }
    setWifiBusy(true);
    setWifiMsg(null);
    try {
      const msg = await connectWifi(net.ssid, password);
      setWifiMsg(msg);
      setPwSsid(null);
      setPwVal('');
      sfx('unlock');
      window.setTimeout(() => { getStatus().then(setStatus); void refreshWifi(); }, 1400);
    } catch (err) {
      setWifiMsg(String(err));
      sfx('error');
    } finally {
      setWifiBusy(false);
    }
  };

  const doDisconnectWifi = async () => {
    sfx('paper-peel');
    await disconnectWifi();
    setWifiMsg('Wi-Fi diputus.');
    window.setTimeout(() => { getStatus().then(setStatus); void refreshWifi(); }, 700);
  };

  const previewItem = preview ? allByKey.get(preview.itemKey) ?? null : null;
  const ctxItem = ctx ? allByKey.get(ctx.itemKey) ?? null : null;

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const dateStr = now.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });

  return (
    <nav
      className={`macdock ${standalone ? 'standalone' : ''}`}
      style={{ ['--dock-scale' as string]: dockScale }}
      role="toolbar"
      aria-label="dock aplikasi"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div ref={trayRef} className="md-tray">
        {/* Pratinjau */}
        {preview && previewItem && previewItem.windows.length > 0 && !ctx && (
          <div
            className="md-preview-row"
            style={{ left: preview.x }}
            onPointerEnter={keepPreview}
            onPointerLeave={closePreviewSoon}
          >
            {previewItem.windows.slice(0, 4).map((w) => {
              const img = preview.thumbs[w.id];
              return (
                <div
                  key={w.id}
                  className={`md-preview ${w.active ? 'active' : ''}`}
                  onClick={() => {
                    sfx('pop');
                    activateWindow(w.id);
                    setPreview(null);
                    void setExpanded(false);
                  }}
                >
                  <i className="md-prev-pin" aria-hidden="true" />
                  <div className="md-prev-head">
                    {previewItem.icon
                      ? <img src={previewItem.icon} alt="" draggable={false} />
                      : <b style={{ ['--h' as string]: hue(previewItem.label) }}>{previewItem.label.slice(0, 1).toUpperCase()}</b>}
                    <span title={w.title}>{w.title || previewItem.label}</span>
                    <div className="md-prev-acts">
                      <button
                        className="close"
                        aria-label="tutup jendela"
                        title="tutup jendela"
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx('paper-crumple', { gain: .6 });
                          void closeWindow(w.id).then((err) => { if (err) toast(err); });
                          if (previewItem.windows.length <= 1) {
                            setPreview(null);
                            void setExpanded(false);
                          }
                        }}
                      >✕</button>
                    </div>
                  </div>
                  <div className="md-prev-thumb">
                    {img ? (
                      <img src={img} alt={w.title} draggable={false} />
                    ) : (
                      <div className="md-prev-empty">
                        {previewItem.icon ? <img src={previewItem.icon} alt="" /> : null}
                        <span>{preview.loading ? 'memuat pratinjau…' : 'klik untuk buka jendela'}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Menu */}
        {ctx && ctxItem && (
          <div className="md-ctx" style={{ left: ctx.x }} role="menu" aria-label={`opsi ${ctxItem.label}`}>
            <div className="md-ctx-head">
              {ctxItem.icon
                ? <img src={ctxItem.icon} alt="" draggable={false} />
                : <b style={{ ['--h' as string]: hue(ctxItem.label) }}>{ctxItem.label.slice(0, 1).toUpperCase()}</b>}
              <span>{ctxItem.label}</span>
            </div>

            {ctxItem.windows.length > 0 && (
              <div className="md-ctx-group">
                {ctxItem.windows.slice(0, 4).map((w) => (
                  <button
                    key={w.id}
                    className="md-ctx-item"
                    role="menuitem"
                    onClick={() => {
                      sfx('pop');
                      activateWindow(w.id);
                      setCtx(null);
                      void setExpanded(false);
                    }}
                  >
                    <span className="md-ctx-dot" />
                    <span className="md-ctx-txt">{w.title || ctxItem.label}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="md-ctx-group">
              {ctxItem.path && (
                <button
                  className="md-ctx-item"
                  role="menuitem"
                  onClick={() => {
                    sfx('pop');
                    launchExe(ctxItem.path!).catch(() => toast('Tidak bisa membuka jendela baru.'));
                    setCtx(null);
                    void setExpanded(false);
                  }}
                >
                  <span>＋</span>
                  <span className="md-ctx-txt">Buka jendela baru</span>
                </button>
              )}
              {ctxItem.pinId ? (
                <button
                  className="md-ctx-item"
                  role="menuitem"
                  onClick={() => {
                    syncUnpin(ctxItem.pinId!);
                    setCtx(null);
                    void setExpanded(false);
                  }}
                >
                  <span>⌫</span>
                  <span className="md-ctx-txt">Lepas dari dock</span>
                </button>
              ) : ctxItem.path ? (
                <button
                  className="md-ctx-item"
                  role="menuitem"
                  onClick={() => {
                    syncPin(ctxItem.path!, ctxItem.label);
                    setCtx(null);
                    void setExpanded(false);
                  }}
                >
                  <span>📌</span>
                  <span className="md-ctx-txt">Pin ke dock</span>
                </button>
              ) : null}
              {!ctxItem.pinId && (
                <button
                  className="md-ctx-item"
                  role="menuitem"
                  onClick={() => {
                    syncHideApp(ctxItem.exeKey);
                    setCtx(null);
                    void setExpanded(false);
                  }}
                >
                  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 10s3-5.5 7.5-5.5S17.5 10 17.5 10s-3 5.5-7.5 5.5S2.5 10 2.5 10z" /><path d="M3 17L17 3" /></svg>
                  <span className="md-ctx-txt">Sembunyikan dari dock</span>
                </button>
              )}
            </div>

            {ctxItem.windows.length > 0 && (
              <div className="md-ctx-group">
                <button
                  className="md-ctx-item"
                  role="menuitem"
                  onClick={() => {
                    sfx('paper-crumple', { gain: .6 });
                    ctxItem.windows.forEach((w) => { void closeWindow(w.id).then((err) => { if (err) toast(err); }); });
                    setCtx(null);
                    void setExpanded(false);
                  }}
                >
                  <span>✕</span>
                  <span className="md-ctx-txt">{ctxItem.windows.length > 1 ? `Tutup semua jendela (${ctxItem.windows.length})` : 'Tutup jendela'}</span>
                </button>
                <button
                  className="md-ctx-item danger"
                  role="menuitem"
                  onClick={() => {
                    sfx('paper-crumple', { gain: .8 });
                    void killWindowProcess(ctxItem.windows[0].id).then((err) => { if (err) toast(err); });
                    setCtx(null);
                    void setExpanded(false);
                  }}
                >
                  <span>⊘</span>
                  <span className="md-ctx-txt">End task</span>
                </button>
              </div>
            )}
          </div>
        )}

        <i className="md-bolt" aria-hidden="true" />

        <div className="md-sys">
          <button className="md-sys-btn" onClick={() => { sfx('click'); openStartMenu(); }} aria-label="Start Windows" title="Start Menu">
            <svg viewBox="0 0 18 18" width="16" height="16" fill="currentColor" aria-hidden="true">
              <rect x="1.5" y="1.5" width="6.5" height="6.5" rx="1.4" />
              <rect x="10" y="1.5" width="6.5" height="6.5" rx="1.4" />
              <rect x="1.5" y="10" width="6.5" height="6.5" rx="1.4" />
              <rect x="10" y="10" width="6.5" height="6.5" rx="1.4" />
            </svg>
          </button>
          <button className="md-sys-btn" onClick={() => { sfx('click'); openSearch(); }} aria-label="Cari Windows" title="Pencarian Windows (Win+S)">
            <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="M13 13l4.5 4.5" />
            </svg>
          </button>
          <button className="md-sys-btn board" onClick={() => { sfx('pop'); toggleBoard(); }} aria-label="Tampilkan papan Peg-Dock" title="Tampilkan / sembunyikan Peg-Dock">
            <svg viewBox="0 0 20 20" width="15" height="15" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="5" r="1.8" /><circle cx="10" cy="5" r="1.8" /><circle cx="15" cy="5" r="1.8" />
              <circle cx="5" cy="10" r="1.8" /><circle cx="10" cy="10" r="1.8" /><circle cx="15" cy="10" r="1.8" />
              <circle cx="5" cy="15" r="1.8" /><circle cx="10" cy="15" r="1.8" /><circle cx="15" cy="15" r="1.8" />
            </svg>
          </button>
        </div>

        <i className="md-sep" aria-hidden="true" />

        <div className="md-row">
          {pinned.map((it) => (
            <DockTile key={it.key} it={it} setRef={bindRef(it.key)} onEnter={openPreview} onLeave={closePreviewSoon} onClickTile={handleTileClick} onContext={handleContext} />
          ))}
          {pinned.length > 0 && runningOnly.length > 0 && <i className="md-sep" aria-hidden="true" />}
          {runningOnly.map((it) => (
            <DockTile key={it.key} it={it} setRef={bindRef(it.key)} onEnter={openPreview} onLeave={closePreviewSoon} onClickTile={handleTileClick} onContext={handleContext} />
          ))}
          {(pinned.length > 0 || runningOnly.length > 0) && <i className="md-sep" aria-hidden="true" />}
          <div ref={bindRef('__add')} className="md-item add" onPointerEnter={() => { sfx('hover', { gain: .2 }); closePreviewSoon(); }}>
            <span className="md-tip">Pin aplikasi</span>
            <button className="md-btn plus" onClick={add} aria-label="pin aplikasi" title="pin aplikasi">+</button>
            <span className="md-dot" aria-hidden="true" />
          </div>
        </div>

        <i className="md-sep" aria-hidden="true" />

        {/* Flyout */}
        {flyout === 'wifi' && (
          <div className="md-flyout md-wifi-flyout" role="dialog" aria-label="Pengaturan Wi-Fi">
            <i className="md-prev-pin" aria-hidden="true" />
            <div className="md-fly-head">
              <b>Wi-Fi</b>
              <div className="md-fly-acts">
                <button className="md-fly-mini" onClick={() => void refreshWifi()} disabled={wifiBusy} title="Pindai ulang">↻</button>
                {status.wifi?.connected && (
                  <button className="md-fly-mini" onClick={() => void doDisconnectWifi()} title="Putuskan Wi-Fi">Putus</button>
                )}
              </div>
            </div>
            {wifiMsg && <div className="md-fly-msg">{wifiMsg}</div>}
            <div className="md-wifi-list">
              {wifiBusy && wifiList.length === 0 && <div className="md-fly-empty">Memindai jaringan…</div>}
              {!wifiBusy && wifiList.length === 0 && <div className="md-fly-empty">Tidak ada jaringan Wi-Fi terdeteksi.</div>}
              {wifiList.map((net) => (
                <div key={net.ssid} className={`md-wifi-item ${net.connected ? 'on' : ''}`}>
                  <button className="md-wifi-row" onClick={() => (net.connected ? void doDisconnectWifi() : void doConnectWifi(net))}>
                    <WifiSvg on={net.signal > 0} />
                    <span className="md-wifi-ssid" title={net.ssid}>{net.ssid}</span>
                    {net.secured && <LockSvg />}
                    <span className="md-wifi-sig mono">{net.signal}%</span>
                    <span className={`md-wifi-pill ${net.connected ? 'on' : ''}`}>
                      {net.connected ? 'Aktif' : net.saved ? 'Sambung' : 'Pilih'}
                    </span>
                  </button>
                  {pwSsid === net.ssid && (
                    <div className="md-wifi-pw">
                      <input
                        type="password"
                        autoFocus
                        placeholder="Kata sandi Wi-Fi…"
                        value={pwVal}
                        onChange={(e) => setPwVal(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && pwVal && void doConnectWifi(net, pwVal)}
                      />
                      <button className="btn accent sm" disabled={!pwVal || wifiBusy} onClick={() => void doConnectWifi(net, pwVal)}>OK</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="md-fly-foot">
              <button className="md-fly-link" onClick={() => { sfx('click'); openWindowsSettings('ms-settings:network-wifi'); setFlyout(null); }}>
                Pengaturan Wi-Fi Windows ↗
              </button>
            </div>
          </div>
        )}

        {flyout === 'audio' && (
          <div className="md-flyout md-audio-flyout" role="dialog" aria-label="Pengaturan Audio">
            <i className="md-prev-pin" aria-hidden="true" />
            <div className="md-fly-head">
              <b>Audio &amp; Volume</b>
              <span className="md-vol-num mono">{status.volume?.muted ? '0%' : `${Math.round((status.volume?.level ?? 0) * 100)}%`}</span>
            </div>
            <div className="md-vol-row">
              <button className={`md-vol-mute ${status.volume?.muted ? 'on' : ''}`} onClick={toggleMute} title={status.volume?.muted ? 'Nyalakan suara' : 'Bisukan suara'}>
                <VolumeSvg level={status.volume?.level ?? 0} muted={!!status.volume?.muted} />
              </button>
              <input
                className="md-vol-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={status.volume?.muted ? 0 : Math.round((status.volume?.level ?? 0) * 100)}
                onChange={(e) => changeVol(Number(e.target.value))}
                aria-label="Volume utama"
              />
            </div>
            <div className="md-vol-presets">
              {[0, 25, 50, 75, 100].map((v) => {
                const cur = status.volume?.muted ? 0 : Math.round((status.volume?.level ?? 0) * 100);
                return (
                  <button key={v} className={`md-vol-chip mono ${Math.abs(cur - v) <= 2 ? 'on' : ''}`} onClick={() => { sfx('tick'); changeVol(v); }}>
                    {v}%
                  </button>
                );
              })}
            </div>
            <div className="md-fly-foot">
              <button className="md-fly-link" onClick={() => { sfx('click'); openWindowsSettings('ms-settings:apps-volume'); setFlyout(null); }}>
                Volume Mixer ↗
              </button>
              <button className="md-fly-link" onClick={() => { sfx('click'); openWindowsSettings('ms-settings:sound'); setFlyout(null); }}>
                Output Suara ↗
              </button>
            </div>
          </div>
        )}

        {flyout === 'notify' && (
          <div className="md-flyout md-notif-flyout" role="dialog" aria-label="Pusat Notifikasi Pegboard">
            <i className="md-prev-pin" aria-hidden="true" />
            <div className="md-fly-head">
              <b>Notifikasi</b>
              {notifs.length > 0 && (
                <button className="md-fly-mini" onClick={() => { sfx('paper-crumple', { gain: .5 }); setNotifs([]); setUnread(0); }}>
                  Hapus semua
                </button>
              )}
            </div>
            <div className="md-notif-list">
              {notifs.length === 0 && <div className="md-fly-empty">Belum ada notifikasi baru.</div>}
              {notifs.map((n) => (
                <div key={n.id} className="md-notif-item">
                  <div className="md-notif-top">
                    <span>{n.app}</span>
                    <span className="mono">{new Date(n.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <b>{n.title}</b>
                  {n.body && <p>{n.body}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tray */}
        <div className="md-tray-right">
          <button
            className={`md-stat ${flyout === 'wifi' ? 'on' : ''}`}
            onClick={() => void toggleFlyout('wifi')}
            title={status.wifi?.connected ? `Wi-Fi: ${status.wifi.ssid} (klik untuk kelola)` : 'Wi-Fi (klik untuk kelola)'}
            aria-label="Wi-Fi"
            aria-expanded={flyout === 'wifi'}
          >
            <WifiSvg on={!!status.wifi?.connected} />
          </button>
          <button
            className={`md-stat ${flyout === 'audio' ? 'on' : ''}`}
            onClick={() => void toggleFlyout('audio')}
            title={status.volume?.muted ? 'Suara dibisukan (klik untuk atur volume)' : `Volume ${Math.round((status.volume?.level ?? 0) * 100)}% (klik untuk atur)`}
            aria-label="Audio dan Volume"
            aria-expanded={flyout === 'audio'}
          >
            <VolumeSvg level={status.volume?.level ?? 0.5} muted={!!status.volume?.muted} />
          </button>
          {status.battery && (
            <span className="md-stat mono" title={status.battery.charging ? `Mengisi daya (${status.battery.percent}%)` : `Baterai ${status.battery.percent}%`}>
              <BatterySvg percent={status.battery.percent} charging={status.battery.charging} />
              <span>{status.battery.percent}%</span>
            </span>
          )}
          <button
            className={`md-clock ${flyout === 'notify' ? 'on' : ''}`}
            onClick={() => void toggleFlyout('notify')}
            title={`${now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} — klik untuk Pusat Notifikasi`}
            aria-label="Jam dan Pusat Notifikasi"
            aria-expanded={flyout === 'notify'}
          >
            <b className="mono">{hh}:{mm}</b>
            <span>{dateStr}</span>
            {unread > 0 && <i className="md-unread-dot">{unread}</i>}
          </button>
        </div>

        <i className="md-bolt" aria-hidden="true" />
      </div>
    </nav>
  );
}
