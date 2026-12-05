import { AppData, LedgerEntry } from './schema';
import { dateKey } from '../lib/date';
import { nid } from '../lib/ids';

/** Aturan Koin Fokus. Tidak ada hukuman: koin tidak pernah berkurang karena melewatkan hari. */
export const COIN_RULES = {
  pomodoro: { amount: 10, dailyCap: 4 },
  todo: { amount: 2, dailyCap: 5, minChars: 3, minMs: 30_000 },
  journal: { amount: 5, dailyCap: 1 },
  habit: { amount: 3, dailyCap: 1 },
} as const;

export const coinBalance = (d: AppData): number => d.economy.ledger.reduce((s, e) => s + e.amount, 0);

export function countToday(d: AppData, source: LedgerEntry['source'], day = dateKey()): number {
  return d.economy.ledger.filter((e) => e.source === source && e.date === day && e.amount > 0).length;
}

/** Hasil: data baru + entri (null bila tidak memenuhi aturan). */
export function award(d: AppData, source: 'pomodoro' | 'todo' | 'journal' | 'habit', ref: string, day = dateKey()): { data: AppData; entry: LedgerEntry | null } {
  const rule = COIN_RULES[source];
  if (d.economy.ledger.some((e) => e.ref === ref && e.source === source)) return { data: d, entry: null }; // satu kali per ref
  if (countToday(d, source, day) >= rule.dailyCap) return { data: d, entry: null };
  const entry: LedgerEntry = { id: nid('c'), date: day, source, amount: rule.amount, ref };
  return { data: { ...d, economy: { ...d.economy, ledger: [...d.economy.ledger, entry] } }, entry };
}

/** Tarik kembali koin (mis. centang dibatalkan). */
export function revoke(d: AppData, ref: string): AppData {
  if (!d.economy.ledger.some((e) => e.ref === ref && e.amount > 0)) return d;
  return { ...d, economy: { ...d.economy, ledger: d.economy.ledger.filter((e) => !(e.ref === ref && e.amount > 0)) } };
}

export function spend(d: AppData, id: string, price: number): AppData | null {
  if (coinBalance(d) < price || d.economy.unlocked.includes(id)) return null;
  const entry: LedgerEntry = { id: nid('c'), date: dateKey(), source: 'spend', amount: -price, ref: id };
  return { ...d, economy: { ...d.economy, ledger: [...d.economy.ledger, entry], unlocked: [...d.economy.unlocked, id] } };
}

export function todoQualifies(text: string, createdAt: number, doneAt: number): boolean {
  const r = COIN_RULES.todo;
  return text.trim().length >= r.minChars && doneAt - createdAt >= r.minMs;
}

export interface CatalogItem { id: string; kind: 'acc' | 'shelf' | 'clip'; slot?: 'head' | 'eyes' | 'neck'; name: string; price: number }
export const CATALOG: CatalogItem[] = [
  { id: 'acc:flower', kind: 'acc', slot: 'head', name: 'Bunga', price: 0 },
  { id: 'acc:beanie', kind: 'acc', slot: 'head', name: 'Kupluk', price: 15 },
  { id: 'acc:party', kind: 'acc', slot: 'head', name: 'Topi pesta', price: 20 },
  { id: 'acc:crown', kind: 'acc', slot: 'head', name: 'Mahkota', price: 60 },
  { id: 'acc:headphones', kind: 'acc', slot: 'head', name: 'Headphone', price: 35 },
  { id: 'acc:glasses', kind: 'acc', slot: 'eyes', name: 'Kacamata bulat', price: 25 },
  { id: 'acc:sunglasses', kind: 'acc', slot: 'eyes', name: 'Kacamata hitam', price: 30 },
  { id: 'acc:scarf', kind: 'acc', slot: 'neck', name: 'Syal', price: 25 },
  { id: 'acc:bowtie', kind: 'acc', slot: 'neck', name: 'Dasi kupu-kupu', price: 20 },
  { id: 'shelf:cactus', kind: 'shelf', name: 'Kaktus mungil', price: 20 },
  { id: 'shelf:lamp', kind: 'shelf', name: 'Lampu meja', price: 40 },
  { id: 'shelf:frame', kind: 'shelf', name: 'Bingkai foto', price: 30 },
  { id: 'shelf:teapot', kind: 'shelf', name: 'Teko teh', price: 35 },
  { id: 'shelf:trophy', kind: 'shelf', name: 'Piala kecil', price: 50 },
  { id: 'clip:heart', kind: 'clip', name: 'Klip hati', price: 25 },
  { id: 'clip:pin', kind: 'clip', name: 'Paku payung', price: 15 },
  { id: 'clip:bulldog', kind: 'clip', name: 'Klip hitam', price: 20 },
  { id: 'clip:star', kind: 'clip', name: 'Pin bintang', price: 30 },
];
