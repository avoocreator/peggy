import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useData } from '../../store/store';
import { THEME_BY_ID } from '../../themes/themes';
import { SHEET_URLS, ACC_URLS, PET_META } from '../../assets/manifest';
import { petReact } from '../../store/actions';
import { coinBalance } from '../../store/rewards';
import { sfx } from '../../audio/engine';
import { pick, rand } from '../../lib/ids';
import { useNow, useEffectiveTheme } from '../../lib/hooks';
import type { PetId } from '../../store/schema';

export const FLOOR_Y = 846;
const SCALE = 2;
const SIZE = 48 * SCALE;
const LINES = ['mrow~', 'pelan-pelan', 'semangat!', 'ayo lanjut', 'hehe', '♪', 'cek to-do?', 'sip!'];

const sheetCache = new Map<string, string>();
function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
/** Gabungkan aksesori ke spritesheet (per frame, mengikuti goyang kepala) sehingga selalu sinkron. */
export function useSheet(id: PetId, eq: { head: string | null; eyes: string | null; neck: string | null }): string | undefined {
  const key = `${id}|${eq.neck}|${eq.eyes}|${eq.head}`;
  const [url, setUrl] = useState<string | undefined>(() => (eq.head || eq.eyes || eq.neck ? sheetCache.get(key) : SHEET_URLS[id]));
  useEffect(() => {
    const base = SHEET_URLS[id];
    if (!eq.head && !eq.eyes && !eq.neck) { setUrl(base); return; }
    if (sheetCache.has(key)) { setUrl(sheetCache.get(key)); return; }
    let alive = true;
    (async () => {
      try {
        const meta = PET_META[id];
        const sheet = await loadImg(base);
        const c = document.createElement('canvas'); c.width = sheet.width; c.height = sheet.height;
        const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(sheet, 0, 0);
        for (const slot of ['neck', 'eyes', 'head'] as const) {
          const acc = eq[slot]?.split(':')[1]; if (!acc) continue;
          const u = ACC_URLS[`${id}/${acc}`]; if (!u) continue;
          const im = await loadImg(u);
          for (const [name, a] of Object.entries(meta.anims)) {
            const dys = meta.headDy[name] ?? [];
            for (let f = 0; f < a.frames; f++) g.drawImage(im, f * 48, a.row * 48 + (dys[f] ?? 0));
          }
        }
        const out = c.toDataURL('image/png'); sheetCache.set(key, out);
        if (alive) setUrl(out);
      } catch { if (alive) setUrl(base); }
    })();
    return () => { alive = false; };
  }, [key]); // eslint-disable-line
  return url;
}

export function PetSprite({ id, anim, sheet, style }: { id: PetId; anim: string; sheet: string | undefined; style?: React.CSSProperties }) {
  const meta = PET_META[id]; const a = meta?.anims[anim] ?? meta?.anims.idle;
  if (!meta || !a || !sheet) return null;
  return <div className="sprite" style={{ backgroundImage: `url(${sheet})`, backgroundSize: `${6 * SIZE}px ${Object.keys(meta.anims).length * SIZE}px`, backgroundPositionY: -a.row * SIZE, ['--n' as string]: a.frames, ['--fps' as string]: a.fps, ...style }} />;
}

export function usePetId(): PetId {
  const theme = useEffectiveTheme();
  const locked = useData((d) => d.pet.locked);
  const lockedId = useData((d) => d.pet.lockedId);
  return locked ? lockedId : THEME_BY_ID[theme].pet;
}

export function Pet() {
  const id = usePetId();
  const eq = useData((d) => d.pet.equipped);
  const sheet = useSheet(id, eq);
  const timer = useData((d) => d.focus.timer);
  const visible = useApp((s) => s.ui.visible);
  const react = useApp((s) => s.ui.petReact);
  const now = useNow(30_000);
  const coins = useData(coinBalance);
  const [x, setX] = useState(() => rand(500, 1100));
  const [walk, setWalk] = useState<{ dir: 1 | -1; ms: number } | null>(null);
  const [override, setOverride] = useState<'happy' | 'click' | null>(null);
  const [bubble, setBubble] = useState<{ t: string; k: number } | null>(null);
  const [lastAct, setLastAct] = useState(Date.now());
  const [particles, setParticles] = useState<{ k: number; dx: number; dy: number; x: number }[]>([]);
  const xRef = useRef(x); xRef.current = x;
  const prevCoins = useRef(coins);

  // reaksi dari luar (selesai tugas, sesi fokus, jurnal)
  useEffect(() => {
    if (!react.kind) return;
    setOverride(react.kind); setLastAct(Date.now());
    const t = window.setTimeout(() => setOverride(null), react.kind === 'happy' ? 2200 : 900);
    return () => window.clearTimeout(t);
  }, [react.at]); // eslint-disable-line

  // koin terbang ke penghitung
  useEffect(() => {
    if (coins > prevCoins.current) {
      const k = Date.now();
      setParticles((p) => [...p, ...[0, 1, 2].map((i) => ({ k: k + i, dx: 1500 - xRef.current - 40 + rand(-20, 20), dy: 90 + rand(-10, 10), x: xRef.current + 40 + i * 6 }))]);
      window.setTimeout(() => setParticles((p) => p.filter((q) => q.k < k || q.k > k + 3)), 1100);
    }
    prevCoins.current = coins;
  }, [coins]);

  const hour = now.getHours();
  const night = hour >= 22 || hour < 5;
  const idleLong = Date.now() - lastAct > 6 * 60_000;
  const focusing = timer.running && timer.mode === 'focus';
  const resting = timer.running && timer.mode !== 'focus';
  let anim = 'idle';
  if (override) anim = override;
  else if (focusing) anim = 'focus';
  else if (resting) anim = 'rest';
  else if (night || idleLong) anim = 'sleep';
  else if (walk) anim = 'walk';

  // berkeliling di rak saat santai
  useEffect(() => {
    if (!visible || anim !== 'idle') return;
    const t = window.setTimeout(() => {
      if (Math.random() < 0.65) {
        const target = rand(40, 1460); const dist = Math.abs(target - xRef.current);
        const ms = Math.max(1200, (dist / 46) * 1000);
        setWalk({ dir: target > xRef.current ? 1 : -1, ms });
        requestAnimationFrame(() => setX(target));
        window.setTimeout(() => setWalk(null), ms + 50);
      }
    }, rand(4500, 11000));
    return () => window.clearTimeout(t);
  }, [anim, visible, walk, x]);

  const onClick = () => {
    setLastAct(Date.now());
    setOverride('click'); window.setTimeout(() => setOverride(null), 900);
    sfx(`pet-${id}`);
    setBubble({ t: pick(LINES), k: Date.now() });
    window.setTimeout(() => setBubble(null), 1700);
    petReact('click');
  };

  const flip = walk ? walk.dir < 0 : false;
  const name = useMemo(() => PET_META[id]?.name ?? '', [id]);
  return (
    <>
      <div className="pet" role="button" aria-label={`${name}, klik untuk menyapa`} onClick={onClick}
        style={{ left: x, top: FLOOR_Y - SIZE + 5, transition: walk ? `left ${walk.ms}ms linear` : undefined, transform: flip ? 'scaleX(-1)' : undefined }}>
        {bubble && <span key={bubble.k} className="bubble" style={{ transform: flip ? 'scaleX(-1)' : undefined }}>{bubble.t}</span>}
        <PetSprite key={`${id}-${anim}`} id={id} anim={anim} sheet={sheet} />
      </div>
      {particles.map((p) => <i key={p.k} className="coinfly" style={{ left: p.x, top: FLOOR_Y - 60, ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px` }} />)}
    </>
  );
}
