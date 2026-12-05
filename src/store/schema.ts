export const SCHEMA_VERSION = 3;

export type ThemeId = 'sunny' | 'midnight' | 'matcha' | 'y2k' | 'stationery' | 'library' | 'blueprint' | 'crt';
export type PetId = 'calico' | 'owl' | 'capy' | 'axo' | 'shiba' | 'fox' | 'origami' | 'crtbot';
export type Priority = 0 | 1 | 2;
export type TimerMode = 'focus' | 'break' | 'long';
export type PhotoFrameStyle = 'polaroid' | 'none' | 'classic' | 'washi' | 'pushpin' | 'wood' | 'film';

export interface CustomColorScheme {
  enabled: boolean;
  palette: string[];
  variant: number;
  board: string;
  paper: string;
  accent: string;
  text: string;
  stickyYellow: string;
  stickyPink: string;
  stickySage: string;
  stickyBlue: string;
}

export interface Todo {
  id: string; text: string; done: boolean; priority: Priority;
  createdAt: number; doneAt: number | null;
  carriedFrom: string | null;   // tanggal asal bila carry-over
  movedTo: string | null;       // sudah dipindah ke hari ini (agar tepat sekali)
  coinRef: string | null;
}
export interface Sticky { board?: string; id: string; text: string; color: string; x: number; y: number; w: number; h: number; rotation: number; z: number }
export interface Pin { board?: string; id: string; path: string; label: string; kind: 'file' | 'folder'; ext: string; clip: string; x: number; y: number }
export interface FocusSession { id: string; startedAt: number; minutes: number; completed: boolean }
export interface JournalEntry { mood: number; gratitude: [string, string, string]; text: string; updatedAt: number; coinRef: string | null }
export interface PolaroidSlot { id: string; file: string | null; caption: string; frame?: PhotoFrameStyle }
export interface LedgerEntry { id: string; date: string; source: 'pomodoro' | 'todo' | 'journal' | 'habit' | 'spend'; amount: number; ref: string }

export type WidgetType = 'shelf' | 'polaroids' | 'date' | 'clock' | 'todo' | 'calendar' | 'radio' | 'windowRoom' | 'brand' | 'progress' | 'journal' | 'pet' | 'status'
  | 'habit' | 'countdown' | 'links' | 'doodle' | 'kanban' | 'stopwatch' | 'worldclock' | 'calculator'
  | 'nowplaying' | 'sysmon' | 'clipboard' | 'quicktoggles';
/** Satu widget di papan. x,y dalam piksel panggung (1600x900); s = skala; z = urutan tumpukan. */
export interface WidgetInst { id: string; type: WidgetType; x: number; y: number; s: number; z: number; title?: string; tint?: string; locked?: boolean }
export interface BoardInfo { id: string; name: string; widgets: WidgetInst[] }
export interface DockApp { id: string; path: string; label: string }

export interface Settings {
  theme: ThemeId;
  customScheme: CustomColorScheme | null;
  autoDark: { on: boolean; theme: ThemeId; from: number; to: number };
  shortcuts: { board: string; capture: string };
  sfxVol: number; ambVol: number; muted: boolean;
  monitor: number;
  uiScale: number;
  dockScale: number;
  hiddenApps: string[];
  carryOver: boolean;
  reduceMotion: 'system' | 'on' | 'off';
  lowPower: boolean;
  clipStyle: string;
  notifications: boolean;
  autostart: boolean;
  location: { name: string; lat: number; lon: number } | null;
  onboarded: boolean;
  captureDest: 'sticky' | 'todo' | 'journal';
  editLayout: boolean;
  hideTaskbar: boolean;
}

export interface FocusState {
  settings: { focusMin: number; breakMin: number; longMin: number; autoNext: boolean; ambient: string; minMinutes: number; cyclesBeforeLong: number };
  timer: { mode: TimerMode; running: boolean; endAt: number | null; remainingMs: number; startedAt: number | null; cycle: number };
  sessions: FocusSession[];
}

export interface AppData {
  schemaVersion: number;
  settings: Settings;
  todos: { byDate: Record<string, Todo[]> };
  stickies: Sticky[];
  pins: Pin[];
  focus: FocusState;
  journal: { byDate: Record<string, JournalEntry> };
  polaroids: PolaroidSlot[];
  calendar: { icalUrl: string; lastSyncAt: number | null; error: string | null };
  pet: { locked: boolean; lockedId: PetId; equipped: { head: string | null; eyes: string | null; neck: string | null } };
  economy: { ledger: LedgerEntry[]; unlocked: string[]; shelf: string[] };
  layout: Record<string, { x: number; y: number }>;   // lama (v1), hanya dipakai migrasi
  widgets: WidgetInst[];          // widget papan yang AKTIF (boards[i].widgets disinkronkan saat pindah papan)
  boards: BoardInfo[];
  board: string;                  // id papan aktif
  wdata: Record<string, unknown>; // data per-widget (habit, countdown, dst.), kunci = id widget
  dock: { apps: DockApp[] };
}

export const DEFAULT_SHORTCUTS = { board: 'Alt+D', capture: 'Alt+Shift+D' };

export function defaultData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      theme: 'sunny',
      customScheme: null,
      autoDark: { on: false, theme: 'midnight', from: 19, to: 6 },
      shortcuts: { ...DEFAULT_SHORTCUTS },
      sfxVol: 0.8, ambVol: 0.5, muted: false,
      monitor: 0, uiScale: 1, dockScale: 1, hiddenApps: [], carryOver: true,
      reduceMotion: 'system', lowPower: false,
      clipStyle: 'tape', notifications: true, autostart: false,
      location: null, onboarded: false, captureDest: 'sticky', editLayout: false, hideTaskbar: true,
    },
    todos: { byDate: {} },
    stickies: [],
    pins: [],
    focus: {
      settings: { focusMin: 25, breakMin: 5, longMin: 15, autoNext: true, ambient: 'rain', minMinutes: 10, cyclesBeforeLong: 4 },
      timer: { mode: 'focus', running: false, endAt: null, remainingMs: 25 * 60000, startedAt: null, cycle: 0 },
      sessions: [],
    },
    journal: { byDate: {} },
    polaroids: [0, 1, 2, 3].map((i) => ({ id: 'pl' + i, file: null, caption: '', frame: 'polaroid' })),
    calendar: { icalUrl: '', lastSyncAt: null, error: null },
    pet: { locked: false, lockedId: 'calico', equipped: { head: null, eyes: null, neck: null } },
    economy: { ledger: [], unlocked: ['acc:flower'], shelf: [] },
    layout: {},
    widgets: [],
    boards: [{ id: 'main', name: 'Papan 1', widgets: [] }],
    board: 'main',
    wdata: {},
    dock: { apps: [] },
  };
}

/** Posisi bawaan widget (persen dari panggung 1600x900). */
export const STAGE = { w: 1600, h: 900 };
/** Ukuran dasar tiap tipe widget (px panggung). */
export const WIDGET_SIZE: Record<WidgetType, { w: number; h: number }> = {
  shelf: { w: 420, h: 140 }, polaroids: { w: 440, h: 225 }, date: { w: 180, h: 40 }, clock: { w: 84, h: 40 },
  todo: { w: 330, h: 470 }, calendar: { w: 320, h: 650 }, radio: { w: 270, h: 285 }, windowRoom: { w: 170, h: 290 },
  brand: { w: 220, h: 280 }, progress: { w: 320, h: 130 }, journal: { w: 84, h: 104 }, pet: { w: 0, h: 0 },
  status: { w: 330, h: 128 },
  habit: { w: 310, h: 250 }, countdown: { w: 260, h: 230 }, links: { w: 520, h: 128 }, doodle: { w: 320, h: 270 },
  kanban: { w: 500, h: 310 }, stopwatch: { w: 230, h: 190 }, worldclock: { w: 260, h: 200 }, calculator: { w: 230, h: 320 },
  nowplaying: { w: 310, h: 170 }, sysmon: { w: 310, h: 170 }, clipboard: { w: 330, h: 270 }, quicktoggles: { w: 340, h: 128 },
};
/** Tata letak v1 (persen). Dipakai hanya untuk memigrasi pengguna lama. */
export const DEFAULT_LAYOUT: Record<string, { x: number; y: number; w: number; h: number }> = {
  shelf: { x: 2.5, y: 2.7, w: 420, h: 140 },
  polaroids: { x: 30.6, y: 2.2, w: 440, h: 225 },
  datePill: { x: 60.3, y: 3.2, w: 180, h: 40 },
  clockPill: { x: 72.2, y: 3.2, w: 84, h: 40 },
  todo: { x: 2.5, y: 20.6, w: 330, h: 470 },
  calendar: { x: 78.1, y: 2.7, w: 320, h: 650 },
  radio: { x: 26.8, y: 62.4, w: 270, h: 285 },
  windowRoom: { x: 45.6, y: 57.8, w: 170, h: 290 },
  brand: { x: 58.2, y: 60.5, w: 220, h: 280 },
  progress: { x: 78.1, y: 78.5, w: 320, h: 130 },
  journalBook: { x: 72.6, y: 73.5, w: 84, h: 104 },
};
