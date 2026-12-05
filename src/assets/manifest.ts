// Peta nama -> URL aset (diselesaikan Vite saat build).
const sfx = import.meta.glob('./sfx/*.ogg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const ambient = import.meta.glob('./ambient/*.ogg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const sheets = import.meta.glob('./sprites/*/sheet.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const accs = import.meta.glob('./sprites/*/acc-*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const metas = import.meta.glob('./sprites/*/meta.json', { import: 'default', eager: true }) as Record<string, unknown>;

const base = (p: string) => p.split('/').pop()!.replace(/\.[^.]+$/, '');
const parent = (p: string) => p.split('/').slice(-2, -1)[0];

export const SFX_URLS: Record<string, string> = Object.fromEntries(Object.entries(sfx).map(([p, u]) => [base(p), u]));
export const AMBIENT_URLS: Record<string, string> = Object.fromEntries(Object.entries(ambient).map(([p, u]) => [base(p), u]));
export const SHEET_URLS: Record<string, string> = Object.fromEntries(Object.entries(sheets).map(([p, u]) => [parent(p), u]));
export const ACC_URLS: Record<string, string> = Object.fromEntries(Object.entries(accs).map(([p, u]) => [`${parent(p)}/${base(p).replace('acc-', '')}`, u]));
export const PET_META: Record<string, PetMeta> = Object.fromEntries(Object.entries(metas).map(([p, m]) => [parent(p), m as PetMeta]));

export interface PetMeta {
  id: string; name: string; size: number;
  anims: Record<string, { row: number; frames: number; fps: number }>;
  headDy: Record<string, number[]>;
  accessories: string[];
}
