use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::atomic::Ordering;
use tauri::AppHandle;
use zip::write::SimpleFileOptions;

use crate::storage::{ensure_dir, IMPORTED};

fn add_dir(zw: &mut zip::ZipWriter<File>, base: &Path, sub: &str) -> Result<(), String> {
    let dir = base.join(sub);
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            if e.path().is_file() {
                let name = format!("{sub}/{}", e.file_name().to_string_lossy());
                zw.start_file(name, SimpleFileOptions::default()).map_err(|e| e.to_string())?;
                let mut buf = Vec::new();
                File::open(e.path()).and_then(|mut f| f.read_to_end(&mut buf)).map_err(|e| e.to_string())?;
                zw.write_all(&buf).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn export_zip(app: AppHandle, dest: String) -> Result<(), String> {
    let base = ensure_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let f = File::create(&dest).map_err(|e| e.to_string())?;
        let mut zw = zip::ZipWriter::new(f);
        zw.start_file("state.json", SimpleFileOptions::default()).map_err(|e| e.to_string())?;
        let st = fs::read(base.join("state.json")).unwrap_or_else(|_| b"{}".to_vec());
        zw.write_all(&st).map_err(|e| e.to_string())?;
        add_dir(&mut zw, &base, "photos")?;
        add_dir(&mut zw, &base, "audio")?;
        zw.finish().map_err(|e| e.to_string())?;
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn import_zip(app: AppHandle, src: String) -> Result<(), String> {
    let base = ensure_dir(&app)?;
    let r = tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let is_json = Path::new(&src)
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.eq_ignore_ascii_case("json"))
            .unwrap_or(false);
        if is_json {
            let raw = fs::read_to_string(&src).map_err(|e| e.to_string())?;
            let state = raw.trim_start_matches('\u{feff}');
            let val: serde_json::Value = serde_json::from_str(state).map_err(|_| "file json rusak".to_string())?;
            if !val.is_object() {
                return Err("format json tidak valid".into());
            }
            let _ = fs::copy(base.join("state.json"), base.join("backups").join("state-before-import.json"));
            fs::write(base.join("state.json"), state).map_err(|e| e.to_string())?;
            return Ok(());
        }
        let mut za = zip::ZipArchive::new(File::open(&src).map_err(|e| e.to_string())?).map_err(|_| "bukan file zip yang valid".to_string())?;
        let mut state = String::new();
        za.by_name("state.json").map_err(|_| "state.json tidak ada di zip".to_string())?
            .read_to_string(&mut state).map_err(|e| e.to_string())?;
        serde_json::from_str::<serde_json::Value>(&state).map_err(|_| "state.json rusak".to_string())?;
        let _ = fs::copy(base.join("state.json"), base.join("backups").join("state-before-import.json"));
        for i in 0..za.len() {
            let mut e = za.by_index(i).map_err(|e| e.to_string())?;
            let Some(rel) = e.enclosed_name() else { continue };
            let s = rel.to_string_lossy().replace('\\', "/");
            let ok = s.starts_with("photos/") || s.starts_with("audio/");
            if !ok || e.is_dir() { continue; }
            let name = rel.file_name().map(|n| n.to_owned()).ok_or("nama tidak valid")?;
            let sub = if s.starts_with("photos/") { "photos" } else { "audio" };
            let mut buf = Vec::new();
            e.read_to_end(&mut buf).map_err(|e| e.to_string())?;
            fs::write(base.join(sub).join(name), buf).map_err(|e| e.to_string())?;
        }
        fs::write(base.join("state.json"), state).map_err(|e| e.to_string())?;
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?;
    if r.is_ok() {
        IMPORTED.store(true, Ordering::SeqCst);
    }
    r
}
