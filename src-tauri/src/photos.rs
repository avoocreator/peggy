//! Impor foto polaroid: salin, kecilkan (sisi terpanjang 800 px), kompres JPEG. File asli tidak disentuh.
use image::codecs::jpeg::JpegEncoder;
use image::GenericImageView;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;

use crate::storage::DataDir;

#[tauri::command]
pub async fn import_photo(dir: State<'_, DataDir>, path: String) -> Result<String, String> {
    let out_dir = dir.0.join("photos");
    tauri::async_runtime::spawn_blocking(move || -> Result<String, String> {
        let img = image::open(&path).map_err(|e| format!("gagal membuka gambar: {e}"))?;
        let (w, h) = img.dimensions();
        let img = if w.max(h) > 800 { img.resize(800, 800, image::imageops::FilterType::Lanczos3) } else { img };
        let rgb = img.to_rgb8();
        let ms = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        let name = format!("{ms}.jpg");
        let mut f = std::fs::File::create(out_dir.join(&name)).map_err(|e| e.to_string())?;
        JpegEncoder::new_with_quality(&mut f, 82)
            .encode_image(&rgb)
            .map_err(|e| e.to_string())?;
        Ok(name)
    })
    .await
    .map_err(|e| e.to_string())?
}
