import { ReactNode } from 'react';
import { WidgetInst, WidgetType } from '../store/schema';
import { Shelf } from './shelf/Shelf';
import { Polaroids } from './polaroids/Polaroids';
import { DatePill, ClockPill } from './clock/Pills';
import { Todo } from './todo/Todo';
import { CalendarCard } from './calendar/CalendarCard';
import { FocusFM } from './focusfm/FocusFM';
import { WindowRoom } from './window-room/WindowRoom';
import { WeatherCard } from './weather/WeatherCard';
import { FolderPin } from './folder/FolderPin';
import { GitHubCard } from './github/GitHubCard';
import { SpotifyPlaylistCard } from './spotify/SpotifyPlaylistCard';
import { Brand } from './brand/Brand';
import { Progress } from './progress/Progress';
import { JournalBook } from './journal/Journal';
import { StatusTags } from './status/StatusTags';
import { HabitTracker } from './habit/Habit';
import { Countdown } from './countdown/Countdown';
import { Links } from './links/Links';
import { Doodle } from './doodle/Doodle';
import { Kanban } from './kanban/Kanban';
import { Stopwatch } from './stopwatch/Stopwatch';
import { WorldClock } from './worldclock/WorldClock';
import { Calculator } from './calculator/Calculator';
import { NowPlaying } from './nowplaying/NowPlaying';
import { SysMon } from './sysmon/SysMon';
import { ClipboardHistory } from './clipboard/ClipboardHistory';
import { QuickToggles } from './quicktoggles/QuickToggles';

export type Cat = 'kerja' | 'waktu' | 'dekor' | 'sistem' | 'fun';
export const CATS: { id: Cat | 'all'; name: string }[] = [{ id: 'all', name: 'Semua' }, { id: 'kerja', name: 'Kerja' }, { id: 'waktu', name: 'Waktu' }, { id: 'sistem', name: 'Sistem' }, { id: 'dekor', name: 'Dekor' }, { id: 'fun', name: 'Fun' }];

export interface CatalogItem { title: string; desc: string; cat: Cat; node?: (inst: WidgetInst) => ReactNode; single?: boolean; titled?: boolean }

export const CATALOG: Record<WidgetType, CatalogItem> = {
  todo: { title: 'To-do', desc: 'Daftar tugas hari ini, carry-over otomatis.', cat: 'kerja', node: () => <Todo /> },
  kanban: { title: 'Kanban', desc: 'Tiga kolom kartu: mau, jalan, beres.', cat: 'kerja', titled: true, node: (i) => <Kanban inst={i} /> },
  habit: { title: 'Kebiasaan', desc: 'Stempel harian + streak, beres semua dapat koin.', cat: 'kerja', titled: true, node: (i) => <HabitTracker inst={i} /> },
  links: { title: 'Tautan cepat', desc: 'Situs favorit tergantung di peg.', cat: 'kerja', titled: true, node: (i) => <Links inst={i} /> },
  folder: { title: 'Pin folder', desc: 'Pin folder ke papan dengan 6 pilihan model, klik untuk buka.', cat: 'kerja', node: (i) => <FolderPin inst={i} /> },
  github: { title: 'GitHub', desc: 'Graph kontribusi (3B/6B/1T), streak, 3 repo & 3 commit terbaru milikmu.', cat: 'kerja', node: (i) => <GitHubCard inst={i} /> },
  radio: { title: 'Fokus FM', desc: 'Timer pomodoro + suara ambient.', cat: 'waktu', node: () => <FocusFM /> },
  calendar: { title: 'Kalender', desc: 'Bulan + agenda Google Calendar.', cat: 'waktu', node: () => <CalendarCard /> },
  countdown: { title: 'Hitung mundur', desc: 'Berapa hari lagi menuju acara penting.', cat: 'waktu', titled: true, node: (i) => <Countdown inst={i} /> },
  stopwatch: { title: 'Stopwatch', desc: 'Pengukur waktu dengan putaran.', cat: 'waktu', titled: true, node: (i) => <Stopwatch inst={i} /> },
  worldclock: { title: 'Jam dunia', desc: 'Jam beberapa kota sekaligus.', cat: 'waktu', titled: true, node: (i) => <WorldClock inst={i} /> },
  date: { title: 'Tanggal', desc: 'Hari dan tanggal.', cat: 'waktu', node: () => <DatePill /> },
  clock: { title: 'Jam', desc: 'Jam digital.', cat: 'waktu', node: () => <ClockPill /> },
  status: { title: 'Status sistem', desc: 'Baterai, volume, dan wifi sebagai tag kertas.', cat: 'sistem', node: (i) => <StatusTags inst={i} /> },
  sysmon: { title: 'Monitor sistem', desc: 'CPU dan RAM sebagai jarum analog.', cat: 'sistem', node: (i) => <SysMon inst={i} /> },
  quicktoggles: { title: 'Tombol cepat', desc: 'Mode gelap, senyap, tangkap layar, kunci.', cat: 'sistem', node: (i) => <QuickToggles inst={i} /> },
  clipboard: { title: 'Riwayat clipboard', desc: 'Salinan terakhir, klik untuk salin lagi.', cat: 'sistem', titled: true, node: (i) => <ClipboardHistory inst={i} /> },
  nowplaying: { title: 'Sedang diputar', desc: 'Kaset dengan kontrol media (Spotify, browser, dll.).', cat: 'fun', node: (i) => <NowPlaying inst={i} /> },
  spotify: { title: 'Playlist Spotify', desc: 'Pin playlist Spotify publik lengkap dengan cover, daftar lagu, dan gelombang stereo.', cat: 'fun', node: (i) => <SpotifyPlaylistCard inst={i} /> },
  doodle: { title: 'Papan coret', desc: 'Kertas untuk menggambar, tersimpan.', cat: 'fun', titled: true, node: (i) => <Doodle inst={i} /> },
  calculator: { title: 'Kalkulator', desc: 'Hitung cepat.', cat: 'fun', node: (i) => <Calculator inst={i} /> },
  progress: { title: 'Progres', desc: 'Sesi fokus, menit, tugas selesai.', cat: 'kerja', node: () => <Progress /> },
  journal: { title: 'Jurnal', desc: 'Buku jurnal harian.', cat: 'kerja', node: () => <JournalBook /> },
  windowRoom: { title: 'Jendela', desc: 'Cuaca dan langit sesuai jam.', cat: 'dekor', node: () => <WindowRoom /> },
  weather: { title: 'Cuaca & suhu', desc: 'Suhu interaktif (°C/°F), kondisi langit, dan prakiraan 4 hari.', cat: 'dekor', titled: true, node: (i) => <WeatherCard inst={i} /> },
  polaroids: { title: 'Bingkai foto', desc: 'Satu bingkai foto dengan 7 pilihan gaya frame yang bisa dikustomisasi.', cat: 'dekor', node: (i) => <Polaroids inst={i} /> },
  shelf: { title: 'Rak', desc: 'Rak dekorasi kecil.', cat: 'dekor', node: () => <Shelf /> },
  brand: { title: 'Kartu nama', desc: 'Kartu dengan nama dan tagline.', cat: 'dekor', node: () => <Brand /> },
  pet: { title: 'Pet', desc: 'Teman kecil yang berjalan di lantai papan, plus koin dan wardrobe.', cat: 'fun', single: true },
};
export const CATALOG_ORDER = Object.keys(CATALOG) as WidgetType[];
