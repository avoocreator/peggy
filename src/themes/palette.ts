import type { CustomColorScheme } from '../store/schema';
import type { Theme } from './themes';

type RGB = [number, number, number];
type HSL = [number, number, number];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

export function hexToRgb(hex: string): RGB {
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return [232, 163, 23];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => clampByte(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function rgbToHsl([r0, g0, b0]: RGB): HSL {
  const r = r0 / 255, g = g0 / 255, b = b0 / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToRgb([h0, s, l]: HSL): RGB {
  const h = ((h0 % 360) + 360) % 360 / 360;
  if (s === 0) { const v = clampByte(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [clampByte(hue(h + 1 / 3) * 255), clampByte(hue(h) * 255), clampByte(hue(h - 1 / 3) * 255)];
}

export function mixHex(a: string, b: string, weightB: number): string {
  const t = clamp01(weightB);
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex([
    x[0] + (y[0] - x[0]) * t,
    x[1] + (y[1] - x[1]) * t,
    x[2] + (y[2] - x[2]) * t,
  ]);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a), l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function bestInk(bg: string, dark = '#231C16', light = '#FFF9F0'): string {
  return contrastRatio(bg, dark) >= contrastRatio(bg, light) ? dark : light;
}

function adjustLightness(hex: string, delta: number, satScale = 1): string {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  return rgbToHex(hslToRgb([h, clamp01(s * satScale), clamp01(l + delta)]));
}

function ensureContrast(fg: string, bg: string, min = 4.5): string {
  if (contrastRatio(fg, bg) >= min) return fg;
  const bgDark = luminance(bg) < 0.35;
  const [h, s, l0] = rgbToHsl(hexToRgb(fg));
  for (let step = 1; step <= 14; step++) {
    const l = bgDark ? clamp01(l0 + step * 0.06) : clamp01(l0 - step * 0.06);
    const cand = rgbToHex(hslToRgb([h, s, l]));
    if (contrastRatio(cand, bg) >= min) return cand;
  }
  return bestInk(bg);
}

function pastelize(hex: string, darkBoard: boolean): string {
  const [h, s] = rgbToHsl(hexToRgb(hex));
  if (darkBoard) return rgbToHex(hslToRgb([h, clamp01(Math.max(s, 0.35)), 0.78]));
  return rgbToHex(hslToRgb([h, clamp01(Math.min(Math.max(s, 0.32), 0.72)), 0.84]));
}

function distSq(a: RGB, b: RGB): number {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

/** Ekstrak 5-6 warna dominan dari foto menggunakan k-means ringan di canvas 64x64 (tanpa library eksternal). */
export async function extractPaletteFromImage(src: File | string, count = 6): Promise<string[]> {
  const c = document.createElement('canvas');
  const size = 64;
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');

  if (typeof src === 'string') {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar'));
      el.src = src;
    });
    ctx.drawImage(img, 0, 0, size, size);
  } else {
    const bmp = await createImageBitmap(src);
    ctx.drawImage(bmp, 0, 0, size, size);
    bmp.close();
  }

  const { data } = ctx.getImageData(0, 0, size, size);
  const pixels: RGB[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 160) continue;
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (!pixels.length) return ['#E8A317', '#FFF4DC', '#D2452B', '#2B2118', '#B9D8B0', '#A9D3EE'];

  const k = Math.min(count, pixels.length);
  // Inisialisasi pusat secara deterministik (farthest-point sampling agar warna beragam)
  const centers: RGB[] = [pixels[Math.floor(pixels.length / 2)]];
  while (centers.length < k) {
    let bestIdx = 0, bestD = -1;
    for (let i = 0; i < pixels.length; i += 3) {
      let minD = Infinity;
      for (const ct of centers) {
        const d = distSq(pixels[i], ct);
        if (d < minD) minD = d;
      }
      if (minD > bestD) { bestD = minD; bestIdx = i; }
    }
    const pBest = pixels[bestIdx]; centers.push([pBest[0], pBest[1], pBest[2]]);
  }

  // 10 iterasi k-means
  const sums: [number, number, number, number][] = Array.from({ length: k }, () => [0, 0, 0, 0]);
  for (let iter = 0; iter < 10; iter++) {
    for (let j = 0; j < k; j++) sums[j] = [0, 0, 0, 0];
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      let best = 0, bestD = Infinity;
      for (let j = 0; j < k; j++) {
        const d = distSq(p, centers[j]);
        if (d < bestD) { bestD = d; best = j; }
      }
      sums[best][0] += p[0]; sums[best][1] += p[1]; sums[best][2] += p[2]; sums[best][3] += 1;
    }
    for (let j = 0; j < k; j++) {
      const n = sums[j][3];
      if (n > 0) centers[j] = [sums[j][0] / n, sums[j][1] / n, sums[j][2] / n];
    }
  }

  // Urutkan berdasarkan bobot + kejenuhan supaya warna penting muncul di awal
  const ranked = centers
    .map((rgb, i) => ({ hex: rgbToHex(rgb), count: sums[i][3], sat: rgbToHsl(rgb)[1] }))
    .filter((x) => x.count > 0)
    .sort((a, b) => (b.count * (0.6 + b.sat)) - (a.count * (0.6 + a.sat)));

  const unique: string[] = [];
  for (const item of ranked) {
    if (!unique.some((u) => distSq(hexToRgb(u), hexToRgb(item.hex)) < 500)) unique.push(item.hex);
  }
  while (unique.length < 4) unique.push(adjustLightness(unique[0] ?? '#E8A317', 0.15 * unique.length));
  return unique.slice(0, count);
}

/** Bangun skema warna lengkap dari palet foto; menaikkan variant akan mengacak peran warna (ala Canva). */
export function schemeFromPalette(palette: string[], variant = 0): CustomColorScheme {
  const pal = palette.length >= 3 ? palette : ['#E8A317', '#FFF4DC', '#D2452B', '#2B2118'];
  const n = pal.length;
  const byLum = [...pal].sort((a, b) => luminance(a) - luminance(b));
  const bySat = [...pal].sort((a, b) => rgbToHsl(hexToRgb(b))[1] - rgbToHsl(hexToRgb(a))[1]);

  // Kombinasi peran papan/aksen/kertas berdasarkan variant
  const boardRaw = pal[variant % n];
  const accentRaw = bySat[(variant + (bySat[0] === boardRaw ? 1 : 0)) % bySat.length];
  const darkBoard = luminance(boardRaw) < 0.25;

  // Kertas selalu lembut dan mudah dibaca, sedikit terpengaruh rona foto
  const paperBase = variant % 3 === 2 && darkBoard
    ? mixHex(byLum[0], '#1A1C24', 0.55)
    : mixHex(byLum[byLum.length - 1], '#FFFDF7', 0.72);

  const text = bestInk(paperBase, '#241D17', '#F6F1E6');
  const accent = ensureContrast(accentRaw, paperBase, 3.0);

  return {
    enabled: true,
    palette: pal,
    variant,
    board: boardRaw,
    paper: paperBase,
    accent,
    text,
    stickyYellow: pastelize(pal[(variant + 1) % n], darkBoard),
    stickyPink: pastelize(pal[(variant + 2) % n], darkBoard),
    stickySage: pastelize(pal[(variant + 3) % n], darkBoard),
    stickyBlue: pastelize(pal[(variant + 4) % n], darkBoard),
  };
}

/** Ambil skema kustom awal dari tema bawaan yang sedang aktif. */
export function schemeFromTheme(t: Theme): CustomColorScheme {
  return {
    enabled: true,
    palette: [t.v['--board'], t.v['--paper'], t.v['--accent'], t.v['--sticky-yellow'], t.v['--sticky-pink'], t.v['--sticky-blue']],
    variant: 0,
    board: t.v['--board'] ?? '#E8A317',
    paper: t.v['--paper'] ?? '#FFF4DC',
    accent: t.v['--accent'] ?? '#D2452B',
    text: t.v['--text'] ?? '#2B2118',
    stickyYellow: t.v['--sticky-yellow'] ?? '#F7E27A',
    stickyPink: t.v['--sticky-pink'] ?? '#F4B6C8',
    stickySage: t.v['--sticky-sage'] ?? '#B9D8B0',
    stickyBlue: t.v['--sticky-blue'] ?? '#A9D3EE',
  };
}

/** Turunkan seluruh CSS custom properties Peg-Dock dari CustomColorScheme sambil menjaga keterbacaan kontras. */
export function buildCustomVars(s: CustomColorScheme): Record<string, string> {
  const darkBoard = luminance(s.board) < 0.28;
  const darkPaper = luminance(s.paper) < 0.28;

  const boardHole = darkBoard ? mixHex(s.board, '#000000', 0.36) : mixHex(s.board, '#000000', 0.22);
  const boardHoleHi = darkBoard ? mixHex(s.board, '#FFFFFF', 0.16) : mixHex(s.board, '#FFFFFF', 0.26);
  const onBoard = bestInk(s.board, '#221B14', '#FFF7E8');

  const text = ensureContrast(s.text, s.paper, 4.5);
  const textSoft = ensureContrast(mixHex(text, s.paper, 0.35), s.paper, 4.5);
  const line = darkPaper ? mixHex(s.accent, '#FFFFFF', 0.25) : mixHex(text, '#000000', 0.15);
  const paper2 = darkPaper ? mixHex(s.paper, '#FFFFFF', 0.08) : mixHex(s.paper, s.board, 0.12);

  const head = ensureContrast(s.accent, s.paper, 4.5);
  const accentInk = bestInk(s.accent, '#1D1710', '#FFFFFF');
  const accentDark = mixHex(s.accent, '#000000', 0.24);

  const stickyTheme = mixHex(s.accent, s.paper, 0.65);
  const stickyInk = bestInk(s.stickyYellow, '#241C14', '#FFFDF8');

  const info = mixHex(s.stickyBlue, s.paper, 0.15);
  const infoInk = bestInk(info, '#142638', '#FFFFFF');
  const lcd = darkPaper ? mixHex(s.paper, '#000000', 0.35) : mixHex(s.stickySage, s.paper, 0.45);
  const lcdInk = bestInk(lcd, '#1E2418', '#E9FFE8');

  const shelf = mixHex(s.board, '#5E3D1E', 0.42);
  const shelfDark = mixHex(shelf, '#000000', 0.32);

  const pillBg = darkBoard ? mixHex(s.board, '#000000', 0.48) : mixHex(line, s.board, 0.12);
  const pillInk = bestInk(pillBg, '#1C1610', '#FFF4D4');

  const radio = s.accent;
  const radioDark = accentDark;
  const clip = darkBoard ? s.accent : line;
  const tape = darkBoard ? 'rgba(255,255,255,.32)' : 'rgba(255,255,255,.55)';

  return {
    '--board': s.board,
    '--board-hole': boardHole,
    '--board-hole-hi': boardHoleHi,
    '--on-board': onBoard,
    '--line': line,
    '--text': text,
    '--text-soft': textSoft,
    '--paper': s.paper,
    '--paper-2': paper2,
    '--head': head,
    '--accent': s.accent,
    '--accent-ink': accentInk,
    '--accent-dark': accentDark,
    '--sticky-yellow': s.stickyYellow,
    '--sticky-pink': s.stickyPink,
    '--sticky-sage': s.stickySage,
    '--sticky-blue': s.stickyBlue,
    '--sticky-theme': stickyTheme,
    '--sticky-ink': stickyInk,
    '--info': info,
    '--info-ink': infoInk,
    '--lcd': lcd,
    '--lcd-ink': lcdInk,
    '--shelf': shelf,
    '--shelf-dark': shelfDark,
    '--pill-bg': pillBg,
    '--pill-ink': pillInk,
    '--radio': radio,
    '--radio-dark': radioDark,
    '--clip': clip,
    '--tape': tape,
  };
}
