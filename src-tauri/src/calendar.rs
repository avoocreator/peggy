//! Ambil iCal dari Secret URL (tanpa CORS). Parsing dilakukan di frontend.
//! URL tidak pernah ditulis ke log.
use std::time::Duration;

#[tauri::command]
pub async fn fetch_ical(url: String) -> Result<String, String> {
    let u = url.trim().replacen("webcal://", "https://", 1);
    if !u.starts_with("https://") {
        return Err("URL harus diawali https://".into());
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .user_agent("Peg-Dock/0.1")
        .build()
        .map_err(|_| "gagal menyiapkan koneksi".to_string())?;
    let resp = client.get(&u).send().await.map_err(|e| {
        if e.is_timeout() { "timed out".to_string() } else { "network: tidak bisa terhubung".to_string() }
    })?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }
    let bytes = resp.bytes().await.map_err(|_| "network: terputus".to_string())?;
    if bytes.len() > 20 * 1024 * 1024 {
        return Err("file kalender terlalu besar".into());
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}
