import { invoke, isTauri, emit } from './tauri';

export interface ShortcutResult { board: string | null; capture: string | null } // null = sukses, selain itu pesan error

function act(which: 'board' | 'capture') {
  if (which === 'board') { if (isTauri) invoke('toggle_board'); else emit('board:toggle'); }
  else { if (isTauri) invoke('show_capture'); else emit('capture:open'); }
}

let browserHandler: ((e: KeyboardEvent) => void) | null = null;

/** Daftarkan ulang shortcut global. Gagal (bentrok) mengembalikan pesan, tanpa melempar. */
export async function registerShortcuts(s: { board: string; capture: string }): Promise<ShortcutResult> {
  const res: ShortcutResult = { board: null, capture: null };
  if (!isTauri) {
    if (browserHandler) window.removeEventListener('keydown', browserHandler);
    browserHandler = (e) => {
      const c = comboFromEvent(e); if (!c) return;
      if (c === s.board) { e.preventDefault(); act('board'); } else if (c === s.capture) { e.preventDefault(); act('capture'); }
    };
    window.addEventListener('keydown', browserHandler);
    return res;
  }
  const gs = await import('@tauri-apps/plugin-global-shortcut');
  try { await gs.unregisterAll(); } catch { /* belum ada */ }
  for (const k of ['board', 'capture'] as const) {
    try {
      if (k === 'capture' && s.capture === s.board) throw new Error('sama dengan shortcut papan');
      await gs.register(s[k], (ev) => { if (ev.state === 'Pressed') act(k); });
    } catch (e) { res[k] = String(e instanceof Error ? e.message : e); }
  }
  return res;
}

const KEYMAP = (code: string): string | null => {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^F\d{1,2}$/.test(code)) return code;
  const m: Record<string, string> = { Space: 'Space', Enter: 'Enter', Backquote: 'Backquote', Minus: 'Minus', Equal: 'Equal', Comma: 'Comma', Period: 'Period', Slash: 'Slash', Semicolon: 'Semicolon', Quote: 'Quote', BracketLeft: 'BracketLeft', BracketRight: 'BracketRight', Backslash: 'Backslash', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };
  return m[code] ?? null;
};
/** Susun string kombinasi ("Alt+Shift+D") dari event keyboard. Null bila belum valid. */
export function comboFromEvent(e: KeyboardEvent): string | null {
  const key = KEYMAP(e.code); if (!key) return null;
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl'); if (e.altKey) mods.push('Alt'); if (e.shiftKey) mods.push('Shift'); if (e.metaKey) mods.push('Super');
  if (!mods.length && !/^F\d/.test(key)) return null; // wajib ada modifier
  return [...mods, key].join('+');
}
