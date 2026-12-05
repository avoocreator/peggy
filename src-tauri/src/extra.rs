//! Widget Tahap 2: media yang sedang diputar, monitor CPU/RAM, tombol cepat.
//! Windows: WinRT SMTC, GetSystemTimes, registry. Linux: playerctl, /proc, gsettings/KDE (upaya terbaik).
use serde::Serialize;
use std::process::Command;

#[derive(Serialize)]
pub struct MediaInfo { title: String, artist: String, app: String, playing: bool }
#[derive(Serialize)]
pub struct SysMon { cpu: f32, ram: f32 }
#[derive(Serialize, Default)]
pub struct QuickState { dark: Option<bool>, dnd: Option<bool> }

/// Jalankan perintah tanpa jendela konsol dan kembalikan stdout.
fn run(cmd: &str, args: &[&str]) -> Option<String> {
    let mut c = Command::new(cmd);
    c.args(args);
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    let o = c.output().ok()?;
    if o.status.success() { Some(String::from_utf8_lossy(&o.stdout).into_owned()) } else { None }
}
fn spawn(cmd: &str, args: &[&str]) {
    let mut c = Command::new(cmd);
    c.args(args);
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    let _ = c.spawn();
}

#[tauri::command]
pub async fn media_info() -> Option<MediaInfo> { tauri::async_runtime::spawn_blocking(imp::media_info).await.ok().flatten() }
#[tauri::command]
pub async fn media_cmd(cmd: String) { let _ = tauri::async_runtime::spawn_blocking(move || imp::media_cmd(&cmd)).await; }
#[tauri::command]
pub async fn get_sysmon() -> Option<SysMon> { tauri::async_runtime::spawn_blocking(imp::sysmon).await.ok().flatten() }
#[tauri::command]
pub async fn quick_state() -> QuickState { tauri::async_runtime::spawn_blocking(imp::quick_state).await.unwrap_or_default() }
#[tauri::command]
pub async fn quick_toggle(name: String, on: Option<bool>) -> QuickState {
    tauri::async_runtime::spawn_blocking(move || { imp::quick_toggle(&name, on); imp::quick_state() }).await.unwrap_or_default()
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::sync::Mutex;
    use windows::core::w;
    use windows::Media::Control::{GlobalSystemMediaTransportControlsSessionManager as Mgr, GlobalSystemMediaTransportControlsSessionPlaybackStatus as Ps};
    use windows::Win32::Foundation::{FILETIME, LPARAM, WPARAM};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows::Win32::System::Threading::GetSystemTimes;
    use windows::Win32::UI::WindowsAndMessaging::{SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE};

    static PREV: Mutex<Option<(u64, u64, u64)>> = Mutex::new(None);
    const PERSONALIZE: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
    const PUSH: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\PushNotifications";

    fn ft(f: FILETIME) -> u64 { ((f.dwHighDateTime as u64) << 32) | f.dwLowDateTime as u64 }

    pub fn media_info() -> Option<MediaInfo> {
        unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); }
        let mgr = Mgr::RequestAsync().ok()?.get().ok()?;
        let s = mgr.GetCurrentSession().ok()?;
        let props = s.TryGetMediaPropertiesAsync().ok()?.get().ok()?;
        let playing = s.GetPlaybackInfo().ok()?.PlaybackStatus().ok()? == Ps::Playing;
        let app = s.SourceAppUserModelId().map(|h| h.to_string()).unwrap_or_default();
        let app = app.trim_end_matches(".exe").rsplit(['!', '\\']).next().unwrap_or("").to_string();
        Some(MediaInfo { title: props.Title().ok()?.to_string(), artist: props.Artist().map(|h| h.to_string()).unwrap_or_default(), app, playing })
    }
    pub fn media_cmd(cmd: &str) {
        unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); }
        let Some(s) = Mgr::RequestAsync().ok().and_then(|o| o.get().ok()).and_then(|m| m.GetCurrentSession().ok()) else { return };
        match cmd {
            "play_pause" => { let _ = s.TryTogglePlayPauseAsync().ok().and_then(|o| o.get().ok()); }
            "next" => { let _ = s.TrySkipNextAsync().ok().and_then(|o| o.get().ok()); }
            "prev" => { let _ = s.TrySkipPreviousAsync().ok().and_then(|o| o.get().ok()); }
            _ => {}
        }
    }

    pub fn sysmon() -> Option<SysMon> {
        let (mut i, mut k, mut u) = (FILETIME::default(), FILETIME::default(), FILETIME::default());
        unsafe { GetSystemTimes(Some(&mut i), Some(&mut k), Some(&mut u)).ok()?; }
        let cur = (ft(i), ft(k), ft(u));
        let mut g = PREV.lock().ok()?;
        let cpu = match *g {
            Some(p) => {
                let (di, dk, du) = (cur.0.saturating_sub(p.0), cur.1.saturating_sub(p.1), cur.2.saturating_sub(p.2));
                let total = dk + du; // kernel sudah termasuk idle
                if total == 0 { 0.0 } else { (100.0 * (1.0 - di as f64 / total as f64)).clamp(0.0, 100.0) as f32 }
            }
            None => 0.0,
        };
        *g = Some(cur);
        let mut m = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
        unsafe { GlobalMemoryStatusEx(&mut m).ok()?; }
        Some(SysMon { cpu, ram: m.dwMemoryLoad as f32 })
    }

    fn reg_dword(key: &str, name: &str) -> Option<u32> {
        let out = run("reg", &["query", key, "/v", name])?;
        let line = out.lines().find(|l| l.contains(name))?;
        let hex = line.split_whitespace().last()?.trim_start_matches("0x");
        u32::from_str_radix(hex, 16).ok()
    }
    pub fn quick_state() -> QuickState {
        QuickState {
            dark: reg_dword(PERSONALIZE, "AppsUseLightTheme").map(|v| v == 0),
            dnd: Some(reg_dword(PUSH, "ToastEnabled").map(|v| v == 0).unwrap_or(false)),
        }
    }
    pub fn quick_toggle(name: &str, on: Option<bool>) {
        match name {
            "dark" => {
                let v = if on.unwrap_or(false) { "0" } else { "1" };
                for n in ["AppsUseLightTheme", "SystemUsesLightTheme"] { let _ = run("reg", &["add", PERSONALIZE, "/v", n, "/t", "REG_DWORD", "/d", v, "/f"]); }
                unsafe { let _ = SendMessageTimeoutW(HWND_BROADCAST, WM_SETTINGCHANGE, WPARAM(0), LPARAM(w!("ImmersiveColorSet").as_ptr() as isize), SMTO_ABORTIFHUNG, 200, None); }
            }
            "dnd" => { let v = if on.unwrap_or(false) { "0" } else { "1" }; let _ = run("reg", &["add", PUSH, "/v", "ToastEnabled", "/t", "REG_DWORD", "/d", v, "/f"]); }
            "screenshot" => spawn("explorer.exe", &["ms-screenclip:"]),
            "lock" => spawn("rundll32.exe", &["user32.dll,LockWorkStation"]),
            _ => {}
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;

    pub fn media_info() -> Option<MediaInfo> {
        let status = run("playerctl", &["status"])?;
        let meta = run("playerctl", &["metadata", "--format", "{{title}}\n{{artist}}\n{{playerName}}"])?;
        let mut l = meta.lines();
        let title = l.next()?.to_string();
        if title.is_empty() { return None; }
        Some(MediaInfo { title, artist: l.next().unwrap_or("").to_string(), app: l.next().unwrap_or("").to_string(), playing: status.trim() == "Playing" })
    }
    pub fn media_cmd(cmd: &str) {
        let c = match cmd { "play_pause" => "play-pause", "next" => "next", "prev" => "previous", _ => return };
        let _ = run("playerctl", &[c]);
    }

    pub fn sysmon() -> Option<SysMon> {
        fn cpu_times() -> Option<(u64, u64)> {
            let s = std::fs::read_to_string("/proc/stat").ok()?;
            let v: Vec<u64> = s.lines().next()?.split_whitespace().skip(1).filter_map(|x| x.parse().ok()).collect();
            if v.len() < 5 { return None; }
            Some((v[3] + v[4], v.iter().sum())) // idle+iowait, total
        }
        use std::sync::Mutex;
        static PREV: Mutex<Option<(u64, u64)>> = Mutex::new(None);
        let cur = cpu_times()?;
        let mut g = PREV.lock().ok()?;
        let cpu = match *g { Some(p) if cur.1 > p.1 => 100.0 * (1.0 - (cur.0 - p.0) as f64 / (cur.1 - p.1) as f64), _ => 0.0 };
        *g = Some(cur);
        let mem = std::fs::read_to_string("/proc/meminfo").ok()?;
        let get = |k: &str| mem.lines().find(|l| l.starts_with(k)).and_then(|l| l.split_whitespace().nth(1)).and_then(|v| v.parse::<f64>().ok());
        let (t, a) = (get("MemTotal:")?, get("MemAvailable:")?);
        Some(SysMon { cpu: cpu.clamp(0.0, 100.0) as f32, ram: (100.0 * (1.0 - a / t)) as f32 })
    }

    pub fn quick_state() -> QuickState {
        let dark = run("kreadconfig6", &["--group", "General", "--key", "ColorScheme", "--file", "kdeglobals"]).map(|s| s.to_lowercase().contains("dark"))
            .or_else(|| run("gsettings", &["get", "org.gnome.desktop.interface", "color-scheme"]).map(|s| s.contains("dark")));
        QuickState { dark, dnd: None }
    }
    pub fn quick_toggle(name: &str, on: Option<bool>) {
        match name {
            "dark" => {
                let dark = on.unwrap_or(false);
                if run("plasma-apply-colorscheme", &[if dark { "BreezeDark" } else { "BreezeLight" }]).is_none() {
                    let _ = run("gsettings", &["set", "org.gnome.desktop.interface", "color-scheme", if dark { "prefer-dark" } else { "default" }]);
                }
            }
            "screenshot" => { if Command::new("spectacle").args(["-r", "-b"]).spawn().is_err() { spawn("gnome-screenshot", &["-a"]); } }
            "lock" => spawn("loginctl", &["lock-session"]),
            _ => {}
        }
    }
}
