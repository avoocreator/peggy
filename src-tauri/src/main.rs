// Jangan tampilkan jendela konsol di Windows saat rilis.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // WebKitGTK di Arch/CachyOS (terutama NVIDIA / Wayland) sering menampilkan jendela kosong tanpa ini.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    peg_dock_lib::run()
}
