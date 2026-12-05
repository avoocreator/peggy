import { THEMES } from './themes';

function hex(c: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lum([r, g, b]: [number, number, number]): number {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function ratio(a: string, b: string): number | null {
  const x = hex(a), y = hex(b);
  if (!x || !y) return null;
  const l1 = lum(x), l2 = lum(y);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/** Pasangan teks/latar yang wajib minimal AA (4.5:1) di setiap tema. */
export const PAIRS: [string, string, string][] = [
  ['teks di kertas', '--text', '--paper'],
  ['teks sekunder di kertas', '--text-soft', '--paper'],
  ['teks di papan', '--on-board', '--board'],
  ['sticky kuning', '--sticky-ink', '--sticky-yellow'],
  ['sticky pink', '--sticky-ink', '--sticky-pink'],
  ['sticky sage', '--sticky-ink', '--sticky-sage'],
  ['sticky biru', '--sticky-ink', '--sticky-blue'],
  ['sticky tema', '--sticky-ink', '--sticky-theme'],
  ['judul di kertas', '--head', '--paper'],
  ['aksen', '--accent-ink', '--accent'],
  ['kartu info', '--info-ink', '--info'],
  ['layar LCD', '--lcd-ink', '--lcd'],
  ['pill jam', '--pill-ink', '--pill-bg'],
];

export function checkAll(min = 4.5): { theme: string; pair: string; ratio: number }[] {
  const fails: { theme: string; pair: string; ratio: number }[] = [];
  for (const t of THEMES) {
    for (const [name, fg, bg] of PAIRS) {
      const r = ratio(t.v[fg], t.v[bg]);
      if (r !== null && r < min) fails.push({ theme: t.id, pair: name, ratio: Math.round(r * 100) / 100 });
    }
  }
  return fails;
}
