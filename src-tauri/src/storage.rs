use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

pub struct DataDir(pub PathBuf);
pub static IMPORTED: AtomicBool = AtomicBool::new(false);
static LOAD_FAILED: AtomicBool = AtomicBool::new(false);
static DATA_DIR: OnceLock<PathBuf> = OnceLock::new();

pub fn ensure_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(p) = DATA_DIR.get() {
        return Ok(p.clone());
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    for sub in ["backups", "photos", "audio", "cache", "logs", "exports"] {
        fs::create_dir_all(dir.join(sub)).map_err(|e| e.to_string())?;
    }
    migrate_old_data(&dir);
    let _ = DATA_DIR.set(dir.clone());
    Ok(dir)
}

fn log_startup(dir: &Path, msg: &str) {
    let ts = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(dir.join("logs").join("startup.log")) {
        let _ = writeln!(f, "[{ts}] {msg}");
    }
}

const BACKUPS: usize = 5;
const BACKUP_EVERY: Duration = Duration::from_secs(10 * 60);

pub fn init(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let dir = ensure_dir(app)?;
    app.manage(DataDir(dir));
    Ok(())
}

fn migrate_old_data(new_dir: &Path) {
    if new_dir.join("state.json").exists() { return; }
    let Some(parent) = new_dir.parent() else { return };
    let old = parent.join("app.pelanpelan.desktop");
    if !old.join("state.json").exists() { return; }
    fn copy(from: &Path, to: &Path) {
        let _ = fs::create_dir_all(to);
        if let Ok(rd) = fs::read_dir(from) {
            for e in rd.flatten() {
                let (src, dst) = (e.path(), to.join(e.file_name()));
                if src.is_dir() { copy(&src, &dst) } else { let _ = fs::copy(&src, &dst); }
            }
        }
    }
    copy(&old, new_dir);
}

fn valid_json(s: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(s).is_ok()
}

#[derive(Serialize)]
pub struct Loaded {
    json: Option<String>,
    recovered: bool,
}

pub fn load_from(dir: &Path) -> Loaded {
    let main = dir.join("state.json");
    if let Ok(s) = fs::read_to_string(&main) {
        if valid_json(&s) {
            return Loaded { json: Some(s), recovered: false };
        }
    }
    let had_main = main.exists();
    for i in 1..=BACKUPS {
        if let Ok(s) = fs::read_to_string(dir.join("backups").join(format!("state-{i}.json"))) {
            if valid_json(&s) {
                let _ = fs::write(&main, &s);
                return Loaded { json: Some(s), recovered: had_main };
            }
        }
    }
    Loaded { json: None, recovered: false }
}

pub fn read_monitor(dir: &Path) -> usize {
    load_from(dir)
        .json
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .and_then(|v| v["settings"]["monitor"].as_u64())
        .unwrap_or(0) as usize
}

pub fn pinned_paths(dir: &Path) -> Vec<String> {
    load_from(dir)
        .json
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
        .map(|v| {
            let mut out: Vec<String> = Vec::new();
            for key in [&v["pins"], &v["dock"]["apps"]] {
                if let Some(a) = key.as_array() {
                    out.extend(a.iter().filter_map(|p| p["path"].as_str().map(String::from)));
                }
            }
            out
        })
        .unwrap_or_default()
}

#[tauri::command]
pub fn load_state(app: AppHandle) -> Loaded {
    let Ok(dir) = ensure_dir(&app) else {
        LOAD_FAILED.store(true, Ordering::SeqCst);
        return Loaded { json: None, recovered: false };
    };
    let main = dir.join("state.json");
    match fs::read_to_string(&main) {
        Ok(s) if valid_json(&s) => {
            LOAD_FAILED.store(false, Ordering::SeqCst);
            log_startup(&dir, &format!("load_state ok main len={}", s.len()));
            return Loaded { json: Some(s), recovered: false };
        }
        Ok(s) => log_startup(&dir, &format!("load_state main invalid json len={}", s.len())),
        Err(e) if main.exists() => log_startup(&dir, &format!("load_state main read err: {e}")),
        Err(_) => {}
    }

    let had_main = main.exists();
    for i in 1..=BACKUPS {
        let bp = dir.join("backups").join(format!("state-{i}.json"));
        if let Ok(s) = fs::read_to_string(&bp) {
            if valid_json(&s) {
                LOAD_FAILED.store(false, Ordering::SeqCst);
                let _ = fs::write(&main, &s);
                log_startup(&dir, &format!("load_state recovered from state-{i}.json len={}", s.len()));
                return Loaded { json: Some(s), recovered: had_main };
            }
        }
    }

    if had_main {
        LOAD_FAILED.store(true, Ordering::SeqCst);
        log_startup(&dir, "load_state FAILED: main and backups unreadable/invalid");
    } else {
        LOAD_FAILED.store(false, Ordering::SeqCst);
        log_startup(&dir, "load_state fresh start (no state.json)");
    }
    Loaded { json: None, recovered: false }
}

#[tauri::command]
pub fn log_startup_error(app: AppHandle, msg: String) {
    LOAD_FAILED.store(true, Ordering::SeqCst);
    if let Ok(dir) = ensure_dir(&app) {
        log_startup(&dir, &format!("frontend load_state error: {msg}"));
    }
}

fn rotate_backups(dir: &Path) {
    let b = dir.join("backups");
    let newest = b.join("state-1.json");
    let fresh = fs::metadata(&newest)
        .and_then(|m| m.modified())
        .map(|t| SystemTime::now().duration_since(t).unwrap_or_default() < BACKUP_EVERY)
        .unwrap_or(false);
    if fresh || !dir.join("state.json").exists() {
        return;
    }
    for i in (1..BACKUPS).rev() {
        let from = b.join(format!("state-{i}.json"));
        if from.exists() {
            let _ = fs::rename(&from, b.join(format!("state-{}.json", i + 1)));
        }
    }
    // Tulis ulang konten agar mtime backup memakai waktu sekarang, bukan mtime file sumber
    if let Ok(bytes) = fs::read(dir.join("state.json")) {
        let _ = fs::write(&newest, bytes);
    }
}

#[tauri::command]
pub fn save_state(app: AppHandle, json: String) -> Result<(), String> {
    if IMPORTED.load(Ordering::SeqCst) {
        return Ok(());
    }
    let dir = ensure_dir(&app)?;
    if LOAD_FAILED.load(Ordering::SeqCst) {
        log_startup(&dir, "save_state blocked due to earlier load failure");
        return Err("penyimpanan diblokir karena gagal membaca state awal".into());
    }
    if !valid_json(&json) {
        return Err("JSON tidak valid".into());
    }
    let d = &dir;
    let tmp = d.join("state.json.tmp");
    {
        let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    rotate_backups(d);
    fs::rename(&tmp, d.join("state.json")).map_err(|e| e.to_string())?;
    Ok(())
}

fn safe_name(name: &str) -> Result<String, String> {
    let ok = !name.is_empty()
        && name.len() < 120
        && !name.contains(['/', '\\', ':'])
        && !name.contains("..");
    if ok { Ok(name.to_string()) } else { Err("nama tidak valid".into()) }
}

#[tauri::command]
pub fn read_cache(app: AppHandle, name: String) -> Result<Option<String>, String> {
    let n = safe_name(&name)?;
    let dir = ensure_dir(&app)?;
    Ok(fs::read_to_string(dir.join("cache").join(format!("{n}.txt"))).ok())
}

#[tauri::command]
pub fn write_cache(app: AppHandle, name: String, text: String) -> Result<(), String> {
    let n = safe_name(&name)?;
    let dir = ensure_dir(&app)?;
    fs::write(dir.join("cache").join(format!("{n}.txt")), text).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn read_app_file(app: AppHandle, sub: String, name: String) -> Result<tauri::ipc::Response, String> {
    if sub != "photos" && sub != "audio" {
        return Err("folder tidak diizinkan".into());
    }
    let n = safe_name(&name)?;
    let dir = ensure_dir(&app)?;
    let bytes = fs::read(dir.join(&sub).join(n)).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub async fn import_audio(app: AppHandle, path: String) -> Result<String, String> {
    let dir = ensure_dir(&app)?;
    let src = PathBuf::from(&path);
    let base = src.file_name().and_then(|s| s.to_str()).ok_or("path tidak valid")?.to_string();
    let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    if !["mp3", "ogg", "wav", "flac", "m4a"].contains(&ext.as_str()) {
        return Err("format audio tidak didukung".into());
    }
    let name = safe_name(&base)?;
    fs::copy(&src, dir.join("audio").join(&name)).map_err(|e| e.to_string())?;
    Ok(name)
}

#[tauri::command]
pub fn export_text(app: AppHandle, name: String, content: String) -> Result<String, String> {
    let n = safe_name(&name)?;
    let dir = ensure_dir(&app)?;
    let p = dir.join("exports").join(n);
    fs::write(&p, content).map_err(|e| e.to_string())?;
    let _ = app.opener().reveal_item_in_dir(&p);
    Ok(p.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn open_data_dir(app: AppHandle) -> Result<(), String> {
    let dir = ensure_dir(&app)?;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}
