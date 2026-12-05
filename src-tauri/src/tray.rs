//! Ikon tray: tampilkan papan, catatan cepat, keluar.
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::AppHandle;

use crate::window;

pub fn setup(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let show = MenuItem::with_id(app, "show", "Tampilkan papan", true, None::<&str>)?;
    let cap = MenuItem::with_id(app, "capture", "Catat cepat", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &cap, &quit])?;
    let mut b = TrayIconBuilder::new()
        .tooltip("Peg-Dock")
        .menu(&menu)
        .show_menu_on_left_click(cfg!(target_os = "linux"))  // Linux tidak mengirim event klik tray
        .on_menu_event(|app, ev| match ev.id.as_ref() {
            "show" => window::show_board(app),
            "capture" => window::show_capture(app.clone()),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, ev| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                window::show_board(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        b = b.icon(icon.clone());
    }
    b.build(app)?;
    Ok(())
}
