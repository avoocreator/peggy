use serde::Serialize;
use serde_json::Value;
use std::process::Command;
use std::time::Duration;

#[derive(Serialize, Clone)]
pub struct SpotifyTrack {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub duration_ms: u64,
    pub uri: String,
    pub web_url: String,
    pub explicit: bool,
}

#[derive(Serialize, Clone)]
pub struct SpotifyPlaylist {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub cover: String,
    pub uri: String,
    pub web_url: String,
    pub tracks: Vec<SpotifyTrack>,
}

fn parse_spotify_input(input: &str) -> Option<(String, String)> {
    let raw = input.trim();
    if raw.is_empty() {
        return None;
    }
    if let Some(rest) = raw.strip_prefix("spotify:") {
        let mut parts = rest.split(':');
        let kind = parts.next()?.to_ascii_lowercase();
        let id = parts.next()?.split(['?', '&', '/']).next()?.trim();
        if matches!(kind.as_str(), "playlist" | "album") && valid_id(id) {
            return Some((kind, id.to_string()));
        }
        return None;
    }
    for kind in ["playlist", "album"] {
        let needle = format!("/{}/", kind);
        if let Some(idx) = raw.find(&needle) {
            let after = &raw[idx + needle.len()..];
            let id = after.split(['?', '&', '/', '#']).next().unwrap_or("").trim();
            if valid_id(id) {
                return Some((kind.to_string(), id.to_string()));
            }
        }
    }
    if valid_id(raw) && raw.len() >= 16 {
        return Some(("playlist".to_string(), raw.to_string()));
    }
    None
}

fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric())
}

fn clean_text(s: &str) -> String {
    s.replace('\u{00a0}', " ").trim().to_string()
}

fn extract_next_data(html: &str) -> Option<&str> {
    let marker = "id=\"__NEXT_DATA__\"";
    let pos = html.find(marker)?;
    let after = &html[pos..];
    let gt = after.find('>')?;
    let body = &after[gt + 1..];
    let end = body.find("</script>")?;
    Some(body[..end].trim())
}

fn pick_cover(entity: &Value) -> String {
    if let Some(arr) = entity.pointer("/visualIdentity/image").and_then(|v| v.as_array()) {
        if let Some(url) = arr
            .iter()
            .filter_map(|it| {
                let u = it.get("url")?.as_str()?;
                let w = it.get("maxWidth").and_then(|v| v.as_u64()).unwrap_or(0);
                Some((w, u))
            })
            .max_by_key(|(w, _)| *w)
            .map(|(_, u)| u)
        {
            return url.to_string();
        }
    }
    if let Some(arr) = entity.pointer("/coverArt/sources").and_then(|v| v.as_array()) {
        if let Some(url) = arr.first().and_then(|it| it.get("url")).and_then(|v| v.as_str()) {
            return url.to_string();
        }
    }
    String::new()
}

#[tauri::command]
pub async fn fetch_spotify_playlist(url: String) -> Result<SpotifyPlaylist, String> {
    let Some((kind, id)) = parse_spotify_input(&url) else {
        return Err("Tautan Spotify tidak valid. Tempel link playlist atau album Spotify publik.".into());
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
        .build()
        .map_err(|_| "Gagal menyiapkan koneksi HTTP.".to_string())?;

    let embed_url = format!("https://open.spotify.com/embed/{}/{}", kind, id);
    let web_url = format!("https://open.spotify.com/{}/{}", kind, id);
    let uri = format!("spotify:{}:{}", kind, id);

    let resp = client
        .get(&embed_url)
        .header("Accept", "text/html,application/xhtml+xml")
        .header("Accept-Language", "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7")
        .send()
        .await
        .map_err(|e| {
            if e.is_timeout() {
                "Koneksi ke Spotify timeout.".to_string()
            } else {
                "Tidak bisa terhubung ke Spotify.".to_string()
            }
        })?;

    if resp.status().as_u16() == 404 {
        return Err("Playlist tidak ditemukan atau masih bersifat privat.".into());
    }
    if !resp.status().is_success() {
        return Err(format!("Spotify mengembalikan HTTP {}.", resp.status().as_u16()));
    }

    let html = resp.text().await.unwrap_or_default();

    if let Some(json_str) = extract_next_data(&html) {
        if let Ok(json) = serde_json::from_str::<Value>(json_str) {
            if let Some(entity) = json.pointer("/props/pageProps/state/data/entity") {
                let title = entity
                    .get("name")
                    .or_else(|| entity.get("title"))
                    .and_then(|v| v.as_str())
                    .map(clean_text)
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Playlist Spotify".to_string());

                let subtitle = entity
                    .get("subtitle")
                    .and_then(|v| v.as_str())
                    .map(clean_text)
                    .unwrap_or_default();

                let cover = pick_cover(entity);

                let tracks: Vec<SpotifyTrack> = entity
                    .get("trackList")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|t| {
                                let t_title = t.get("title")?.as_str().map(clean_text)?;
                                let artist = t
                                    .get("subtitle")
                                    .and_then(|v| v.as_str())
                                    .map(clean_text)
                                    .unwrap_or_default();
                                let t_uri = t
                                    .get("uri")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("")
                                    .to_string();
                                let tid = t_uri.rsplit(':').next().unwrap_or("").to_string();
                                if tid.is_empty() {
                                    return None;
                                }
                                let duration_ms =
                                    t.get("duration").and_then(|v| v.as_u64()).unwrap_or(0);
                                let explicit = t
                                    .get("isExplicit")
                                    .and_then(|v| v.as_bool())
                                    .unwrap_or(false);
                                Some(SpotifyTrack {
                                    web_url: format!("https://open.spotify.com/track/{}", tid),
                                    id: tid,
                                    title: t_title,
                                    artist,
                                    duration_ms,
                                    uri: t_uri,
                                    explicit,
                                })
                            })
                            .collect()
                    })
                    .unwrap_or_default();

                return Ok(SpotifyPlaylist {
                    id,
                    kind,
                    title,
                    subtitle,
                    cover,
                    uri,
                    web_url,
                    tracks,
                });
            }
        }
    }

    let oembed_url = format!("https://open.spotify.com/oembed?url={}", web_url);
    if let Ok(r2) = client.get(&oembed_url).send().await {
        if r2.status().is_success() {
            if let Ok(txt) = r2.text().await {
                if let Ok(j) = serde_json::from_str::<Value>(&txt) {
                    let title = j
                        .get("title")
                        .and_then(|v| v.as_str())
                        .map(clean_text)
                        .unwrap_or_else(|| "Playlist Spotify".to_string());
                    let cover = j
                        .get("thumbnail_url")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    return Ok(SpotifyPlaylist {
                        id,
                        kind,
                        title,
                        subtitle: "Spotify".to_string(),
                        cover,
                        uri,
                        web_url,
                        tracks: vec![],
                    });
                }
            }
        }
    }

    Err("Gagal membaca isi playlist. Pastikan playlist bersifat publik di Spotify.".into())
}

fn valid_spotify_uri(uri: &str) -> bool {
    if let Some(rest) = uri.strip_prefix("spotify:") {
        let mut parts = rest.split(':');
        let Some(kind) = parts.next() else { return false };
        let Some(id) = parts.next() else { return false };
        return parts.next().is_none()
            && matches!(kind, "playlist" | "album" | "track")
            && valid_id(id);
    }
    false
}

#[tauri::command]
pub async fn open_spotify_uri(uri: String) -> Result<(), String> {
    let trimmed = uri.trim().to_string();
    if !valid_spotify_uri(&trimmed) {
        return Err("URI Spotify tidak valid.".into());
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        Command::new("cmd")
            .args(["/C", "start", "", &trimmed])
            .creation_flags(0x0800_0000)
            .spawn()
            .map_err(|_| "Gagal membuka aplikasi Spotify Desktop.".to_string())?;
        return Ok(());
    }

    #[cfg(not(windows))]
    {
        let _ = trimmed;
        Err("Pembukaan URI Spotify hanya didukung di Windows.".into())
    }
}
