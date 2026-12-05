import { CustomColorScheme, PetId, Settings, ThemeId } from '../store/schema';
import { buildCustomVars, luminance } from './palette';

export interface Theme {
  id: ThemeId; name: string; blurb: string; pet: PetId; dark: boolean;
  pattern: 'pegboard' | 'cork' | 'grid' | 'dots' | 'felt' | 'blueprint' | 'crt';
  v: Record<string, string>;
}

const NOISE = (a = 0.18) => `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${a} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;
export const PAPER_NOISE = NOISE(0.1);

const FONT_UI = "'DM Sans','Inter','Segoe UI',system-ui,sans-serif";
const FONT_HAND = "'Caveat','Patrick Hand','Comic Relief','Segoe Print',cursive";
const FONT_MONO = "'DM Mono','Anonymous Pro','Consolas',monospace";

function base(over: Record<string, string>): Record<string, string> {
  return {
    '--font-ui': FONT_UI, '--font-hand': FONT_HAND, '--font-mono': FONT_MONO,
    '--radius': '10px', '--stroke': '2.5px',
    '--sticky-ink': '#2B2118', '--shadow-a': '.9', ...over,
  };
}

export const THEMES: Theme[] = [
  {
    id: 'sunny', name: 'Sunny Retro Pegboard', blurb: 'Pegboard mustard, radio terakota', pet: 'calico', dark: false, pattern: 'pegboard',
    v: base({
      '--board': '#E8A317', '--board-hole': '#B97C0A', '--board-hole-hi': '#F4C04F', '--on-board': '#2B2118',
      '--line': '#2B2118', '--text': '#2B2118', '--text-soft': '#6B5A45', '--paper': '#FFF4DC', '--paper-2': '#F7E7C0',
      '--head': '#B8361F', '--accent': '#D2452B', '--accent-ink': '#FFFFFF', '--accent-dark': '#9E2E1A',
      '--sticky-yellow': '#F7E27A', '--sticky-pink': '#F4B6C8', '--sticky-sage': '#B9D8B0', '--sticky-blue': '#A9D3EE', '--sticky-theme': '#FFC9A0',
      '--info': '#8EC5E8', '--info-ink': '#1B3A52', '--lcd': '#D9D6B8', '--lcd-ink': '#2A2A1E',
      '--shelf': '#C28A4A', '--shelf-dark': '#8E5F2C', '--pill-bg': '#1E1710', '--pill-ink': '#FFE9A8',
      '--radio': '#D2452B', '--radio-dark': '#A4331E', '--tape': 'rgba(255,255,255,.55)', '--clip': '#2B2118',
      '--font-display': "'Fraunces','Bitter','Gelasio',Georgia,serif", '--display-style': 'italic', '--display-weight': '800',
    }),
  },
  {
    id: 'midnight', name: 'Midnight Lo-Fi Desk', blurb: 'Navy-charcoal, cahaya lampu hangat', pet: 'owl', dark: true, pattern: 'pegboard',
    v: base({
      '--board': '#222842', '--board-hole': '#141830', '--board-hole-hi': '#3B4468', '--on-board': '#F6E3B0',
      '--line': '#0C0F1E', '--text': '#241F2E', '--text-soft': '#5E566B', '--paper': '#EADFC6', '--paper-2': '#DCCFB0',
      '--head': '#8A5600', '--accent': '#FFC24B', '--accent-ink': '#2A2013', '--accent-dark': '#C88E1D',
      '--sticky-yellow': '#F2D977', '--sticky-pink': '#E8A9BE', '--sticky-sage': '#A8CBA2', '--sticky-blue': '#9CC1E4', '--sticky-theme': '#C7B3F0',
      '--info': '#7FA6D6', '--info-ink': '#10213A', '--lcd': '#FFD98A', '--lcd-ink': '#2A1C06',
      '--shelf': '#4B3A33', '--shelf-dark': '#2E221E', '--pill-bg': '#0C0F1E', '--pill-ink': '#FFD98A',
      '--radio': '#3C4A86', '--radio-dark': '#262F5C', '--tape': 'rgba(255,224,150,.45)', '--clip': '#FFC24B',
      '--font-display': "'DM Serif Display','Gelasio',Georgia,serif", '--display-style': 'normal', '--display-weight': '400',
    }),
  },
  {
    id: 'matcha', name: 'Matcha & Corkboard', blurb: 'Papan gabus, kertas kraft, hijau matcha', pet: 'capy', dark: false, pattern: 'cork',
    v: base({
      '--board': '#C99B66', '--board-hole': '#A97B48', '--board-hole-hi': '#E0B98A', '--on-board': '#2F2A1E',
      '--line': '#3A2F1F', '--text': '#2F2A1E', '--text-soft': '#6A5F49', '--paper': '#F5EFDD', '--paper-2': '#E9DDB8',
      '--head': '#3F6B22', '--accent': '#4F7F2E', '--accent-ink': '#FFFFFF', '--accent-dark': '#365A1D',
      '--sticky-yellow': '#EBDD8A', '--sticky-pink': '#EDB7B0', '--sticky-sage': '#B5D3A0', '--sticky-blue': '#B2D2D8', '--sticky-theme': '#D9C29A',
      '--info': '#A4CDA0', '--info-ink': '#17361B', '--lcd': '#DCE5C0', '--lcd-ink': '#243018',
      '--shelf': '#8B6A43', '--shelf-dark': '#5E4429', '--pill-bg': '#2C3A1F', '--pill-ink': '#E4F2C0',
      '--radio': '#4F7F2E', '--radio-dark': '#365A1D', '--tape': 'rgba(210,190,140,.7)', '--clip': '#4A3A24',
      '--font-display': "'Young Serif','Bitter','Gelasio',Georgia,serif", '--display-style': 'normal', '--display-weight': '700',
    }),
  },
  {
    id: 'y2k', name: 'Y2K Pastel OS', blurb: 'Grid lavender, jendela 90an', pet: 'axo', dark: false, pattern: 'grid',
    v: base({
      '--board': '#DCD0F7', '--board-hole': '#BBA9EC', '--board-hole-hi': '#EFE8FF', '--on-board': '#34285F',
      '--line': '#34285F', '--text': '#34285F', '--text-soft': '#6D5FA0', '--paper': '#FFFAFF', '--paper-2': '#F1E8FF',
      '--head': '#B01F6C', '--accent': '#D42A80', '--accent-ink': '#FFFFFF', '--accent-dark': '#A01A60',
      '--sticky-yellow': '#FFF1A3', '--sticky-pink': '#FFC2E0', '--sticky-sage': '#BDF0D8', '--sticky-blue': '#BFE3FF', '--sticky-theme': '#E0C8FF',
      '--info': '#9ED4FF', '--info-ink': '#142E52', '--lcd': '#CFF5FF', '--lcd-ink': '#14304A',
      '--shelf': '#B8A5F0', '--shelf-dark': '#8A74D6', '--pill-bg': '#34285F', '--pill-ink': '#FFE3F4',
      '--radio': '#D42A80', '--radio-dark': '#A01A60', '--tape': 'rgba(255,255,255,.65)', '--clip': '#34285F',
      '--radius': '4px',
      '--font-display': "'Pixelify Sans','Silkscreen','Anonymous Pro',monospace", '--display-style': 'normal', '--display-weight': '700',
    }),
  },
  {
    id: 'stationery', name: 'Japanese Stationery', blurb: 'Kertas jurnal titik, merah hanko', pet: 'shiba', dark: false, pattern: 'dots',
    v: base({
      '--board': '#F4ECDA', '--board-hole': '#CDBF9F', '--board-hole-hi': '#FFFFFF', '--on-board': '#2D2A2A',
      '--line': '#2D2A2A', '--text': '#2D2A2A', '--text-soft': '#6A6460', '--paper': '#FFFDF6', '--paper-2': '#F3EBD8',
      '--head': '#B02A21', '--accent': '#C8372D', '--accent-ink': '#FFF8F0', '--accent-dark': '#9A241C',
      '--sticky-yellow': '#FBE9A6', '--sticky-pink': '#F6CCD0', '--sticky-sage': '#CBE0C4', '--sticky-blue': '#C9DCEB', '--sticky-theme': '#E9D6F0',
      '--info': '#CFE0EE', '--info-ink': '#1E3347', '--lcd': '#ECE7D3', '--lcd-ink': '#2A2A24',
      '--shelf': '#D9C7A0', '--shelf-dark': '#B49F72', '--pill-bg': '#2D2A2A', '--pill-ink': '#F8EEDB',
      '--radio': '#C8372D', '--radio-dark': '#9A241C', '--tape': 'rgba(200,55,45,.28)', '--clip': '#2D2A2A',
      '--radius': '14px', '--stroke': '2px',
      '--font-display': "'Zen Maru Gothic','DM Sans',system-ui,sans-serif", '--display-style': 'normal', '--display-weight': '700',
    }),
  },
  {
    id: 'library', name: 'Warm Library', blurb: 'Flanel hijau tua, kuningan, walnut', pet: 'fox', dark: true, pattern: 'felt',
    v: base({
      '--board': '#2F4A3A', '--board-hole': '#223629', '--board-hole-hi': '#4B6C56', '--on-board': '#F0E1BE',
      '--line': '#1A120B', '--text': '#2A1D12', '--text-soft': '#6A543C', '--paper': '#F3E7CF', '--paper-2': '#E6D5B0',
      '--head': '#7A5516', '--accent': '#B8893A', '--accent-ink': '#1F1405', '--accent-dark': '#85601F',
      '--sticky-yellow': '#EBD88E', '--sticky-pink': '#E5B4A8', '--sticky-sage': '#B7CFA6', '--sticky-blue': '#A9C5D2', '--sticky-theme': '#D8B88A',
      '--info': '#9DBBC4', '--info-ink': '#102830', '--lcd': '#E8D9A6', '--lcd-ink': '#2A200C',
      '--shelf': '#6B4529', '--shelf-dark': '#432A16', '--pill-bg': '#1A120B', '--pill-ink': '#EBD28E',
      '--radio': '#7A4B2A', '--radio-dark': '#4E2F19', '--tape': 'rgba(184,137,58,.5)', '--clip': '#B8893A',
      '--font-display': "'Playfair Display','Gelasio',Georgia,serif", '--display-style': 'italic', '--display-weight': '700',
    }),
  },
  {
    id: 'blueprint', name: 'Architect Blueprint', blurb: 'Grid kobalt, kertas kalkir, kuning teknis', pet: 'origami', dark: true, pattern: 'blueprint',
    v: base({
      '--board': '#1D4B99', '--board-hole': '#5C85CF', '--board-hole-hi': '#8DB0F0', '--on-board': '#EAF2FF',
      '--line': '#0A2455', '--text': '#0E2A5E', '--text-soft': '#3F5F98', '--paper': '#EAF2FF', '--paper-2': '#D4E3FA',
      '--head': '#1D4B99', '--accent': '#FFE14D', '--accent-ink': '#1A2A00', '--accent-dark': '#C7AD10',
      '--sticky-yellow': '#FFF0A0', '--sticky-pink': '#FFC9D6', '--sticky-sage': '#C6EBD0', '--sticky-blue': '#C9DFFF', '--sticky-theme': '#FFFFFF',
      '--info': '#9CC0F5', '--info-ink': '#0B2250', '--lcd': '#DCEBFF', '--lcd-ink': '#0C2250',
      '--shelf': '#2C62BA', '--shelf-dark': '#17407F', '--pill-bg': '#0A2455', '--pill-ink': '#FFE14D',
      '--radio': '#F2F6FF', '--radio-dark': '#C0D0EE', '--tape': 'rgba(255,225,77,.5)', '--clip': '#0A2455',
      '--radius': '3px', '--stroke': '2px',
      '--font-display': "'Space Grotesk','DM Sans',system-ui,sans-serif", '--display-style': 'normal', '--display-weight': '700',
      '--font-mono': "'IBM Plex Mono','DM Mono','Anonymous Pro',monospace",
    }),
  },
  {
    id: 'crt', name: 'Retro CRT / Cyber', blurb: 'Dot-matrix hitam, fosfor hijau dan amber', pet: 'crtbot', dark: true, pattern: 'crt',
    v: base({
      '--board': '#0B120D', '--board-hole': '#16241A', '--board-hole-hi': '#1F3626', '--on-board': '#7DFF9B',
      '--line': '#2FBF5C', '--text': '#8CFFA6', '--text-soft': '#4FB070', '--paper': '#0F1A12', '--paper-2': '#142318',
      '--head': '#FFB000', '--accent': '#FFB000', '--accent-ink': '#1A1100', '--accent-dark': '#B87D00',
      '--sticky-yellow': '#2A2A0C', '--sticky-pink': '#2B1424', '--sticky-sage': '#10281A', '--sticky-blue': '#0F2430', '--sticky-theme': '#2D2008',
      '--sticky-ink': '#8CFFA6',
      '--info': '#0E2A22', '--info-ink': '#7DFFC8', '--lcd': '#06100A', '--lcd-ink': '#7DFF9B',
      '--shelf': '#1B2A1F', '--shelf-dark': '#0E1710', '--pill-bg': '#06100A', '--pill-ink': '#FFB000',
      '--radio': '#16241A', '--radio-dark': '#0B140E', '--tape': 'rgba(125,255,155,.25)', '--clip': '#FFB000',
      '--radius': '2px', '--stroke': '2px', '--shadow-a': '0',
      '--font-display': "'VT323','Anonymous Pro',monospace", '--display-style': 'normal', '--display-weight': '400',
      '--font-ui': "'Anonymous Pro','DM Mono',Consolas,monospace", '--font-hand': "'Anonymous Pro','DM Mono',monospace",
    }),
  },
];

export const THEME_BY_ID: Record<ThemeId, Theme> = Object.fromEntries(THEMES.map((t) => [t.id, t])) as Record<ThemeId, Theme>;

function boardCss(t: Theme): { image: string; size: string } {
  const u = 'var(--u,1)';
  switch (t.pattern) {
    case 'pegboard':
      return {
        image: `radial-gradient(circle at 50% 50%, var(--board-hole) 0 calc(3.4px*${u}), transparent calc(3.9px*${u})), radial-gradient(circle at 50% 50%, var(--board-hole-hi) 0 calc(3.9px*${u}), transparent calc(4.4px*${u}))`,
        size: `calc(34px*${u}) calc(34px*${u}), calc(34px*${u}) calc(34px*${u})`,
      };
    case 'cork': return { image: `${NOISE(0.5)}, radial-gradient(circle at 30% 20%, var(--board-hole-hi) 0 1px, transparent 2px)`, size: '220px 220px, 29px 31px' };
    case 'grid': return { image: 'linear-gradient(var(--board-hole) 1.5px, transparent 1.5px), linear-gradient(90deg, var(--board-hole) 1.5px, transparent 1.5px)', size: `calc(36px*${u}) calc(36px*${u})` };
    case 'dots': return { image: 'radial-gradient(circle, var(--board-hole) 0 1.6px, transparent 2px)', size: `calc(26px*${u}) calc(26px*${u})` };
    case 'felt': return { image: `${NOISE(0.45)}, linear-gradient(180deg, rgba(255,255,255,.04), transparent 40%)`, size: '220px 220px, 100% 100%' };
    case 'blueprint': return {
      image: 'linear-gradient(var(--board-hole) 1px, transparent 1px), linear-gradient(90deg, var(--board-hole) 1px, transparent 1px), linear-gradient(rgba(255,255,255,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.12) 1px, transparent 1px)',
      size: `calc(120px*${u}) calc(120px*${u}), calc(120px*${u}) calc(120px*${u}), calc(24px*${u}) calc(24px*${u}), calc(24px*${u}) calc(24px*${u})`,
    };
    case 'crt': return {
      image: 'radial-gradient(ellipse at 50% 45%, rgba(40,120,60,.18), transparent 70%), repeating-linear-gradient(0deg, rgba(125,255,155,.05) 0 1px, transparent 1px 3px), radial-gradient(circle, var(--board-hole) 0 1px, transparent 1.4px)',
      size: `100% 100%, 100% 3px, calc(18px*${u}) calc(18px*${u})`,
    };
  }
}

let currentSig: string | null = null;
export function applyTheme(id: ThemeId, animate = true, custom?: CustomColorScheme | null): void {
  const t = THEME_BY_ID[id] ?? THEMES[0];
  const sig = `${t.id}:${custom?.enabled ? JSON.stringify(custom) : 'default'}`;
  if (currentSig === sig) return;
  const run = () => {
    const r = document.documentElement;
    for (const [k, v] of Object.entries(t.v)) r.style.setProperty(k, v);
    if (custom?.enabled) {
      const over = buildCustomVars(custom);
      for (const [k, v] of Object.entries(over)) r.style.setProperty(k, v);
    }
    const b = boardCss(t);
    r.style.setProperty('--board-image', b.image);
    r.style.setProperty('--board-size', b.size);
    r.style.setProperty('--paper-noise', PAPER_NOISE);
    r.dataset.theme = t.id;
    r.dataset.dark = (custom?.enabled ? luminance(custom.board) < 0.28 : t.dark) ? '1' : '0';
  };
  const first = currentSig === null;
  currentSig = sig;
  const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
  if (animate && !first && vt && document.documentElement.dataset.motion !== 'reduced') vt.call(document, run);
  else run();
}

/** Tema yang aktif sekarang (memperhitungkan auto-dark berdasarkan jam). */
export function effectiveTheme(s: Settings, hour: number): ThemeId {
  const a = s.autoDark;
  if (!a.on) return s.theme;
  const night = a.from > a.to ? hour >= a.from || hour < a.to : hour >= a.from && hour < a.to;
  return night ? a.theme : s.theme;
}
