import { invoke, isTauri } from './tauri';

export interface MonitorInfo { index: number; name: string; width: number; height: number; primary: boolean }
export const listMonitors = async (): Promise<MonitorInfo[]> => (isTauri ? invoke<MonitorInfo[]>('list_monitors').catch(() => []) : []);
export const moveToMonitor = (index: number) => (isTauri ? invoke('move_to_monitor', { index }) : Promise.resolve());
export const openDataDir = () => (isTauri ? invoke('open_data_dir') : Promise.resolve());

export async function setAutostart(on: boolean): Promise<boolean> {
  if (!isTauri) return on;
  try {
    const a = await import('@tauri-apps/plugin-autostart');
    if (on) await a.enable(); else await a.disable();
    return await a.isEnabled();
  } catch { return false; }
}
export async function isAutostart(): Promise<boolean> {
  if (!isTauri) return false;
  try { return await (await import('@tauri-apps/plugin-autostart')).isEnabled(); } catch { return false; }
}

export async function exportZip(): Promise<string | null> {
  if (!isTauri) return null;
  const { save } = await import('@tauri-apps/plugin-dialog');
  const p = await save({ defaultPath: 'peg-dock-backup.zip', filters: [{ name: 'Zip', extensions: ['zip'] }] });
  if (!p) return null;
  await invoke('export_zip', { dest: p });
  return p;
}
export async function importZip(): Promise<boolean> {
  if (!isTauri) return false;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const p = await open({ multiple: false, filters: [{ name: 'Cadangan Peg-Dock', extensions: ['zip', 'json'] }] });
  if (typeof p !== 'string') return false;
  await invoke('import_zip', { src: p });
  return true;
}
export async function importAudioFile(): Promise<string | null> {
  if (!isTauri) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const p = await open({ multiple: false, filters: [{ name: 'Audio', extensions: ['mp3', 'ogg', 'wav', 'flac', 'm4a'] }] });
  if (typeof p !== 'string') return null;
  return invoke<string>('import_audio', { path: p });
}
export async function relaunchApp(): Promise<void> { if (isTauri) await invoke('restart_app'); else location.reload(); }
export async function exitApp(): Promise<void> { if (isTauri) await invoke('exit_app'); else window.close(); }

// Sistem
export interface OpenWindow { id: number; title: string; exe: string; name: string; icon: string | null; active: boolean }
export interface SysStatus {
  battery: { percent: number; charging: boolean } | null;
  volume: { level: number; muted: boolean } | null;
  wifi: { connected: boolean; ssid: string } | null;
}
const MOCK_WINDOWS: OpenWindow[] = [
  { id: 1, title: 'Firefox — Peg-Dock', exe: 'firefox.exe', name: 'Firefox', icon: null, active: true },
  { id: 2, title: 'Visual Studio Code', exe: 'Code.exe', name: 'VS Code', icon: null, active: false },
  { id: 3, title: 'File Explorer', exe: 'explorer.exe', name: 'Explorer', icon: null, active: false },
];
export const listWindows = async (): Promise<OpenWindow[]> => (isTauri ? invoke<OpenWindow[]>('list_windows').catch(() => []) : MOCK_WINDOWS);
export const activateWindow = (id: number) => (isTauri ? invoke('activate_window', { id }).catch(() => {}) : Promise.resolve());
export const toggleOrActivateWindow = (id: number): Promise<boolean> => (isTauri ? invoke<boolean>('toggle_or_activate_window', { id }).catch(() => false) : Promise.resolve(false));
export const openFolder = (path: string) => (isTauri ? invoke('open_folder', { path }) : Promise.resolve());
export const closeWindow = async (id: number): Promise<string | null> => { if (!isTauri) return null; try { await invoke('close_window', { id }); return null; } catch (e) { return String(e); } };
export const launchApp = (path: string) => (isTauri ? invoke('launch_app', { path }) : Promise.resolve());
export const launchExe = (path: string) => (isTauri ? invoke('launch_exe', { path }) : Promise.resolve());
export const killWindowProcess = async (id: number): Promise<string | null> => { if (!isTauri) return null; try { await invoke('kill_window_process', { id }); return null; } catch (e) { return String(e); } };
export const appIcon = async (path: string): Promise<string | null> => (isTauri ? invoke<string | null>('app_icon', { path }).catch(() => null) : null);
export const windowPreview = async (id: number): Promise<string | null> => (isTauri ? invoke<string | null>('window_preview', { id }).catch(() => null) : null);
export const openStartMenu = () => (isTauri ? invoke('open_start_menu').catch(() => {}) : Promise.resolve());
export const openSearch = () => (isTauri ? invoke('open_search').catch(() => {}) : Promise.resolve());
export const toggleBoard = () => (isTauri ? invoke('toggle_board').catch(() => {}) : Promise.resolve());
export const dockSetExpanded = (expanded: boolean) => (isTauri ? invoke('dock_set_expanded', { expanded }).catch(() => {}) : Promise.resolve());

let mockVol = { level: 0.6, muted: false };
export const getStatus = async (): Promise<SysStatus> => (isTauri
  ? invoke<SysStatus>('get_status').catch(() => ({ battery: null, volume: null, wifi: null }))
  : { battery: { percent: 82, charging: false }, volume: mockVol, wifi: { connected: true, ssid: 'Rumah' } });
export const setVolume = (level: number, muted: boolean) => { mockVol = { level, muted }; return isTauri ? invoke('set_volume', { level, muted }).catch(() => {}) : Promise.resolve(); };
export const setTaskbarHidden = (hidden: boolean) => (isTauri ? invoke('set_taskbar_hidden', { hidden }).catch(() => {}) : Promise.resolve());

export interface WifiNetwork { ssid: string; signal: number; secured: boolean; connected: boolean; saved: boolean }
const MOCK_WIFI: WifiNetwork[] = [
  { ssid: 'Rumah', signal: 92, secured: true, connected: true, saved: true },
  { ssid: 'Kafe-5G', signal: 74, secured: true, connected: false, saved: true },
  { ssid: 'Guest-Free', signal: 48, secured: false, connected: false, saved: false },
];
export const listWifiNetworks = async (): Promise<WifiNetwork[]> => (isTauri ? invoke<WifiNetwork[]>('list_wifi_networks').catch(() => []) : MOCK_WIFI);
export const connectWifi = (ssid: string, password?: string): Promise<string> => (isTauri ? invoke<string>('connect_wifi', { ssid, password: password || null }) : Promise.resolve(`Tersambung ke ${ssid}`));
export const disconnectWifi = (): Promise<void> => (isTauri ? invoke<void>('disconnect_wifi').catch(() => {}) : Promise.resolve());
export const openWindowsSettings = (uri: string) => (isTauri ? invoke('open_windows_settings', { uri }).catch(() => {}) : Promise.resolve());

// Media
export interface MediaInfo { title: string; artist: string; app: string; playing: boolean }
export const getMedia = async (): Promise<MediaInfo | null> => (isTauri ? invoke<MediaInfo | null>('media_info').catch(() => null) : { title: 'Lagu contoh', artist: 'Penyanyi', app: 'Spotify', playing: true });
export const mediaCmd = (cmd: 'play_pause' | 'next' | 'prev') => (isTauri ? invoke('media_cmd', { cmd }).catch(() => {}) : Promise.resolve());
export interface SysMon { cpu: number; ram: number }
let mockT = 0;
export const getSysmon = async (): Promise<SysMon | null> => (isTauri ? invoke<SysMon>('get_sysmon').catch(() => null) : { cpu: 25 + Math.round(Math.sin(mockT++ / 2) * 15 + 15), ram: 58 });
export interface QuickState { dark: boolean | null; dnd: boolean | null }
let mockQ: QuickState = { dark: false, dnd: false };
export const quickState = async (): Promise<QuickState> => (isTauri ? invoke<QuickState>('quick_state').catch(() => ({ dark: null, dnd: null })) : mockQ);
export const quickToggle = async (name: 'dark' | 'dnd' | 'screenshot' | 'lock', on?: boolean): Promise<QuickState> => {
  if (!isTauri) { if (name === 'dark') mockQ = { ...mockQ, dark: !!on }; if (name === 'dnd') mockQ = { ...mockQ, dnd: !!on }; return mockQ; }
  return invoke<QuickState>('quick_toggle', { name, on }).catch(() => ({ dark: null, dnd: null }));
};

// Notifikasi
export interface SysNotification { id: string; app: string; title: string; body: string; timestamp: number }

// GitHub
export interface GhDay { date: string; count: number; level: number }
export interface GhRepo { name: string; full_name: string; url: string; language: string; pushed_at: string; stars: number }
export interface GhCommit { sha: string; message: string; repo: string; url: string; date: string }
export interface GitHubPayload { username: string; profile_url: string; days: GhDay[]; repos: GhRepo[]; commits: GhCommit[] }

export async function fetchGitHub(username: string, token?: string): Promise<GitHubPayload> {
  if (isTauri) {
    return invoke<GitHubPayload>('fetch_github', { username, token: token || null });
  }
  const clean = username.trim().replace(/^@/, '') || 'octocat';
  const days: GhDay[] = [];
  const now = new Date();
  for (let i = 364; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const n = (i * 7 + d.getDate()) % 11;
    const count = n > 6 ? (n - 6) * 2 : 0;
    const level = count === 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : count <= 6 ? 3 : 4;
    days.push({ date: iso, count, level });
  }
  return {
    username: clean,
    profile_url: `https://github.com/${clean}`,
    days,
    repos: [
      { name: 'peggy', full_name: `${clean}/peggy`, url: `https://github.com/${clean}/peggy`, language: 'TypeScript', pushed_at: new Date(Date.now() - 3_600_000).toISOString(), stars: 12 },
      { name: 'gravi-dock', full_name: `${clean}/gravi-dock`, url: `https://github.com/${clean}/gravi-dock`, language: 'Rust', pushed_at: new Date(Date.now() - 86_400_000).toISOString(), stars: 5 },
      { name: 'notes-cli', full_name: `${clean}/notes-cli`, url: `https://github.com/${clean}/notes-cli`, language: 'Go', pushed_at: new Date(Date.now() - 3 * 86_400_000).toISOString(), stars: 3 },
    ],
    commits: [
      { sha: 'faacf81', message: 'style(icons): refine gear SVG icon path', repo: 'peggy', url: `https://github.com/${clean}/peggy`, date: new Date(Date.now() - 3_600_000).toISOString() },
      { sha: 'e2bfdfb', message: 'feat(settings): add full quit action in settings panel', repo: 'peggy', url: `https://github.com/${clean}/peggy`, date: new Date(Date.now() - 7_200_000).toISOString() },
      { sha: '6959e53', message: 'style(ui): add danger button variant', repo: 'peggy', url: `https://github.com/${clean}/peggy`, date: new Date(Date.now() - 10_800_000).toISOString() },
    ],
  };
}

// Spotify
export interface SpotifyTrack {
  id: string;
  title: string;
  artist: string;
  duration_ms: number;
  uri: string;
  web_url: string;
  explicit: boolean;
}
export interface SpotifyPlaylist {
  id: string;
  kind: string;
  title: string;
  subtitle: string;
  cover: string;
  uri: string;
  web_url: string;
  tracks: SpotifyTrack[];
}

export async function fetchSpotifyPlaylist(url: string): Promise<SpotifyPlaylist> {
  if (isTauri) {
    return invoke<SpotifyPlaylist>('fetch_spotify_playlist', { url });
  }
  return {
    id: 'mock',
    kind: 'playlist',
    title: 'Ngoding Santai Malam',
    subtitle: 'Spotify Mock',
    cover: '',
    uri: 'spotify:playlist:mock',
    web_url: url.startsWith('http') ? url : 'https://open.spotify.com',
    tracks: [
      { id: 't1', title: 'Midnight City', artist: 'M83', duration_ms: 243000, uri: 'spotify:track:t1', web_url: 'https://open.spotify.com', explicit: false },
      { id: 't2', title: 'Resonance', artist: 'HOME', duration_ms: 212000, uri: 'spotify:track:t2', web_url: 'https://open.spotify.com', explicit: false },
      { id: 't3', title: 'Nightcall', artist: 'Kavinsky', duration_ms: 258000, uri: 'spotify:track:t3', web_url: 'https://open.spotify.com', explicit: false },
    ],
  };
}

export async function openSpotifyUri(uri: string, fallbackWebUrl?: string, fallbackUri?: string): Promise<void> {
  if (!isTauri) {
    if (fallbackWebUrl) window.open(fallbackWebUrl, '_blank', 'noopener');
    return;
  }
  try {
    await invoke('open_spotify_uri', { uri, fallbackUri });
  } catch {
    if (fallbackWebUrl) {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(fallbackWebUrl);
    }
  }
}
