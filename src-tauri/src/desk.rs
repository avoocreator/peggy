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
#[derive(Serialize, Clone)]
pub struct WifiNetwork { pub ssid: String, pub signal: u32, pub secured: bool, pub connected: bool, pub saved: bool }

fn base_name(path: &str) -> String {
    let f = path.rsplit(['\\', '/']).next().unwrap_or(path);
    f.trim_end_matches(".exe").trim_end_matches(".EXE").to_string()
}

#[tauri::command]
pub fn list_windows() -> Vec<OpenWindow> { imp::list_windows() }
#[tauri::command]
pub fn activate_window(id: isize) { imp::activate(id) }
#[tauri::command]
pub fn toggle_or_activate_window(id: isize) -> bool { imp::toggle_or_activate(id) }
pub fn record_foreground() { imp::record_foreground() }
#[tauri::command]
pub fn close_window(id: isize) -> Result<(), String> { imp::close(id) }
#[tauri::command]
pub fn kill_window_process(id: isize) -> Result<(), String> { imp::kill_process(id) }
#[tauri::command]
pub fn app_icon(path: String) -> Option<String> { imp::icon(&path) }
#[tauri::command]
pub async fn window_preview(id: isize) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || imp::window_preview(id)).await.ok().flatten()
}
#[tauri::command]
pub fn open_start_menu() { imp::open_start_menu() }
#[tauri::command]
pub fn open_search() { imp::open_search() }
#[tauri::command]
pub async fn get_status() -> Status {
    tauri::async_runtime::spawn_blocking(imp::status).await.unwrap_or_default()
}
#[tauri::command]
pub async fn set_volume(level: f32, muted: bool) {
    let _ = tauri::async_runtime::spawn_blocking(move || imp::set_volume(level.clamp(0.0, 1.0), muted)).await;
}
#[tauri::command]
pub async fn list_wifi_networks() -> Vec<WifiNetwork> {
    tauri::async_runtime::spawn_blocking(imp::list_wifi_networks).await.unwrap_or_default()
}
#[tauri::command]
pub async fn connect_wifi(ssid: String, password: Option<String>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || imp::connect_wifi(&ssid, password.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn disconnect_wifi() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(imp::disconnect_wifi)
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn open_windows_settings(uri: String) { imp::open_windows_settings(&uri) }
#[tauri::command]
pub fn set_taskbar_hidden(hidden: bool) { imp::taskbar_hidden(hidden) }
pub fn restore_taskbar() { imp::restore_taskbar() }
pub fn run_taskbar_watchdog(pid: u32, orig_state: u32) { imp::run_taskbar_watchdog(pid, orig_state) }
pub fn enforce_taskbar_hidden() { imp::enforce_taskbar_hidden() }

#[tauri::command]
pub fn launch_app(app: AppHandle, dir: State<DataDir>, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    if path.contains("..") || !pinned_paths(&dir.0).iter().any(|p| p == &path) {
        return Err("aplikasi tidak ada di dock".into());
    }
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn launch_exe(app: AppHandle, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    if path.is_empty() || path.contains("..") {
        return Err("path tidak valid".into());
    }
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(windows)]
mod imp {
    use super::*;
    use base64::Engine;
    use std::collections::{HashMap, HashSet};
    use std::ffi::c_void;
    use std::os::windows::process::CommandExt;
    use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
    use std::sync::Mutex;
    use std::time::{SystemTime, UNIX_EPOCH};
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

    #[link(name = "user32")]
    extern "system" {
        fn PrintWindow(hwnd: *mut c_void, hdc_blt: *mut c_void, n_flags: u32) -> i32;
        fn keybd_event(b_vk: u8, b_scan: u8, dw_flags: u32, dw_extra_info: usize);
        fn SwitchToThisWindow(hwnd: *mut c_void, f_alt_tab: i32);
    }

    const VK_LWIN: u8 = 0x5B;
    const VK_S: u8 = 0x53;
    const KEYEVENTF_KEYUP: u32 = 0x0002;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    static ICONS: Mutex<Option<HashMap<String, Option<String>>>> = Mutex::new(None);
    static THUMB_CACHE: Mutex<Option<HashMap<isize, String>>> = Mutex::new(None);
    static SNAP_BUSY: AtomicBool = AtomicBool::new(false);
    static LAST_SNAP_MS: AtomicU64 = AtomicU64::new(0);
    static LAST_SNAP_HWND: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);
    static ORIG_TASKBAR: AtomicU32 = AtomicU32::new(u32::MAX);
    static WANT_HIDDEN: AtomicBool = AtomicBool::new(false);

    fn now_ms() -> u64 {
        SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
    }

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

    // Jendela
    fn is_ignored_overlay_process(exe: &str, title: &str) -> bool {
        let name = base_name(exe).to_lowercase();
        let t = title.trim().to_lowercase();
        matches!(name.as_str(), "gravi" | "gravi-island" | "gravi_overlay")
            || t == "gravi"
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let out = &mut *(lparam.0 as *mut Vec<HWND>);
        if !IsWindowVisible(hwnd).as_bool() { return TRUE; }
        if let Ok(owner) = GetWindow(hwnd, GW_OWNER) { if !owner.0.is_null() { return TRUE; } }

        let root_owner = GetAncestor(hwnd, GA_ROOTOWNER);
        if !root_owner.0.is_null() && root_owner != hwnd {
            let last_popup = GetLastActivePopup(root_owner);
            if last_popup != hwnd {
                return TRUE;
            }
        }

        let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;

        if ex & (WS_EX_NOACTIVATE.0 | WS_EX_TRANSPARENT.0) != 0 {
            return TRUE;
        }
        let is_layered_topmost = (ex & WS_EX_TOPMOST.0 != 0) && (ex & WS_EX_LAYERED.0 != 0);
        let has_window_frame = style & (WS_THICKFRAME.0 | WS_CAPTION.0) != 0;
        if is_layered_topmost && !has_window_frame {
            return TRUE;
        }
        let has_appwindow = ex & WS_EX_APPWINDOW.0 != 0;
        if !has_appwindow {
            if ex & WS_EX_TOOLWINDOW.0 != 0 {
                return TRUE;
            }
            if (ex & WS_EX_TOPMOST.0 != 0) && (style & WS_POPUP.0 != 0) {
                return TRUE;
            }
            let has_frame_or_ctl = style & (WS_CAPTION.0 | WS_MINIMIZEBOX.0 | WS_MAXIMIZEBOX.0) != 0;
            if (ex & WS_EX_TOPMOST.0 != 0) && !has_frame_or_ctl {
                return TRUE;
            }
        }

        if GetWindowTextLengthW(hwnd) == 0 { return TRUE; }
        let mut cloaked = 0u32;
        let _ = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut cloaked as *mut u32 as *mut c_void, 4);
        if cloaked != 0 { return TRUE; }
        let mut cls = [0u16; 64];
        let n = GetClassNameW(hwnd, &mut cls) as usize;
        let c = String::from_utf16_lossy(&cls[..n]);
        if matches!(
            c.as_str(),
            "Progman"
                | "WorkerW"
                | "Shell_TrayWnd"
                | "Shell_SecondaryTrayWnd"
                | "Windows.UI.Core.CoreWindow"
                | "ApplicationManager_DesktopShellWindow"
                | "ForegroundStaging"
        ) {
            return TRUE;
        }
        out.push(hwnd);
        TRUE
    }

    fn cache_thumb(id: isize, img: &str) {
        if let Ok(mut g) = THUMB_CACHE.lock() {
            g.get_or_insert_with(HashMap::new).insert(id, img.to_string());
        }
    }

    fn get_cached_thumb(id: isize) -> Option<String> {
        THUMB_CACHE.lock().ok()?.as_ref()?.get(&id).cloned()
    }

    fn has_cached_thumb(id: isize) -> bool {
        THUMB_CACHE.lock().ok().and_then(|g| g.as_ref().map(|m| m.contains_key(&id))).unwrap_or(false)
    }

    pub fn list_windows() -> Vec<OpenWindow> {
        let mut hs: Vec<HWND> = Vec::new();
        let fg = unsafe { GetForegroundWindow() };
        unsafe { let _ = EnumWindows(Some(enum_proc), LPARAM(&mut hs as *mut Vec<HWND> as isize)); }

        let mut out = Vec::new();
        let mut kept_ids: HashSet<isize> = HashSet::new();
        for h in hs {
            let Some(exe) = (unsafe { exe_of(h) }) else { continue };
            let n = unsafe { GetWindowTextLengthW(h) } as usize;
            let mut t = vec![0u16; n + 1];
            let got = unsafe { GetWindowTextW(h, &mut t) } as usize;
            let title = String::from_utf16_lossy(&t[..got]);
            if is_ignored_overlay_process(&exe, &title) {
                continue;
            }
            let id = h.0 as isize;
            kept_ids.insert(id);
            let icon = icon(&exe);
            out.push(OpenWindow { id, title, name: base_name(&exe), exe, icon, active: h == fg });
        }

        if let Ok(mut g) = THUMB_CACHE.lock() {
            if let Some(m) = g.as_mut() {
                m.retain(|k, _| kept_ids.contains(k));
            }
        }

        if !SNAP_BUSY.load(Ordering::SeqCst) {
            let fg_id = fg.0 as isize;
            let t = now_ms();
            let fg_ready = kept_ids.contains(&fg_id) && unsafe { !IsIconic(fg).as_bool() };
            let fg_stale = fg_ready && (LAST_SNAP_HWND.load(Ordering::Relaxed) != fg_id || t.saturating_sub(LAST_SNAP_MS.load(Ordering::Relaxed)) > 2000);

            let target_id: Option<isize> = if fg_stale {
                LAST_SNAP_HWND.store(fg_id, Ordering::Relaxed);
                LAST_SNAP_MS.store(t, Ordering::Relaxed);
                Some(fg_id)
            } else {
                out.iter()
                    .map(|w| w.id)
                    .find(|&id| !has_cached_thumb(id) && unsafe { !IsIconic(hwnd_of(id)).as_bool() })
            };

            if let Some(snap_id) = target_id {
                if !SNAP_BUSY.swap(true, Ordering::SeqCst) {
                    std::thread::spawn(move || {
                        let _ = capture_and_cache(snap_id);
                        SNAP_BUSY.store(false, Ordering::SeqCst);
                    });
                }
            }
        }

        out
    }

    static LAST_FG_HWND: std::sync::atomic::AtomicIsize = std::sync::atomic::AtomicIsize::new(0);

    pub fn record_foreground() {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.0.is_null() { return; }
            let mut pid = 0u32;
            GetWindowThreadProcessId(fg, Some(&mut pid));
            if pid == std::process::id() {
                // If user clicked the dock bar itself, preserve LAST_FG_HWND so click-to-minimize knows what was focused right before.
                // If user clicked the Peg-Dock desktop board ("Peg-Dock"), clear LAST_FG_HWND because focus moved away from app windows.
                let mut tbuf = [0u16; 64];
                let n = GetWindowTextW(fg, &mut tbuf) as usize;
                let title = String::from_utf16_lossy(&tbuf[..n]);
                if title != "Peg-Dock Bar" {
                    LAST_FG_HWND.store(0, Ordering::SeqCst);
                }
                return;
            }
            let mut cbuf = [0u16; 64];
            let cn = GetClassNameW(fg, &mut cbuf) as usize;
            let cls = String::from_utf16_lossy(&cbuf[..cn]);
            if cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" {
                LAST_FG_HWND.store(0, Ordering::SeqCst);
                return;
            }
            LAST_FG_HWND.store(fg.0 as isize, Ordering::SeqCst);
        }
    }

    pub fn activate(id: isize) {
        let h = hwnd_of(id);
        unsafe {
            if !IsWindow(h).as_bool() { return; }
            if IsIconic(h).as_bool() { let _ = ShowWindow(h, SW_RESTORE); }
            SwitchToThisWindow(h.0, 1);
            let _ = BringWindowToTop(h);
            let _ = SetForegroundWindow(h);
            LAST_FG_HWND.store(id, Ordering::SeqCst);
        }
    }

    pub fn toggle_or_activate(id: isize) -> bool {
        let h = hwnd_of(id);
        unsafe {
            if !IsWindow(h).as_bool() { return false; }
            let cur_fg = GetForegroundWindow().0 as isize;
            let last_fg = LAST_FG_HWND.load(Ordering::SeqCst);
            let is_focused = (cur_fg == id || last_fg == id) && !IsIconic(h).as_bool();
            if is_focused {
                let _ = ShowWindow(h, SW_MINIMIZE);
                LAST_FG_HWND.store(0, Ordering::SeqCst);
                return true;
            }
            activate(id);
            false
        }
    }

    pub fn close(id: isize) -> Result<(), String> {
        let h = hwnd_of(id);
        unsafe {
            if !IsWindow(h).as_bool() { return Ok(()); }
            if PostMessageW(h, WM_CLOSE, WPARAM(0), LPARAM(0)).is_err() {
                return Err("Aplikasi berjalan sebagai Administrator — jalankan Peg-Dock sebagai Admin untuk menutupnya.".into());
            }
            Ok(())
        }
    }

    pub fn kill_process(id: isize) -> Result<(), String> {
        let h = hwnd_of(id);
        unsafe {
            let mut pid = 0u32;
            GetWindowThreadProcessId(h, Some(&mut pid));
            if pid == 0 || pid == std::process::id() { return Ok(()); }
            match OpenProcess(PROCESS_TERMINATE, false, pid) {
                Ok(proc_h) => {
                    let ok = TerminateProcess(proc_h, 1).is_ok();
                    let _ = CloseHandle(proc_h);
                    if ok { Ok(()) } else { Err("Gagal mengakhiri proses.".into()) }
                }
                Err(_) => Err("Aplikasi berjalan sebagai Administrator — jalankan Peg-Dock sebagai Admin untuk End Task.".into()),
            }
        }
    }

    fn is_all_black(px: &[u8]) -> bool {
        let mut non_zero = 0usize;
        for chunk in px.chunks(4).step_by(32) {
            if chunk.len() >= 3 && (chunk[0] > 4 || chunk[1] > 4 || chunk[2] > 4) {
                non_zero += 1;
                if non_zero > 6 { return false; }
            }
        }
        true
    }

    // Pratinjau
    pub fn window_preview(id: isize) -> Option<String> {
        let h = hwnd_of(id);
        unsafe {
            if !IsWindow(h).as_bool() || !IsWindowVisible(h).as_bool() {
                return None;
            }
            if IsIconic(h).as_bool() {
                return get_cached_thumb(id);
            }
        }
        capture_and_cache(id).or_else(|| get_cached_thumb(id))
    }

    fn capture_and_cache(id: isize) -> Option<String> {
        let h = hwnd_of(id);
        unsafe {
            if !IsWindow(h).as_bool() || !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() {
                return None;
            }
            let mut rect = RECT::default();
            if GetWindowRect(h, &mut rect).is_err() { return None; }
            let w = rect.right - rect.left;
            let hh = rect.bottom - rect.top;
            if w <= 24 || hh <= 24 || w > 8000 || hh > 8000 { return None; }

            let screen_dc = GetDC(None);
            if screen_dc.is_invalid() { return None; }
            let mem_dc = CreateCompatibleDC(screen_dc);
            let bmp = CreateCompatibleBitmap(screen_dc, w, hh);
            let old = SelectObject(mem_dc, bmp);

            let mut bmi = BITMAPINFO::default();
            bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
            bmi.bmiHeader.biWidth = w;
            bmi.bmiHeader.biHeight = -hh;
            bmi.bmiHeader.biPlanes = 1;
            bmi.bmiHeader.biBitCount = 32;
            bmi.bmiHeader.biCompression = BI_RGB.0;
            let mut px = vec![0u8; (w as usize) * (hh as usize) * 4];

            let mut captured = false;

            if PrintWindow(h.0, mem_dc.0, 2) != 0 {
                let _ = GdiFlush();
                let lines = GetDIBits(mem_dc, bmp, 0, hh as u32, Some(px.as_mut_ptr() as *mut c_void), &mut bmi, DIB_RGB_COLORS);
                if lines != 0 && !is_all_black(&px) { captured = true; }
            }

            if !captured && PrintWindow(h.0, mem_dc.0, 3) != 0 {
                let _ = GdiFlush();
                let lines = GetDIBits(mem_dc, bmp, 0, hh as u32, Some(px.as_mut_ptr() as *mut c_void), &mut bmi, DIB_RGB_COLORS);
                if lines != 0 && !is_all_black(&px) { captured = true; }
            }

            if !captured && PrintWindow(h.0, mem_dc.0, 0) != 0 {
                let _ = GdiFlush();
                let lines = GetDIBits(mem_dc, bmp, 0, hh as u32, Some(px.as_mut_ptr() as *mut c_void), &mut bmi, DIB_RGB_COLORS);
                if lines != 0 && !is_all_black(&px) { captured = true; }
            }

            if !captured {
                let win_dc = GetWindowDC(h);
                if !win_dc.is_invalid() {
                    if BitBlt(mem_dc, 0, 0, w, hh, win_dc, 0, 0, SRCCOPY).is_ok() {
                        let _ = GdiFlush();
                        let lines = GetDIBits(mem_dc, bmp, 0, hh as u32, Some(px.as_mut_ptr() as *mut c_void), &mut bmi, DIB_RGB_COLORS);
                        if lines != 0 && !is_all_black(&px) { captured = true; }
                    }
                    ReleaseDC(h, win_dc);
                }
            }

            if !captured && GetForegroundWindow() == h && BitBlt(mem_dc, 0, 0, w, hh, screen_dc, rect.left, rect.top, SRCCOPY).is_ok() {
                let _ = GdiFlush();
                let lines = GetDIBits(mem_dc, bmp, 0, hh as u32, Some(px.as_mut_ptr() as *mut c_void), &mut bmi, DIB_RGB_COLORS);
                if lines != 0 && !is_all_black(&px) { captured = true; }
            }

            let mut result = None;
            if captured {
                for p in px.chunks_mut(4) { p.swap(0, 2); p[3] = 255; }
                if let Some(img) = image::RgbaImage::from_raw(w as u32, hh as u32, px) {
                    let tw = 240u32;
                    let th = ((hh as f32 / w as f32) * tw as f32).round().clamp(76.0, 146.0) as u32;
                    let thumb = image::imageops::resize(&img, tw, th, image::imageops::FilterType::Triangle);
                    let rgb = image::DynamicImage::ImageRgba8(thumb).to_rgb8();
                    let mut buf = std::io::Cursor::new(Vec::new());
                    if rgb.write_to(&mut buf, image::ImageFormat::Jpeg).is_ok() {
                        let encoded = format!(
                            "data:image/jpeg;base64,{}",
                            base64::engine::general_purpose::STANDARD.encode(buf.into_inner())
                        );
                        cache_thumb(id, &encoded);
                        result = Some(encoded);
                    }
                }
            }

            SelectObject(mem_dc, old);
            let _ = DeleteObject(bmp);
            let _ = DeleteDC(mem_dc);
            ReleaseDC(None, screen_dc);
            result
        }
    }

    // Sistem
    pub fn open_start_menu() {
        std::thread::spawn(|| unsafe {
            keybd_event(VK_LWIN, 0, 0, 0);
            std::thread::sleep(std::time::Duration::from_millis(25));
            keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, 0);
        });
    }

    pub fn open_search() {
        std::thread::spawn(|| unsafe {
            keybd_event(VK_LWIN, 0, 0, 0);
            std::thread::sleep(std::time::Duration::from_millis(20));
            keybd_event(VK_S, 0, 0, 0);
            std::thread::sleep(std::time::Duration::from_millis(25));
            keybd_event(VK_S, 0, KEYEVENTF_KEYUP, 0);
            keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, 0);
        });
    }

    pub fn open_windows_settings(uri: &str) {
        if !uri.starts_with("ms-settings:") { return; }
        let u = uri.to_string();
        std::thread::spawn(move || {
            let _ = std::process::Command::new("cmd")
                .args(["/C", "start", "", &u])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn();
        });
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
                bmi.bmiHeader.biHeight = -h;
                bmi.bmiHeader.biPlanes = 1;
                bmi.bmiHeader.biBitCount = 32;
                bmi.bmiHeader.biCompression = BI_RGB.0;
                let mut px = vec![0u8; (w * h * 4) as usize];
                let dc = GetDC(None);
                let lines = GetDIBits(dc, ii.hbmColor, 0, h as u32, Some(px.as_mut_ptr() as *mut c_void), &mut bmi, DIB_RGB_COLORS);
                ReleaseDC(None, dc);
                if lines != 0 {
                    let has_alpha = px.chunks(4).any(|p| p[3] != 0);
                    for p in px.chunks_mut(4) { p.swap(0, 2); if !has_alpha { p[3] = 255; } }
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
        let out = std::process::Command::new("netsh").args(["wlan", "show", "interfaces"]).creation_flags(CREATE_NO_WINDOW).output().ok()?;
        let text = String::from_utf8_lossy(&out.stdout).to_string();
        if text.trim().is_empty() { return None; }
        let ssid = text.lines().filter_map(|l| { let (k, v) = l.split_once(':')?; (k.trim() == "SSID").then(|| v.trim().to_string()) }).find(|s| !s.is_empty());
        match ssid {
            Some(s) => Some(Wifi { connected: true, ssid: s }),
            None if text.contains("Name") || text.contains("Nama") || text.contains("GUID") => Some(Wifi { connected: false, ssid: String::new() }),
            None => None,
        }
    }

    fn saved_wifi_profiles() -> HashSet<String> {
        let mut set = HashSet::new();
        let Ok(out) = std::process::Command::new("netsh")
            .args(["wlan", "show", "profiles"])
            .creation_flags(CREATE_NO_WINDOW)
            .output() else { return set; };
        let text = String::from_utf8_lossy(&out.stdout);
        for line in text.lines() {
            if let Some((k, v)) = line.split_once(':') {
                let kl = k.to_lowercase();
                if (kl.contains("profile") || kl.contains("profil")) && !v.trim().is_empty() {
                    set.insert(v.trim().to_string());
                }
            }
        }
        set
    }

    pub fn list_wifi_networks() -> Vec<WifiNetwork> {
        let cur_ssid = wifi().filter(|w| w.connected).map(|w| w.ssid).unwrap_or_default();
        let saved = saved_wifi_profiles();
        let Ok(out) = std::process::Command::new("netsh")
            .args(["wlan", "show", "networks", "mode=bssid"])
            .creation_flags(CREATE_NO_WINDOW)
            .output() else { return vec![]; };
        let text = String::from_utf8_lossy(&out.stdout);

        let mut map: HashMap<String, WifiNetwork> = HashMap::new();
        let mut active_ssid: Option<String> = None;

        for line in text.lines() {
            let Some((k_raw, v_raw)) = line.split_once(':') else { continue };
            let k = k_raw.trim();
            let v = v_raw.trim();
            let kl = k.to_lowercase();

            if kl.starts_with("ssid ") && !kl.starts_with("bssid") {
                if v.is_empty() {
                    active_ssid = None;
                } else {
                    active_ssid = Some(v.to_string());
                    map.entry(v.to_string()).or_insert_with(|| WifiNetwork {
                        ssid: v.to_string(),
                        signal: 0,
                        secured: true,
                        connected: v == cur_ssid,
                        saved: saved.contains(v),
                    });
                }
            } else if kl.starts_with("authentication") || kl.starts_with("autentikasi") {
                let vl = v.to_lowercase();
                let is_secured = !(vl.contains("open") || vl.contains("terbuka"));
                if let Some(ref s) = active_ssid {
                    if let Some(entry) = map.get_mut(s) {
                        entry.secured = is_secured;
                    }
                }
            } else if kl.starts_with("signal") || kl.starts_with("sinyal") {
                let pct = v.trim_end_matches('%').trim().parse::<u32>().unwrap_or(0);
                if let Some(ref s) = active_ssid {
                    if let Some(entry) = map.get_mut(s) {
                        if pct > entry.signal { entry.signal = pct; }
                    }
                }
            }
        }

        if !cur_ssid.is_empty() && !map.contains_key(&cur_ssid) {
            map.insert(cur_ssid.clone(), WifiNetwork {
                ssid: cur_ssid.clone(),
                signal: 100,
                secured: true,
                connected: true,
                saved: saved.contains(&cur_ssid),
            });
        }

        let mut list: Vec<WifiNetwork> = map.into_values().collect();
        list.sort_by(|a, b| b.connected.cmp(&a.connected).then(b.saved.cmp(&a.saved)).then(b.signal.cmp(&a.signal)));
        list
    }

    fn xml_escape(s: &str) -> String {
        s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;")
    }

    pub fn connect_wifi(ssid: &str, password: Option<&str>) -> Result<String, String> {
        let clean_ssid = ssid.trim();
        if clean_ssid.is_empty() { return Err("SSID kosong".into()); }

        if let Some(pw) = password.filter(|p| !p.is_empty()) {
            let ssid_esc = xml_escape(clean_ssid);
            let pw_esc = xml_escape(pw);
            let xml = format!(
                r#"<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>{ssid_esc}</name>
  <SSIDConfig><SSID><name>{ssid_esc}</name></SSID></SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>auto</connectionMode>
  <MSM><security>
    <authEncryption><authentication>WPA2PSK</authentication><encryption>AES</encryption><useOneX>false</useOneX></authEncryption>
    <sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>{pw_esc}</keyMaterial></sharedKey>
  </security></MSM>
</WLANProfile>"#
            );
            let tmp = std::env::temp_dir().join(format!("pegdock_wlan_{}.xml", now_ms()));
            std::fs::write(&tmp, xml).map_err(|e| e.to_string())?;
            let add_out = std::process::Command::new("netsh")
                .args(["wlan", "add", "profile", &format!("filename={}", tmp.display()), "user=current"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            let _ = std::fs::remove_file(&tmp);
            let add_out = add_out.map_err(|e| e.to_string())?;
            if !add_out.status.success() {
                return Err(String::from_utf8_lossy(&add_out.stdout).trim().to_string());
            }
        }

        let out = std::process::Command::new("netsh")
            .args(["wlan", "connect", &format!("name={clean_ssid}")])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() {
            Ok(format!("Menyambungkan ke {clean_ssid}…"))
        } else {
            let msg = String::from_utf8_lossy(&out.stdout).trim().to_string();
            Err(if msg.is_empty() { "Gagal menyambungkan Wi-Fi.".into() } else { msg })
        }
    }

    pub fn disconnect_wifi() -> Result<(), String> {
        let out = std::process::Command::new("netsh")
            .args(["wlan", "disconnect"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() { Ok(()) } else { Err("Gagal memutus Wi-Fi.".into()) }
    }

    unsafe fn set_tray_windows_visible(show: bool) {
        let cmd = if show { SW_SHOW } else { SW_HIDE };
        if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()) {
            let _ = ShowWindow(tb, cmd);
        }
        let mut sec = HWND(std::ptr::null_mut());
        loop {
            match FindWindowExW(None, sec, w!("Shell_SecondaryTrayWnd"), PCWSTR::null()) {
                Ok(found) if !found.0.is_null() => {
                    let _ = ShowWindow(found, cmd);
                    sec = found;
                }
                _ => break,
            }
        }
    }

    static WATCHDOG_SPAWNED: AtomicBool = AtomicBool::new(false);

    fn spawn_taskbar_watchdog(orig_state: u32) {
        if WATCHDOG_SPAWNED.swap(true, Ordering::SeqCst) { return; }
        let Ok(exe) = std::env::current_exe() else { return };
        let pid = std::process::id().to_string();
        let state_str = orig_state.to_string();
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
        let spawned = std::process::Command::new(&exe)
            .args(["--taskbar-watchdog", &pid, &state_str])
            .creation_flags(DETACHED_PROCESS | CREATE_NO_WINDOW | CREATE_BREAKAWAY_FROM_JOB)
            .spawn()
            .or_else(|_| {
                std::process::Command::new(&exe)
                    .args(["--taskbar-watchdog", &pid, &state_str])
                    .creation_flags(DETACHED_PROCESS | CREATE_NO_WINDOW)
                    .spawn()
            });
        if spawned.is_err() {
            WATCHDOG_SPAWNED.store(false, Ordering::SeqCst);
        }
    }

    pub fn run_taskbar_watchdog(pid: u32, orig_state: u32) {
        unsafe {
            if let Ok(h) = OpenProcess(PROCESS_SYNCHRONIZE, false, pid) {
                let _ = WaitForSingleObject(h, INFINITE);
                let _ = CloseHandle(h);
            }
            if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()) {
                let mut abd = APPBARDATA {
                    cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                    hWnd: tb,
                    lParam: LPARAM(orig_state as isize),
                    ..Default::default()
                };
                SHAppBarMessage(ABM_SETSTATE, &mut abd);
            }
            set_tray_windows_visible(true);
        }
    }

    pub fn taskbar_hidden(hidden: bool) {
        WANT_HIDDEN.store(hidden, Ordering::SeqCst);
        unsafe {
            let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()) else { return };
            let mut abd = APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, hWnd: tb, ..Default::default() };
            let cur = SHAppBarMessage(ABM_GETSTATE, &mut abd) as u32;
            if ORIG_TASKBAR.load(Ordering::SeqCst) == u32::MAX { ORIG_TASKBAR.store(cur, Ordering::SeqCst); }
            let orig = ORIG_TASKBAR.load(Ordering::SeqCst);
            if hidden {
                spawn_taskbar_watchdog(orig);
            }
            let want = if hidden { orig | ABS_AUTOHIDE } else { orig };
            abd.lParam = LPARAM(want as isize);
            SHAppBarMessage(ABM_SETSTATE, &mut abd);
            set_tray_windows_visible(!hidden);
        }
    }

    pub fn enforce_taskbar_hidden() {
        if !WANT_HIDDEN.load(Ordering::SeqCst) { return; }
        unsafe {
            if let Ok(tb) = FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()) {
                if IsWindowVisible(tb).as_bool() {
                    let _ = ShowWindow(tb, SW_HIDE);
                }
            }
        }
    }

    pub fn restore_taskbar() {
        WANT_HIDDEN.store(false, Ordering::SeqCst);
        unsafe { set_tray_windows_visible(true); }
        if ORIG_TASKBAR.load(Ordering::SeqCst) != u32::MAX { taskbar_hidden(false); }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;
    pub fn list_windows() -> Vec<OpenWindow> { vec![] }
    pub fn activate(_: isize) {}
    pub fn toggle_or_activate(_: isize) -> bool { false }
    pub fn record_foreground() {}
    pub fn close(_: isize) -> Result<(), String> { Ok(()) }
    pub fn kill_process(_: isize) -> Result<(), String> { Ok(()) }
    pub fn icon(_: &str) -> Option<String> { None }
    pub fn window_preview(_: isize) -> Option<String> { None }
    pub fn open_start_menu() {}
    pub fn open_search() {}
    pub fn open_windows_settings(_: &str) {}
    pub fn status() -> Status {
        let cap = std::fs::read_to_string("/sys/class/power_supply/BAT0/capacity").ok().and_then(|s| s.trim().parse::<u32>().ok());
        let charging = std::fs::read_to_string("/sys/class/power_supply/BAT0/status").map(|s| s.trim() == "Charging").unwrap_or(false);
        Status { battery: cap.map(|percent| Battery { percent, charging }), volume: None, wifi: None }
    }
    pub fn set_volume(_: f32, _: bool) {}
    pub fn list_wifi_networks() -> Vec<WifiNetwork> { vec![] }
    pub fn connect_wifi(_: &str, _: Option<&str>) -> Result<String, String> { Err("Hanya tersedia di Windows".into()) }
    pub fn disconnect_wifi() -> Result<(), String> { Ok(()) }
    pub fn taskbar_hidden(_: bool) {}
    pub fn enforce_taskbar_hidden() {}
    pub fn restore_taskbar() {}
    pub fn run_taskbar_watchdog(_: u32, _: u32) {}
}
