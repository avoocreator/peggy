/**
 * Spring physics -> CSS `linear()` easing.
 * Spring dihitung analitik (mass = 1) lalu disampel jadi kurva `linear()`,
 * sehingga transisi CSS biasa (transform/opacity) bergerak seperti pegas
 * sepenuhnya di compositor, tanpa library animasi.
 */
export interface SpringOpts { stiffness: number; damping: number; precision?: number }

export function springCurve({ stiffness: k, damping: c, precision = 0.002 }: SpringOpts): { easing: string; duration: number } {
  const w0 = Math.sqrt(k);
  const zeta = c / (2 * Math.sqrt(k));
  const pos = (t: number): number => {
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta * w0 / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  };
  // cari waktu settle
  let settle = 0.05;
  for (let t = 0; t < 5; t += 0.005) {
    if (Math.abs(1 - pos(t)) > precision) settle = t;
  }
  settle = Math.min(settle + 0.02, 3);
  const n = Math.max(24, Math.ceil(settle * 60));
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const v = pos((i / n) * settle);
    pts.push((i === n ? 1 : v).toFixed(4).replace(/0+$/, '').replace(/\.$/, ''));
  }
  return { easing: `linear(${pts.join(', ')})`, duration: Math.round(settle * 1000) };
}

export const SPRINGS = {
  snappy: { stiffness: 520, damping: 34 },   // tombol, hover
  soft: { stiffness: 220, damping: 26 },     // panel, pop-up
  bouncy: { stiffness: 380, damping: 15 },   // sticky jatuh, centang
  floaty: { stiffness: 120, damping: 14 },   // goyang polaroid
} as const;

/** Pasang variabel CSS --spring-*, --spring-*-ms ke :root */
export function installSprings(): void {
  const root = document.documentElement;
  (Object.keys(SPRINGS) as (keyof typeof SPRINGS)[]).forEach((name) => {
    const { easing, duration } = springCurve(SPRINGS[name]);
    root.style.setProperty(`--spring-${name}`, easing);
    root.style.setProperty(`--spring-${name}-ms`, `${duration}ms`);
  });
}
