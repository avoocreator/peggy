//! Jendela papan (bertahan saat Win+D di atas wallpaper), jendela Dock overlay (always-on-top + click-through tanpa resize + hot-edge fullscreen),
//! dan jendela Quick Capture.
use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU32, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Window, WindowEvent};

use crate::desk;
use crate::storage::{read_monitor, DataDir};

const MAIN: &str = "main";
const DOCK: &str = "dock";
const CAPTURE: &str = "capture";

const DOCK_COMPACT_H: i32 = 104;
const DOCK_WINDOW_H: i32 = 310;

/// true = papan sengaja dibawa ke depan (hotkey/tray); keeper tidak boleh menurunkannya.
static FRONT: AtomicBool = AtomicBool::new(false);
static HIDDEN: AtomicBool = AtomicBool::new(false);
/// true = dock sedang membuka pratinjau jendela atau menu klik kanan (area atas bar menerima klik).
static DOCK_EXPANDED: AtomicBool = AtomicBool::new(false);
/// true = dock sedang tampil.
static DOCK_SHOWN: AtomicBool = AtomicBool::new(true);
/// true = jendela dock sedang click-through (kursor di area transparan di atas bar).
static DOCK_CLICK_THROUGH: AtomicBool = AtomicBool::new(false);

// Geometri monitor aktif dalam piksel fisik
static MON_X: AtomicI32 = AtomicI32::new(0);
static MON_Y: AtomicI32 = AtomicI32::new(0);
static MON_W: AtomicU32 = AtomicU32::new(1600);
static MON_H: AtomicU32 = AtomicU32::new(900);
static MON_SCALE: AtomicU32 = AtomicU32::new(100); // scale_factor * 100

/// Tinggi jendela dock selalu tetap (DOCK_WINDOW_H) agar tidak pernah resize/kedip saat hover preview.
fn dock_bounds() -> (i32, i32, u32, u32) {
    let mx = MON_X.load(Ordering::SeqCst);
    let my = MON_Y.load(Ordering::SeqCst);
    let mw = MON_W.load(Ordering::SeqCst) as i32;
    let mh = MON_H.load(Ordering::SeqCst) as i32;
    let scale = (MON_SCALE.load(Ordering::SeqCst) as f64) / 100.0;
    let h = (DOCK_WINDOW_H as f64 * scale).round() as i32;
    let max_w = ((1320.0 * scale).round() as i32).min((mw - 20).max(360));
    let x = mx + (mw - max_w) / 2;
    let y = my + mh - h;
    (x, y, max_w as u32, h as u32)
}

fn layout_dock(app: &AppHandle) {
    let (x, y, w, h) = dock_bounds();
    #[cfg(windows)]
    {
        let _ = app;
        win32::set_dock_bounds(x, y, w, h);
    }
    #[cfg(not(windows))]
    {
        let Some(dock) = app.get_webview_window(DOCK) else { return };
        let _ = dock.set_position(PhysicalPosition::new(x, y));
        let _ = dock.set_size(PhysicalSize::new(w, h));
    }
}

fn place(app: &AppHandle, index: usize) {
    let Some(win) = app.get_webview_window(MAIN) else { return };
    let mons = win.available_monitors().unwrap_or_default();
    let mon = mons.get(index).cloned().or_else(|| win.primary_monitor().ok().flatten());
    if let Some(m) = mon {
        MON_X.store(m.position().x, Ordering::SeqCst);
        MON_Y.store(m.position().y, Ordering::SeqCst);
        MON_W.store(m.size().width, Ordering::SeqCst);
        MON_H.store(m.size().height, Ordering::SeqCst);
        MON_SCALE.store((m.scale_factor() * 100.0).round() as u32, Ordering::SeqCst);

        let _ = win.set_position(PhysicalPosition::new(m.position().x, m.position().y));
        let _ = win.set_size(PhysicalSize::new(m.size().width, m.size().height));
        layout_dock(app);
    }
}

#[cfg(windows)]
mod win32 {
    use windows::core::{w, PCWSTR};
    use windows::Win32::Foundation::*;
    use windows::Win32::UI::WindowsAndMessaging::*;

    /// Sematkan owner jendela papan ke Progman agar Windows tidak ikut meminimalkan saat Win+D.
    pub fn attach_to_desktop_owner() {
        unsafe {
            let Ok(main_hwnd) = FindWindowW(PCWSTR::null(), w!("Peg-Dock")) else { return };
            let Ok(progman) = FindWindowW(w!("Progman"), PCWSTR::null()) else { return };
            if main_hwnd.0.is_null() || progman.0.is_null() { return; }
            #[cfg(target_pointer_width = "64")]
            {
                let _ = SetWindowLongPtrW(main_hwnd, GWLP_HWNDPARENT, progman.0 as isize);
            }
            #[cfg(target_pointer_width = "32")]
            {
                let _ = SetWindowLongW(main_hwnd, GWLP_HWNDPARENT, progman.0 as i32);
            }
            let _ = SetWindowPos(
                main_hwnd,
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }

    pub fn keep_main_on_bottom() {
        unsafe {
            let Ok(main_hwnd) = FindWindowW(PCWSTR::null(), w!("Peg-Dock")) else { return };
            let mut changed = false;
            if IsIconic(main_hwnd).as_bool() {
                let _ = ShowWindow(main_hwnd, SW_RESTORE);
                changed = true;
            }
            if !IsWindowVisible(main_hwnd).as_bool() {
                let _ = ShowWindow(main_hwnd, SW_SHOWNOACTIVATE);
                changed = true;
            }
            if changed {
                let _ = SetWindowPos(
                    main_hwnd,
                    HWND_BOTTOM,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                );
            }
        }
    }

    static LAST_DOCK_BOUNDS: std::sync::Mutex<Option<(i32, i32, u32, u32)>> = std::sync::Mutex::new(None);

    /// Ubah posisi dan ukuran Dock dalam satu panggilan SetWindowPos atomik (hanya saat inisialisasi / ganti monitor).
    pub fn set_dock_bounds(x: i32, y: i32, w: u32, h: u32) {
        if let Ok(mut g) = LAST_DOCK_BOUNDS.lock() {
            if *g == Some((x, y, w, h)) { return; }
            *g = Some((x, y, w, h));
        }
        unsafe {
            let Ok(dock_hwnd) = FindWindowW(PCWSTR::null(), w!("Peg-Dock Bar")) else { return };
            let _ = SetWindowPos(
                dock_hwnd,
                HWND::default(),
                x,
                y,
                w as i32,
                h as i32,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
        }
    }

    pub fn raise_dock_topmost() {
        unsafe {
            let Ok(dock_hwnd) = FindWindowW(PCWSTR::null(), w!("Peg-Dock Bar")) else { return };
            let _ = SetWindowPos(
                dock_hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }

    pub fn cursor_pos() -> Option<(i32, i32)> {
        unsafe {
            let mut pt = POINT::default();
            GetCursorPos(&mut pt).ok()?;
            Some((pt.x, pt.y))
        }
    }

    /// True jika ada jendela aplikasi lain (bukan Peg-Dock / Desktop) yang menutupi tepi bawah monitor (maximized/fullscreen).
    pub fn foreground_covers_bottom(mx: i32, my: i32, mw: i32, mh: i32) -> bool {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.0.is_null() || !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
                return false;
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(fg, Some(&mut pid));
            if pid == std::process::id() {
                return false;
            }
            let mut cls = [0u16; 64];
            let n = GetClassNameW(fg, &mut cls) as usize;
            let c = String::from_utf16_lossy(&cls[..n]);
            if c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd" {
                return false;
            }
            let mut r = RECT::default();
            if GetWindowRect(fg, &mut r).is_err() {
                return false;
            }
            let mon_bottom = my + mh;
            let mon_right = mx + mw;
            let covers_y = r.bottom >= mon_bottom - 48 && r.top <= my + 120;
            let covers_x = r.right > mx + 120 && r.left < mon_right - 120;
            covers_y && covers_x
        }
    }
}

fn to_back(app: &AppHandle) {
    FRONT.store(false, Ordering::SeqCst);
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.set_always_on_top(false);
        let _ = w.set_always_on_bottom(true);
    }
    #[cfg(windows)]
    win32::keep_main_on_bottom();
    let _ = app.emit("board:front", false);
}

fn to_front(app: &AppHandle) {
    let Some(w) = app.get_webview_window(MAIN) else { return };
    FRONT.store(true, Ordering::SeqCst);
    HIDDEN.store(false, Ordering::SeqCst);
    let _ = w.set_always_on_bottom(false);
    let _ = w.show();
    let _ = w.unminimize();
    let _ = w.set_always_on_top(true);
    let _ = w.set_focus();
    #[cfg(windows)]
    win32::raise_dock_topmost();
    let _ = app.emit("board:front", true);
    let _ = app.emit("board:visible", true);
}

pub fn show_board(app: &AppHandle) {
    to_front(app);
}

pub fn setup(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let idx = app.state::<DataDir>().0.clone();
    place(app, read_monitor(&idx));
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.show();
        let _ = w.set_always_on_bottom(true);
    }
    if let Some(dock) = app.get_webview_window(DOCK) {
        let _ = dock.set_always_on_top(true);
        let _ = dock.show();
    }

    #[cfg(windows)]
    {
        win32::attach_to_desktop_owner();
        win32::raise_dock_topmost();

        // Keeper papan (tahan Win+D) + penjaga taskbar Windows tetap tersembunyi tanpa spam redraw
        let h_board = app.clone();
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_millis(450));
            desk::enforce_taskbar_hidden();
            if HIDDEN.load(Ordering::SeqCst) || FRONT.load(Ordering::SeqCst) {
                continue;
            }
            win32::keep_main_on_bottom();
            if let Some(w) = h_board.get_webview_window(MAIN) {
                if w.is_minimized().unwrap_or(false) {
                    let _ = w.unminimize();
                }
            }
        });

        // Watcher Dock: kelola click-through (tanpa resize -> nol kedip) + hot-edge reveal saat app fullscreen
        let h_dock = app.clone();
        std::thread::spawn(move || {
            let mut last_hover = Instant::now();
            loop {
                std::thread::sleep(Duration::from_millis(55));
                let Some(dock) = h_dock.get_webview_window(DOCK) else { continue };
                let mx = MON_X.load(Ordering::SeqCst);
                let my = MON_Y.load(Ordering::SeqCst);
                let mw = MON_W.load(Ordering::SeqCst) as i32;
                let mh = MON_H.load(Ordering::SeqCst) as i32;
                let mon_bottom = my + mh;
                let scale = (MON_SCALE.load(Ordering::SeqCst) as f64) / 100.0;
                let compact_h = (DOCK_COMPACT_H as f64 * scale).round() as i32;
                let expanded = DOCK_EXPANDED.load(Ordering::SeqCst);
                let (dx, dy, dw, dh) = dock_bounds();

                let cursor = win32::cursor_pos();

                // Atur click-through area transparan di atas dock tanpa mengubah ukuran HWND
                if let Some((cx, cy)) = cursor {
                    let in_bar_strip = cx >= dx - 12 && cx <= dx + dw as i32 + 12 && cy >= mon_bottom - compact_h && cy <= mon_bottom;
                    let want_passthrough = !expanded && !in_bar_strip;
                    if DOCK_CLICK_THROUGH.swap(want_passthrough, Ordering::SeqCst) != want_passthrough {
                        let _ = dock.set_ignore_cursor_events(want_passthrough);
                    }
                }

                let covered = !FRONT.load(Ordering::SeqCst) && win32::foreground_covers_bottom(mx, my, mw, mh);
                if !covered {
                    if !DOCK_SHOWN.swap(true, Ordering::SeqCst) {
                        let _ = dock.show();
                        win32::raise_dock_topmost();
                    }
                    continue;
                }

                let Some((cx, cy)) = cursor else { continue };
                let in_mon_x = cx >= mx && cx <= mx + mw;
                let in_hot_edge = in_mon_x && cy >= mon_bottom - 4 && cy <= mon_bottom;
                let active_top = if expanded { dy - 8 } else { mon_bottom - compact_h - 8 };
                let in_dock_zone = cx >= dx - 16 && cx <= dx + dw as i32 + 16 && cy >= active_top && cy <= dy + dh as i32;

                if in_hot_edge || (DOCK_SHOWN.load(Ordering::SeqCst) && (in_dock_zone || expanded)) {
                    last_hover = Instant::now();
                    if !DOCK_SHOWN.swap(true, Ordering::SeqCst) {
                        let _ = dock.show();
                        win32::raise_dock_topmost();
                        let _ = h_dock.emit("dock:reveal", true);
                    }
                } else if DOCK_SHOWN.load(Ordering::SeqCst) && last_hover.elapsed() > Duration::from_millis(450) {
                    DOCK_SHOWN.store(false, Ordering::SeqCst);
                    let _ = dock.hide();
                    let _ = h_dock.emit("dock:reveal", false);
                }
            }
        });
    }
    Ok(())
}

pub fn on_window_event(win: &Window, event: &WindowEvent) {
    let app = win.app_handle();
    match (win.label(), event) {
        (MAIN, WindowEvent::CloseRequested { api, .. }) => {
            api.prevent_close();
            hide_board(app);
        }
        (DOCK, WindowEvent::CloseRequested { api, .. }) => {
            api.prevent_close();
        }
        (MAIN, WindowEvent::Focused(false)) => {
            if FRONT.load(Ordering::SeqCst) {
                to_back(app);
            }
        }
        (CAPTURE, WindowEvent::Focused(false)) => {
            let _ = win.hide();
        }
        _ => {}
    }
}

fn hide_board(app: &AppHandle) {
    HIDDEN.store(true, Ordering::SeqCst);
    FRONT.store(false, Ordering::SeqCst);
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.hide();
    }
    let _ = app.emit("board:visible", false);
}

#[tauri::command]
pub fn toggle_board(app: AppHandle) {
    if FRONT.load(Ordering::SeqCst) {
        to_back(&app);
    } else {
        to_front(&app);
    }
}

/// Hanya mengatur mode interaksi area atas dock (click-through vs aktif) tanpa mengubah ukuran jendela -> nol kedip!
#[tauri::command]
pub fn dock_set_expanded(app: AppHandle, expanded: bool) {
    DOCK_EXPANDED.store(expanded, Ordering::SeqCst);
    if expanded {
        if DOCK_CLICK_THROUGH.swap(false, Ordering::SeqCst) {
            if let Some(dock) = app.get_webview_window(DOCK) {
                let _ = dock.set_ignore_cursor_events(false);
            }
        }
    }
}

#[tauri::command]
pub fn show_capture(app: AppHandle) {
    if let Some(w) = app.get_webview_window(CAPTURE) {
        let _ = w.center();
        let _ = w.show();
        let _ = w.set_focus();
        let _ = w.emit("capture:open", ());
    }
}

#[tauri::command]
pub fn hide_capture(app: AppHandle) {
    if let Some(w) = app.get_webview_window(CAPTURE) {
        let _ = w.hide();
    }
}

#[derive(Serialize)]
pub struct MonitorInfo {
    index: usize,
    name: String,
    width: u32,
    height: u32,
    primary: bool,
}

#[tauri::command]
pub fn list_monitors(app: AppHandle) -> Vec<MonitorInfo> {
    let Some(w) = app.get_webview_window(MAIN) else { return vec![] };
    let primary = w.primary_monitor().ok().flatten();
    w.available_monitors()
        .unwrap_or_default()
        .iter()
        .enumerate()
        .map(|(i, m)| MonitorInfo {
            index: i,
            name: m.name().cloned().unwrap_or_else(|| format!("Layar {}", i + 1)),
            width: m.size().width,
            height: m.size().height,
            primary: primary.as_ref().map(|p| p.position() == m.position()).unwrap_or(i == 0),
        })
        .collect()
}

#[tauri::command]
pub fn move_to_monitor(app: AppHandle, index: usize) {
    place(&app, index);
}
