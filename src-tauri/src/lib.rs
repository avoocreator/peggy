mod calendar;
mod notify;
mod desk;
mod export;
mod extra;
mod files;
mod github;
mod spotify;
mod photos;
mod storage;
mod tray;
mod window;

pub fn run_taskbar_watchdog(pid: u32, orig_state: u32) {
    desk::run_taskbar_watchdog(pid, orig_state);
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) -> Result<(), String> {
    desk::restore_taskbar();
    app.restart()
}

#[tauri::command]
fn exit_app(app: tauri::AppHandle) {
    desk::restore_taskbar();
    app.exit(0);
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            window::show_board(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let handle = app.handle().clone();
            storage::init(&handle)?;
            window::setup(&handle)?;
            tray::setup(&handle)?;
            notify::start(&handle);
            Ok(())
        })
        .on_window_event(|win, event| window::on_window_event(win, event))
        .invoke_handler(tauri::generate_handler![
            storage::load_state,
            storage::log_startup_error,
            storage::save_state,
            storage::read_cache,
            storage::write_cache,
            storage::read_app_file,
            storage::import_audio,
            storage::export_text,
            storage::open_data_dir,
            files::check_paths,
            files::path_kind,
            files::open_pin,
            files::reveal_pin,
            files::open_folder,
            photos::import_photo,
            calendar::fetch_ical,
            github::fetch_github,
            spotify::fetch_spotify_playlist,
            spotify::open_spotify_uri,
            export::export_zip,
            export::import_zip,
            window::toggle_board,
            window::dock_set_expanded,
            window::show_capture,
            window::hide_capture,
            window::list_monitors,
            window::move_to_monitor,
            restart_app,
            exit_app,
            desk::list_windows,
            desk::activate_window,
            desk::toggle_or_activate_window,
            desk::close_window,
            desk::kill_window_process,
            desk::app_icon,
            desk::window_preview,
            desk::open_start_menu,
            desk::open_search,
            desk::get_status,
            desk::set_volume,
            desk::list_wifi_networks,
            desk::connect_wifi,
            desk::disconnect_wifi,
            desk::open_windows_settings,
            desk::set_taskbar_hidden,
            desk::launch_app,
            desk::launch_exe,
            extra::media_info,
            extra::media_cmd,
            extra::get_sysmon,
            extra::quick_state,
            extra::quick_toggle,
        ])
        .build(tauri::generate_context!())
        .expect("gagal membangun Peg-Dock")
        .run(|_app, event| {
            if let tauri::RunEvent::Exit = event { desk::restore_taskbar(); }
        });
}
