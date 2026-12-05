//! Penyimpanan JSON lokal: tulis atomik, backup berputar, pemulihan dari backup,
//! cache terpisah, dan akses terbatas ke folder foto/audio.
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

pub struct DataDir(pub PathBuf);
/// Setelah impor zip, simpanan dari UI lama tidak boleh menimpa data baru sebelum restart.
pub static IMPORTED: AtomicBool = AtomicBool::new(false);

const BACKUPS: usize = 5;
const BACKUP_EVERY: Duration = Duration::from_secs(10 * 60);

pub fn init(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    for sub in ["backups", "photos", "audio", "cache", "logs", "exports"] {
        fs::create_dir_all(dir.join(sub))?;
    }
    migrate_old_data(&dir);
    app.manage(DataDir(dir));
    Ok(())
}

/// Salin data dari nama aplikasi lama (Pelan-Pelan) sekali saja, bila folder baru masih kosong.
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

/// Baca state.json; bila rusak, pakai backup valid terbaru.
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
                // simpan kembali sebagai state.json supaya langkah berikutnya konsisten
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
pub fn load_state(dir: State<DataDir>) -> Loaded {
    load_from(&dir.0)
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
    let _ = fs::copy(dir.join("state.json"), &newest);
}

#[tauri::command]
pub fn save_state(dir: State<DataDir>, json: String) -> Result<(), String> {
    if IMPORTED.load(Ordering::SeqCst) {
        return Ok(());
    }
    if !valid_json(&json) {
        return Err("JSON tidak valid".into());
    }
    let d = &dir.0;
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
pub fn read_cache(dir: State<DataDir>, name: String) -> Result<Option<String>, String> {
    let n = safe_name(&name)?;
    Ok(fs::read_to_string(dir.0.join("cache").join(format!("{n}.txt"))).ok())
}

#[tauri::command]
pub fn write_cache(dir: State<DataDir>, name: String, text: String) -> Result<(), String> {
    let n = safe_name(&name)?;
    fs::write(dir.0.join("cache").join(format!("{n}.txt")), text).map_err(|e| e.to_string())
}

/// Baca byte dari folder foto atau audio saja (tanpa path bebas).
#[tauri::command]
pub fn read_app_file(dir: State<DataDir>, sub: String, name: String) -> Result<tauri::ipc::Response, String> {
    if sub != "photos" && sub != "audio" {
        return Err("folder tidak diizinkan".into());
    }
    let n = safe_name(&name)?;
    let bytes = fs::read(dir.0.join(&sub).join(n)).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Salin audio lokal pilihan pengguna ke folder data. Mengembalikan nama file.
#[tauri::command]
pub async fn import_audio(dir: State<'_, DataDir>, path: String) -> Result<String, String> {
    let src = PathBuf::from(&path);
    let base = src.file_name().and_then(|s| s.to_str()).ok_or("path tidak valid")?.to_string();
    let ext = src.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    if !["mp3", "ogg", "wav", "flac", "m4a"].contains(&ext.as_str()) {
        return Err("format audio tidak didukung".into());
    }
    let name = safe_name(&base)?;
    fs::copy(&src, dir.0.join("audio").join(&name)).map_err(|e| e.to_string())?;
    Ok(name)
}

/// Tulis teks ekspor (mis. jurnal Markdown) ke folder exports dan kembalikan path-nya.
#[tauri::command]
pub fn export_text(app: AppHandle, dir: State<DataDir>, name: String, content: String) -> Result<String, String> {
    let n = safe_name(&name)?;
    let p = dir.0.join("exports").join(n);
    fs::write(&p, content).map_err(|e| e.to_string())?;
    let _ = app.opener().reveal_item_in_dir(&p);
    Ok(p.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn open_data_dir(app: AppHandle, dir: State<DataDir>) -> Result<(), String> {
    app.opener().open_path(dir.0.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())
}
