import { useEffect, useRef, useState } from 'react';
import { useData } from '../../store/store';
import { addDockApp, removeDockApp, toast } from '../../store/actions';
import { listWindows, activateWindow, closeWindow, launchApp, appIcon, OpenWindow } from '../../lib/system';
import { pickPath } from '../../lib/files';
import { sfx } from '../../audio/engine';

const HUES = [12, 38, 150, 200, 265, 330];
const hue = (s: string) => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
const baseName = (p: string) => (p.split(/[\\/]/).pop() ?? p).replace(/\.(exe|lnk|desktop)$/i, '');

interface Item { key: string; label: string; icon: string | null; running: OpenWindow | null; pinId: string | null; path: string | null }

const BASE_W = 50;
const RADIUS = 135;
const MAX_BOOST = 0.52;

function DockTile({ it, setRef }: { it: Item; setRef: (el: HTMLDivElement | null) => void }) {
  const [pop, setPop] = useState(false);
  const click = () => {
    sfx('pop');
    setPop(true);
    window.setTimeout(() => setPop(false), 450);
    if (it.running) activateWindow(it.running.id);
    else if (it.path) launchApp(it.path).catch(() => toast('Tidak bisa membuka aplikasi.'));
  };
  return (
    <div ref={setRef} className={`md-item ${it.running ? 'on' : ''} ${pop ? 'pop' : ''}`} onPointerEnter={() => sfx('hover', { gain: .25 })}>
      <span className="md-tip">{it.label}</span>
      <button className="md-btn" onClick={click} aria-label={it.running ? `aktifkan ${it.label}` : `buka ${it.label}`} title={it.running ? it.running.title : it.label}>
        {it.icon ? <img src={it.icon} alt="" draggable={false} /> : <b style={{ ['--h' as string]: hue(it.label) }}>{it.label.slice(0, 1).toUpperCase()}</b>}
      </button>
      <span className="md-dot" aria-hidden="true" />
      <span className="md-acts">
        {it.pinId
          ? <button aria-label="lepas dari dock" title="lepas pin" onClick={(e) => { e.stopPropagation(); removeDockApp(it.pinId!); }}>⌫</button>
          : it.running
            ? <button aria-label="pin ke dock" title="pin" onClick={(e) => { e.stopPropagation(); addDockApp(it.running!.exe, it.label); }}>📌</button>
            : null}
        {it.running && <button aria-label="tutup jendela" title="tutup" onClick={(e) => { e.stopPropagation(); sfx('paper-crumple', { gain: .6 }); closeWindow(it.running!.id); }}>✕</button>}
      </span>
    </div>
  );
}

/** Floating dock permanen ala macOS bergaya pegboard di bagian bawah layar. */
export function AppDock() {
  const apps = useData((d) => d.dock.apps);
  const [wins, setWins] = useState<OpenWindow[]>([]);
  const [icons, setIcons] = useState<Record<string, string | null>>({});
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const rafRef = useRef(0);

  useEffect(() => {
    let dead = false;
    const tick = () => listWindows().then((w) => { if (!dead) setWins(w); });
    tick();
    const t = window.setInterval(tick, 2000);
    return () => { dead = true; window.clearInterval(t); };
  }, []);

  useEffect(() => {
    apps.forEach((a) => {
      if (!(a.path in icons)) {
        setIcons((m) => ({ ...m, [a.path]: null }));
        appIcon(a.path).then((ic) => setIcons((m) => ({ ...m, [a.path]: ic })));
      }
    });
  }, [apps, icons]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const lc = (s: string) => s.toLowerCase();
  const pinned: Item[] = apps.map((a) => {
    const run = wins.find((w) => lc(w.exe) === lc(a.path) || lc(w.exe.split(/[\\/]/).pop() ?? '') === lc(a.path.split(/[\\/]/).pop() ?? ''));
    return { key: a.id, label: a.label, icon: run?.icon ?? icons[a.path] ?? null, running: run ?? null, pinId: a.id, path: a.path };
  });
  const pinnedExe = new Set(apps.map((a) => lc(a.path.split(/[\\/]/).pop() ?? '')));
  const runningOnly: Item[] = wins
    .filter((w) => !pinnedExe.has(lc(w.exe.split(/[\\/]/).pop() ?? '')))
    .map((w) => ({ key: 'w' + w.id, label: w.name, icon: w.icon, running: w, pinId: null, path: null }));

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
        const lift = 18 * wave;
        const w = BASE_W + 22 * wave;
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

  const onMove = (e: React.PointerEvent) => {
    const x = e.clientX;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => applyMagnify(x));
  };

  const onLeave = () => {
    cancelAnimationFrame(rafRef.current);
    applyMagnify(null);
  };

  const add = async () => {
    sfx('click');
    const p = await pickPath(false);
    if (p) addDockApp(p, baseName(p));
  };

  return (
    <nav className="macdock" role="toolbar" aria-label="dock aplikasi" onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="md-tray">
        <i className="md-bolt" aria-hidden="true" />
        <div className="md-row">
          {pinned.map((it) => <DockTile key={it.key} it={it} setRef={bindRef(it.key)} />)}
          {pinned.length > 0 && runningOnly.length > 0 && <i className="md-sep" aria-hidden="true" />}
          {runningOnly.map((it) => <DockTile key={it.key} it={it} setRef={bindRef(it.key)} />)}
          {(pinned.length > 0 || runningOnly.length > 0) && <i className="md-sep" aria-hidden="true" />}
          <div ref={bindRef('__add')} className="md-item add" onPointerEnter={() => sfx('hover', { gain: .25 })}>
            <span className="md-tip">Pin aplikasi</span>
            <button className="md-btn plus" onClick={add} aria-label="pin aplikasi" title="pin aplikasi">+</button>
            <span className="md-dot" aria-hidden="true" />
          </div>
        </div>
        <i className="md-bolt" aria-hidden="true" />
      </div>
    </nav>
  );
}
