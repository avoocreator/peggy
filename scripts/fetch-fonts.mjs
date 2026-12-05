// Opsional: unduh font (Fontsource, lisensi OFL) ke public/fonts dan tulis extra.css.
// Jalankan: npm run fonts  (butuh internet). Tanpa ini, font bawaan di public/fonts tetap dipakai.
import { mkdir, writeFile } from 'node:fs/promises';
const FONTS = [
  ['fraunces', 'Fraunces', [600, 700]],
  ['nunito', 'Nunito', [500, 700]],
  ['caveat', 'Caveat', [600]],
  ['jetbrains-mono', 'JetBrains Mono', [500]],
];
await mkdir('public/fonts', { recursive: true });
let css = '/* dibuat oleh scripts/fetch-fonts.mjs */\n';
for (const [id, family, weights] of FONTS) {
  for (const w of weights) {
    const file = `${id}-latin-${w}-normal.woff2`;
    const url = `https://cdn.jsdelivr.net/npm/@fontsource/${id}/files/${file}`;
    const res = await fetch(url);
    if (!res.ok) { console.warn('lewati', file, res.status); continue; }
    await writeFile(`public/fonts/${file}`, Buffer.from(await res.arrayBuffer()));
    css += `@font-face{font-family:'${family}';font-weight:${w};font-display:swap;src:url('/fonts/${file}') format('woff2');}\n`;
    console.log('ok', file);
  }
}
await writeFile('public/fonts/extra.css', css);
