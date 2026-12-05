//! Peg-Dock: daftar jendela terbuka, ikon aplikasi, status sistem (baterai/volume/wifi),
//! dan autohide taskbar. Implementasi penuh hanya untuk Windows; platform lain mengembalikan data kosong.
use serde::Serialize;
use tauri::{AppHandle, State};

use crate::storage::{pinned_paths, DataDir};

#[derive(Serialize, Clone)]
pub struct OpenWindow { pub id: isize, pub title: String, pub exe: String, pub name: String, pub icon: Option<String>, pub active: bool }
#[derive(Serialize, Default)]
pub struct Battery { percent: u32, charging: bool }
#[derive(Serialize, Default)]
pub struct Volume { level: f32, muted: bool }
#[derive(Serialize, Default)]
pub struct Wifi { connected: bool, ssid: String }
#[derive(Serialize, Default)]
pub struct Status { battery: Option<Battery>, volume: Option<Volume>, wifi: Option<Wifi> }

fn base_name(path: &str) -> String {
    let f = path.rsplit(['\\', '/']).next().unwrap_or(path);
    f.trim_end_matches(".exe").trim_end_matches(".EXE").to_string()
}

#[tauri::command]
pub fn list_windows() -> Vec<OpenWindow> { imp::list_windows() }
#[tauri::command]
pub fn activate_window(id: isize) { imp::activate(id) }
#[tauri::command]
pub fn close_window(id: isize) { imp::close(id) }
#[tauri::command]
pub fn app_icon(path: String) -> Option<String> { imp::icon(&path) }
#[tauri::command]
pub async fn get_status() -> Status {
    tauri::async_runtime::spawn_blocking(imp::status).await.unwrap_or_default()
}
#[tauri::command]
pub async fn set_volume(level: f32, muted: bool) {
    let _ = tauri::async_runtime::spawn_blocking(move || imp::set_volume(level.clamp(0.0, 1.0), muted)).await;
}
#[tauri::command]
pub fn set_taskbar_hidden(hidden: bool) { imp::taskbar_hidden(hidden) }
pub fn restore_taskbar() { imp::restore_taskbar() }

/// Buka aplikasi hanya jika path-nya ada di daftar dock.
#[tauri::command]
pub fn launch_app(app: AppHandle, dir: State<DataDir>, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    if path.contains("..") || !pinned_paths(&dir.0).iter().any(|p| p == &path) {
        return Err("aplikasi tidak ada di dock".into());
    }
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(windows)]
mod imp {
    use super::*;
    use base64::Engine;
    use std::collections::HashMap;
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Mutex;
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::Foundation::*;
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::Graphics::Gdi::*;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
    use windows::Win32::Storage::FileSystem::FILE_ATTRIBUTE_NORMAL;
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::System::Threading::*;
    use windows::Win32::UI::Shell::*;
    use windows::Win32::UI::WindowsAndMessaging::*;

    static ICONS: Mutex<Option<HashMap<String, Option<String>>>> = Mutex::new(None);
    static ORIG_TASKBAR: AtomicU32 = AtomicU32::new(u32::MAX);

    fn hwnd_of(id: isize) -> HWND { HWND(id as *mut c_void) }

    unsafe fn exe_of(hwnd: HWND) -> Option<String> {
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == std::process::id() { return None; }
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(h);
        if ok { Some(String::from_utf16_lossy(&buf[..len as usize])) } else { None }
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let out = &mut *(lparam.0 as *mut Vec<HWND>);
        if !IsWindowVisible(hwnd).as_bool() { return TRUE; }
        if let Ok(owner) = GetWindow(hwnd, GW_OWNER) { if !owner.0.is_null() { return TRUE; } }
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if ex & WS_EX_TOOLWINDOW.0 != 0 && ex & WS_EX_APPWINDOW.0 == 0 { return TRUE; }
        if GetWindowTextLengthW(hwnd) == 0 { return TRUE; }
        let mut cloaked = 0u32;
        let _ = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut cloaked as *mut u32 as *mut c_void, 4);
        if cloaked != 0 { return TRUE; }
        let mut cls = [0u16; 64];
        let n = GetClassNameW(hwnd, &mut cls) as usize;
        let c = String::from_utf16_lossy(&cls[..n]);
        if c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" { return TRUE; }
        out.push(hwnd);
        TRUE
    }

    pub fn list_windows() -> Vec<OpenWindow> {
        let mut hs: Vec<HWND> = Vec::new();
        unsafe { let _ = EnumWindows(Some(enum_proc), LPARAM(&mut hs as *mut Vec<HWND> as isize)); }
        let mut out = Vec::new();
        let mut seen = std::collections::HashSet::new();
        for h in hs {
            let Some(exe) = (unsafe { exe_of(h) }) else { continue };
            let n = unsafe { GetWindowTextLengthW(h) } as usize;
            let mut t = vec![0u16; n + 1];
            let got = unsafe { GetWindowTextW(h, &mut t) } as usize;
            let title = String::from_utf16_lossy(&t[..got]);
            // satu tag per aplikasi (jendela pertama saja)
            if !seen.insert(exe.to_lowercase()) { continue; }
            let icon = icon(&exe);
            out.push(OpenWindow { id: h.0 as isize, title, name: base_name(&exe), exe, icon, active: false });
        }
        out
    }

    pub fn activate(id: isize) {
        let h = hwnd_of(id);
        unsafe {
            if IsIconic(h).as_bool() { let _ = ShowWindow(h, SW_RESTORE); }
            let _ = SetForegroundWindow(h);
        }
    }
    pub fn close(id: isize) {
        unsafe { let _ = PostMessageW(hwnd_of(id), WM_CLOSE, WPARAM(0), LPARAM(0)); }
    }

    pub fn icon(path: &str) -> Option<String> {
        let key = path.to_lowercase();
        if let Some(m) = ICONS.lock().ok()?.as_ref() { if let Some(v) = m.get(&key) { return v.clone(); } }
        let r = unsafe { extract_icon(path) };
        let mut g = ICONS.lock().ok()?;
        g.get_or_insert_with(HashMap::new).insert(key, r.clone());
        r
    }

    unsafe fn extract_icon(path: &str) -> Option<String> {
        let wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
        let mut info = SHFILEINFOW::default();
        let r = SHGetFileInfoW(PCWSTR(wide.as_ptr()), FILE_ATTRIBUTE_NORMAL, Some(&mut info), std::mem::size_of::<SHFILEINFOW>() as u32, SHGFI_ICON | SHGFI_LARGEICON);
        if r == 0 || info.hIcon.is_invalid() { return None; }
        let mut ii = ICONINFO::default();
        let mut result = None;
        if GetIconInfo(info.hIcon, &mut ii).is_ok() {
            let mut bmp = BITMAP::default();
            if GetObjectW(ii.hbmColor, std::mem::size_of::<BITMAP>() as i32, Some(&mut bmp as *mut _ as *mut c_void)) != 0 {
                let (w, h) = (bmp.bmWidth, bmp.bmHeight);
                let mut bmi = BITMAPINFO::default();
                bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
                bmi.bmiHeader.biWidth = w;
                bmi.bmiHeader.biHeight = -h; // top-down
                bmi.bmiHeader.biPlanes = 1;
                bmi.bmiHeader.biBitCount = 32;
                bmi.bmiHeader.biCompression = BI_RGB.0;
                let mut px = vec![0u8; (w * h * 4) as usize];
                let dc = GetDC(None);
                let lines = GetDIBits(dc, ii.hbmColor, 0, h as u32, Some(px.as_mut_ptr() as *mut c_void), &mut bmi, DIB_RGB_COLORS);
                ReleaseDC(None, dc);
                if lines != 0 {
                    let has_alpha = px.chunks(4).any(|p| p[3] != 0);
                    for p in px.chunks_mut(4) { p.swap(0, 2); if !has_alpha { p[3] = 255; } } // BGRA -> RGBA
                    if let Some(img) = image::RgbaImage::from_raw(w as u32, h as u32, px) {
                        let mut buf = std::io::Cursor::new(Vec::new());
                        if img.write_to(&mut buf, image::ImageFormat::Png).is_ok() {
                            result = Some(format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(buf.into_inner())));
                        }
                    }
                }
            }
            let _ = DeleteObject(ii.hbmColor);
            let _ = DeleteObject(ii.hbmMask);
        }
        let _ = DestroyIcon(info.hIcon);
        result
    }

    pub fn status() -> Status {
        Status { battery: battery(), volume: volume(), wifi: wifi() }
    }

    fn battery() -> Option<Battery> {
        let mut s = SYSTEM_POWER_STATUS::default();
        unsafe { GetSystemPowerStatus(&mut s).ok()?; }
        if s.BatteryFlag == 128 || s.BatteryLifePercent > 100 { return None; }
        Some(Battery { percent: s.BatteryLifePercent as u32, charging: s.ACLineStatus == 1 })
    }

    unsafe fn endpoint() -> Option<IAudioEndpointVolume> {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let en: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let dev = en.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
        dev.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).ok()
    }
    fn volume() -> Option<Volume> {
        unsafe {
            let ep = endpoint()?;
            Some(Volume { level: ep.GetMasterVolumeLevelScalar().ok()?, muted: ep.GetMute().ok()?.as_bool() })
        }
    }
    pub fn set_volume(level: f32, muted: bool) {
        unsafe {
            if let Some(ep) = endpoint() {
                let _ = ep.SetMasterVolumeLevelScalar(level, std::ptr::null());
                let _ = ep.SetMute(muted, std::ptr::null());
            }
        }
    }

    fn wifi() -> Option<Wifi> {
        use std::os::windows::process::CommandExt;
        let out = std::process::Command::new("netsh").args(["wlan", "show", "interfaces"]).creation_flags(0x0800_0000).output().ok()?;
        let text = String::from_utf8_lossy(&out.stdout).to_string();
        if text.trim().is_empty() { return None; }
        let ssid = text.lines().filter_map(|l| { let (k, v) = l.split_once(':')?; (k.trim() == "SSID").then(|| v.trim().to_string()) }).find(|s| !s.is_empty());
        match ssid {
            Some(s) => Some(Wifi { connected: true, ssid: s }),
            None if text.contains("Name") || text.contains("GUID") => Some(Wifi { connected: false, ssid: String::new() }),
            None => None,
        }
    }

    pub fn taskbar_hidden(hidden: bool) {
        unsafe {
            let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()) else { return };
            let mut abd = APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, hWnd: tb, ..Default::default() };
            let cur = SHAppBarMessage(ABM_GETSTATE, &mut abd) as u32;
            if ORIG_TASKBAR.load(Ordering::SeqCst) == u32::MAX { ORIG_TASKBAR.store(cur, Ordering::SeqCst); }
            let orig = ORIG_TASKBAR.load(Ordering::SeqCst);
            let want = if hidden { orig | ABS_AUTOHIDE } else { orig };
            abd.lParam = LPARAM(want as isize);
            SHAppBarMessage(ABM_SETSTATE, &mut abd);
        }
    }
    pub fn restore_taskbar() {
        if ORIG_TASKBAR.load(Ordering::SeqCst) != u32::MAX { taskbar_hidden(false); }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;
    pub fn list_windows() -> Vec<OpenWindow> { vec![] }
    pub fn activate(_: isize) {}
    pub fn close(_: isize) {}
    pub fn icon(_: &str) -> Option<String> { None }
    pub fn status() -> Status {
        let cap = std::fs::read_to_string("/sys/class/power_supply/BAT0/capacity").ok().and_then(|s| s.trim().parse::<u32>().ok());
        let charging = std::fs::read_to_string("/sys/class/power_supply/BAT0/status").map(|s| s.trim() == "Charging").unwrap_or(false);
        Status { battery: cap.map(|percent| Battery { percent, charging }), volume: None, wifi: None }
    }
    pub fn set_volume(_: f32, _: bool) {}
    pub fn taskbar_hidden(_: bool) {}
    pub fn restore_taskbar() {}
}
