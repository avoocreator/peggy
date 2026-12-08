use std::collections::HashMap;
use std::path::Path;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::storage::{pinned_paths, DataDir};

#[tauri::command]
pub fn check_paths(paths: Vec<String>) -> HashMap<String, bool> {
    paths.into_iter().map(|p| { let ok = Path::new(&p).exists(); (p, ok) }).collect()
}

#[tauri::command]
pub fn path_kind(path: String) -> &'static str {
    let p = Path::new(&path);
    if p.is_dir() { "folder" } else if p.exists() { "file" } else { "missing" }
}

fn allowed(dir: &DataDir, path: &str) -> Result<(), String> {
    if path.contains("..") { return Err("path tidak valid".into()); }
    if pinned_paths(&dir.0).iter().any(|p| p == path) { Ok(()) } else { Err("path tidak ada di daftar pin".into()) }
}

#[tauri::command]
pub fn open_pin(app: AppHandle, dir: State<DataDir>, path: String) -> Result<(), String> {
    allowed(&dir, &path)?;
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reveal_pin(app: AppHandle, dir: State<DataDir>, path: String) -> Result<(), String> {
    allowed(&dir, &path)?;
    app.opener().reveal_item_in_dir(path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_folder(app: AppHandle, path: String) -> Result<(), String> {
    if path.contains("..") { return Err("path tidak valid".into()); }
    if !Path::new(&path).is_dir() { return Err("folder tidak ditemukan".into()); }
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}
