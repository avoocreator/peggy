use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Clone)]
pub struct SysNotification {
    pub id: String,
    pub app: String,
    pub title: String,
    pub body: String,
    pub timestamp: u64,
}

pub fn restore_native_toasts() {
    #[cfg(windows)]
    imp::set_quiet_hours(false);
}

pub fn start(app: &AppHandle) {
    #[cfg(windows)]
    imp::start(app.clone());
    #[cfg(not(windows))]
    let _ = app;
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::collections::HashSet;
    use std::ffi::c_void;
    use std::path::PathBuf;
    use std::time::{Duration, SystemTime, UNIX_EPOCH};

    #[link(name = "ntdll")]
    extern "system" {
        fn NtUpdateWnfStateData(
            state_name: *const u64,
            buffer: *const c_void,
            length: u32,
            type_id: *const c_void,
            explicit_scope: *const c_void,
            matching_change_stamp: u32,
            check_stamp: u32,
        ) -> i32;
    }

    // Quiet Hours
    const WNF_QUIET_HOURS_PROFILE: u64 = 0x0D83_063E_A3BF_1C75;

    pub fn set_quiet_hours(suppress_banners: bool) {
        let profile: u32 = if suppress_banners { 2 } else { 0 };
        unsafe {
            let _ = NtUpdateWnfStateData(
                &WNF_QUIET_HOURS_PROFILE as *const u64,
                &profile as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
                std::ptr::null(),
                std::ptr::null(),
                0,
                0,
            );
        }
    }

    fn now_ms() -> u64 {
        SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
    }

    fn fnv1a(s: &str) -> u64 {
        let mut h: u64 = 0xcbf29ce484222325;
        for b in s.as_bytes() {
            h ^= *b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
        h
    }

    fn unescape_xml(s: &str) -> String {
        s.replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&apos;", "'")
            .replace("&#39;", "'")
            .replace("&#10;", " ")
            .replace("&#13;", "")
    }

    fn extract_texts(xml: &str) -> Vec<String> {
        let mut out = Vec::new();
        let mut rest = xml;
        while let Some(pos) = rest.find("<text") {
            let after = &rest[pos + 5..];
            let Some(gt) = after.find('>') else { break };
            let content_start = &after[gt + 1..];
            let Some(end) = content_start.find("</text>") else { break };
            let txt = unescape_xml(content_start[..end].trim());
            if !txt.is_empty() {
                out.push(txt);
            }
            rest = &content_start[end + 7..];
        }
        out
    }

    fn guess_app_from_xml(xml: &str) -> String {
        let lower = xml.to_lowercase();
        let known = [
            ("snipping", "Snipping Tool"),
            ("screenclip", "Snipping Tool"),
            ("discord", "Discord"),
            ("whatsapp", "WhatsApp"),
            ("telegram", "Telegram"),
            ("firefox", "Firefox"),
            ("chrome", "Chrome"),
            ("msedge", "Microsoft Edge"),
            ("spotify", "Spotify"),
            ("vscode", "VS Code"),
            ("outlook", "Outlook"),
            ("defender", "Windows Security"),
            ("settings", "Windows Settings"),
            ("store", "Microsoft Store"),
        ];
        for (needle, label) in known {
            if lower.contains(needle) {
                return label.to_string();
            }
        }
        "Windows".to_string()
    }

    fn scan_toasts(bytes: &[u8]) -> Vec<(u64, String, String, String)> {
        let mut out = Vec::new();
        let needle_start = b"<toast";
        let needle_end = b"</toast>";
        let mut i = 0usize;
        while i + needle_start.len() < bytes.len() {
            if &bytes[i..i + needle_start.len()] == needle_start {
                let search_end = (i + 16_384).min(bytes.len());
                if let Some(rel_end) = bytes[i..search_end]
                    .windows(needle_end.len())
                    .position(|w| w == needle_end)
                {
                    let end_idx = i + rel_end + needle_end.len();
                    if let Ok(xml) = std::str::from_utf8(&bytes[i..end_idx]) {
                        let texts = extract_texts(xml);
                        if !texts.is_empty() {
                            let title = texts[0].clone();
                            let body = if texts.len() > 1 { texts[1..].join(" — ") } else { String::new() };
                            let app = guess_app_from_xml(xml);
                            let norm = format!(
                                "{}|{}|{}",
                                app.to_lowercase(),
                                title.split_whitespace().collect::<Vec<_>>().join(" "),
                                body.split_whitespace().collect::<Vec<_>>().join(" ")
                            );
                            let hash = fnv1a(&norm);
                            out.push((hash, app, title, body));
                        }
                    }
                    i = end_idx;
                    continue;
                }
            }
            i += 1;
        }
        out
    }

    fn db_paths() -> Vec<PathBuf> {
        let Ok(local) = std::env::var("LOCALAPPDATA") else { return vec![] };
        let base = PathBuf::from(local).join("Microsoft").join("Windows").join("Notifications");
        vec![base.join("wpndatabase.db"), base.join("wpndatabase.db-wal")]
    }

    fn signature(paths: &[PathBuf]) -> Vec<(u64, u64)> {
        paths
            .iter()
            .map(|p| {
                std::fs::metadata(p)
                    .map(|m| {
                        let len = m.len();
                        let mt = m.modified().ok()
                            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                            .map(|d| d.as_millis() as u64)
                            .unwrap_or(0);
                        (len, mt)
                    })
                    .unwrap_or((0, 0))
            })
            .collect()
    }

    pub fn start(app: AppHandle) {
        set_quiet_hours(true);

        std::thread::spawn(move || {
            let paths = db_paths();
            let mut seen: HashSet<u64> = HashSet::new();
            let mut last_sig = signature(&paths);

            for p in &paths {
                if let Ok(bytes) = std::fs::read(p) {
                    for (h, _, _, _) in scan_toasts(&bytes) {
                        seen.insert(h);
                    }
                }
            }

            loop {
                std::thread::sleep(Duration::from_millis(300));
                let sig = signature(&paths);
                if sig == last_sig {
                    continue;
                }
                last_sig = sig;

                let mut fresh: Vec<SysNotification> = Vec::new();
                for p in &paths {
                    let Ok(bytes) = std::fs::read(p) else { continue };
                    for (h, app_name, title, body) in scan_toasts(&bytes) {
                        if seen.insert(h) {
                            fresh.push(SysNotification {
                                id: format!("n-{:x}-{}", h, now_ms()),
                                app: app_name,
                                title,
                                body,
                                timestamp: now_ms(),
                            });
                        }
                    }
                }

                for n in fresh.into_iter().rev().take(4) {
                    let _ = app.emit("sys:notify", n);
                }
            }
        });
    }
}
