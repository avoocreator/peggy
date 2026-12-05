//! Jendela papan (selalu di dasar, di atas wallpaper) dan jendela Quick Capture.
//! Perilaku khusus Windows (Win+D, multi-monitor, DPI) perlu diuji di perangkat nyata.
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Window, WindowEvent};

use crate::storage::{read_monitor, DataDir};

const MAIN: &str = "main";
const CAPTURE: &str = "capture";
/// true = papan sengaja dibawa ke depan (hotkey/tray); keeper tidak boleh menurunkannya.
static FRONT: AtomicBool = AtomicBool::new(false);
static HIDDEN: AtomicBool = AtomicBool::new(false);

fn place(app: &AppHandle, index: usize) {
    let Some(win) = app.get_webview_window(MAIN) else { return };
    let mons = win.available_monitors().unwrap_or_default();
    let mon = mons.get(index).cloned().or_else(|| win.primary_monitor().ok().flatten());
    if let Some(m) = mon {
        // Layar penuh (menutupi area taskbar), bukan work_area, supaya papan 16:9 pas tanpa pita kosong.
        let _ = win.set_position(PhysicalPosition::new(m.position().x, m.position().y));
        let _ = win.set_size(PhysicalSize::new(m.size().width, m.size().height));
    }
}

fn to_back(app: &AppHandle) {
    FRONT.store(false, Ordering::SeqCst);
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.set_always_on_top(false);
        let _ = w.set_always_on_bottom(true);
    }
    let _ = app.emit("board:front", false);
}

fn to_front(app: &AppHandle) {
    let Some(w) = app.get_webview_window(MAIN) else { return };
    FRONT.store(true, Ordering::SeqCst);
    HIDDEN.store(false, Ordering::SeqCst);
    let _ = w.set_always_on_bottom(false);
    let _ = w.show();
    let _ = w.unminimize();
    // Tetap topmost selama papan di depan: menutupi taskbar penuh. Kembali ke dasar saat fokus hilang.
    let _ = w.set_always_on_top(true);
    let _ = w.set_focus();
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
    // Keeper: setelah Win+D / minimize, kembalikan papan ke dasar.
    // Hanya Windows: di Linux, memanggil ulang tiap detik bisa mengganggu window manager.
    #[cfg(windows)]
    let h = app.clone();
    #[cfg(windows)]
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(1500));
        if HIDDEN.load(Ordering::SeqCst) || FRONT.load(Ordering::SeqCst) {
            continue;
        }
        if let Some(w) = h.get_webview_window(MAIN) {
            if w.is_minimized().unwrap_or(false) {
                let _ = w.unminimize();
            }
            if !w.is_visible().unwrap_or(true) {
                let _ = w.show();
            }
            let _ = w.set_always_on_bottom(true);
        }
    });
    Ok(())
}

pub fn on_window_event(win: &Window, event: &WindowEvent) {
    let app = win.app_handle();
    match (win.label(), event) {
        // Papan tidak pernah ditutup lewat Alt+F4: cukup disembunyikan ke tray.
        (MAIN, WindowEvent::CloseRequested { api, .. }) => {
            api.prevent_close();
            hide_board(app);
        }
        // Setelah kehilangan fokus, papan kembali ke dasar.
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
