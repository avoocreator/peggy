#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() >= 4 && args[1] == "--taskbar-watchdog" {
        if let (Ok(pid), Ok(orig_state)) = (args[2].parse::<u32>(), args[3].parse::<u32>()) {
            peg_dock_lib::run_taskbar_watchdog(pid, orig_state);
            return;
        }
    }

    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    peg_dock_lib::run()
}
