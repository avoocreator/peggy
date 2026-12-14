use base64::Engine;
use serde::Serialize;
use serde_json::Value;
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

fn pick_cover_url(entity: &Value) -> String {
    if let Some(arr) = entity.pointer("/visualIdentity/image").and_then(|v| v.as_array()) {
        let mut imgs: Vec<(u64, &str)> = arr
            .iter()
            .filter_map(|it| {
                let u = it.get("url")?.as_str()?;
                let w = it.get("maxWidth").and_then(|v| v.as_u64()).unwrap_or(0);
                Some((w, u))
            })
            .collect();
        imgs.sort_by_key(|(w, _)| *w);
        if let Some((_, u)) = imgs.iter().find(|(w, _)| *w >= 200).or_else(|| imgs.last()) {
            return (*u).to_string();
        }
    }
    if let Some(arr) = entity.pointer("/coverArt/sources").and_then(|v| v.as_array()) {
        if let Some(url) = arr.first().and_then(|it| it.get("url")).and_then(|v| v.as_str()) {
            return url.to_string();
        }
    }
    if let Some(arr) = entity.get("images").and_then(|v| v.as_array()) {
        if let Some(url) = arr.first().and_then(|it| it.get("url")).and_then(|v| v.as_str()) {
            return url.to_string();
        }
    }
    String::new()
}

async fn fetch_oembed_meta(client: &reqwest::Client, web_url: &str) -> (String, String) {
    let oembed_url = format!("https://open.spotify.com/oembed?url={}", web_url);
    if let Ok(r) = client.get(&oembed_url).send().await {
        if r.status().is_success() {
            if let Ok(txt) = r.text().await {
                if let Ok(j) = serde_json::from_str::<Value>(&txt) {
                    let title = j
                        .get("title")
                        .and_then(|v| v.as_str())
                        .map(clean_text)
                        .unwrap_or_default();
                    let thumb = j
                        .get("thumbnail_url")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    return (title, thumb);
                }
            }
        }
    }
    (String::new(), String::new())
}

async fn fetch_cover_data_uri(client: &reqwest::Client, url: &str) -> String {
    if url.is_empty() {
        return String::new();
    }
    if let Ok(resp) = client.get(url).send().await {
        if resp.status().is_success() {
            let mime = resp
                .headers()
                .get("content-type")
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.split(';').next())
                .unwrap_or("image/jpeg")
                .to_string();
            if let Ok(bytes) = resp.bytes().await {
                if !bytes.is_empty() && bytes.len() <= 800_000 {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                    return format!("data:{};base64,{}", mime, b64);
                }
            }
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

                let mut cover_url = pick_cover_url(entity);
                if cover_url.is_empty() {
                    let (_, thumb) = fetch_oembed_meta(&client, &web_url).await;
                    cover_url = thumb;
                }
                let cover = fetch_cover_data_uri(&client, &cover_url).await;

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

    let (oe_title, oe_thumb) = fetch_oembed_meta(&client, &web_url).await;
    if !oe_title.is_empty() || !oe_thumb.is_empty() {
        let cover = fetch_cover_data_uri(&client, &oe_thumb).await;
        return Ok(SpotifyPlaylist {
            id,
            kind,
            title: if oe_title.is_empty() { "Playlist Spotify".to_string() } else { oe_title },
            subtitle: String::new(),
            cover,
            uri,
            web_url,
            tracks: vec![],
        });
    }

    Err("Gagal membaca isi playlist. Pastikan playlist bersifat publik di Spotify.".into())
}

fn valid_spotify_uri(uri: &str) -> bool {
    if let Some(rest) = uri.strip_prefix("spotify:") {
        let mut parts = rest.split(':');
        let Some(kind) = parts.next() else { return false };
        let Some(id) = parts.next() else { return false };
        let opt_play = parts.next();
        let ok_tail = opt_play.is_none() || (opt_play == Some("play") && parts.next().is_none());
        return ok_tail && matches!(kind, "playlist" | "album" | "track") && valid_id(id);
    }
    false
}

#[cfg(windows)]
#[derive(Clone, Default)]
struct SmtcSnap {
    title: String,
    artist: String,
    playing: bool,
}

#[cfg(windows)]
fn normalize_play_uri(uri: &str) -> String {
    if uri.ends_with(":play") {
        uri.to_string()
    } else {
        format!("{}:play", uri)
    }
}

#[cfg(windows)]
fn launch_uri_windows(uri: &str) -> Result<(), String> {
    use windows::core::{w, HSTRING};
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWMINNOACTIVE;

    let target = HSTRING::from(uri);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let res = ShellExecuteW(None, w!("open"), &target, None, None, SW_SHOWMINNOACTIVE);
        if (res.0 as isize) <= 32 {
            return Err("Gagal membuka aplikasi Spotify Desktop.".to_string());
        }
    }
    Ok(())
}

#[cfg(windows)]
fn smtc_spotify(play_if_paused: bool) -> Option<SmtcSnap> {
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSessionManager as Mgr,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Ps,
    };
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
    let mgr = Mgr::RequestAsync().ok()?.get().ok()?;
    let sessions = mgr.GetSessions().ok()?;
    let count = sessions.Size().ok()?;
    for i in 0..count {
        if let Ok(s) = sessions.GetAt(i) {
            let app = s
                .SourceAppUserModelId()
                .map(|h| h.to_string().to_ascii_lowercase())
                .unwrap_or_default();
            if app.contains("spotify") {
                let playing = s
                    .GetPlaybackInfo()
                    .ok()
                    .and_then(|p| p.PlaybackStatus().ok())
                    == Some(Ps::Playing);
                if play_if_paused && !playing {
                    let _ = s.TryPlayAsync().ok().and_then(|o| o.get().ok());
                }
                let (title, artist) = s
                    .TryGetMediaPropertiesAsync()
                    .ok()
                    .and_then(|o| o.get().ok())
                    .map(|p| {
                        (
                            p.Title().map(|h| h.to_string()).unwrap_or_default(),
                            p.Artist().map(|h| h.to_string()).unwrap_or_default(),
                        )
                    })
                    .unwrap_or_default();
                return Some(SmtcSnap {
                    title,
                    artist,
                    playing,
                });
            }
        }
    }
    None
}

#[cfg(windows)]
fn track_switched(before: Option<&SmtcSnap>, now: &SmtcSnap) -> bool {
    let Some(b) = before else {
        return now.playing || !now.title.is_empty();
    };
    if b.title.is_empty() {
        return now.playing || !now.title.is_empty();
    }
    !now.title.is_empty() && (now.title != b.title || now.artist != b.artist)
}

#[cfg(windows)]
fn minimize_spotify_windows() -> bool {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, TRUE};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsIconic, IsWindowVisible, ShowWindow, SW_MINIMIZE,
    };

    unsafe extern "system" fn enum_spotify(hwnd: HWND, lparam: LPARAM) -> BOOL {
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return TRUE;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return TRUE;
        }
        if let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = [0u16; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                h,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(h);
            if ok {
                let path = String::from_utf16_lossy(&buf[..len as usize]).to_ascii_lowercase();
                if path.ends_with("\\spotify.exe") || path.ends_with("/spotify.exe") {
                    let out = &mut *(lparam.0 as *mut Vec<HWND>);
                    out.push(hwnd);
                }
            }
        }
        TRUE
    }

    let mut targets: Vec<HWND> = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(enum_spotify), LPARAM(&mut targets as *mut _ as isize));
        let any = !targets.is_empty();
        for hwnd in targets {
            let _ = ShowWindow(hwnd, SW_MINIMIZE);
        }
        any
    }
}

#[tauri::command]
pub async fn open_spotify_uri(uri: String, fallback_uri: Option<String>) -> Result<(), String> {
    let trimmed = uri.trim().to_string();
    if !valid_spotify_uri(&trimmed) {
        return Err("URI Spotify tidak valid.".into());
    }

    #[cfg(windows)]
    {
        let play_uri = normalize_play_uri(&trimmed);
        let fallback_play = fallback_uri
            .map(|f| f.trim().to_string())
            .filter(|f| valid_spotify_uri(f))
            .map(|f| normalize_play_uri(&f))
            .filter(|f| f != &play_uri);

        let before = smtc_spotify(false);
        launch_uri_windows(&play_uri)?;

        std::thread::spawn(move || {
            if let Some(prev) = before {
                let mut fallback_sent = false;
                let mut extra_ticks = 0u8;
                let mut max_ticks = 18u8;
                for tick in 0..max_ticks {
                    std::thread::sleep(Duration::from_millis(250));
                    if minimize_spotify_windows() && tick + 6 > max_ticks {
                        max_ticks = (tick + 6).min(28);
                    }
                    if let Some(now) = smtc_spotify(false) {
                        if track_switched(Some(&prev), &now) {
                            if !now.playing {
                                let _ = smtc_spotify(true);
                            }
                            extra_ticks += 1;
                            if extra_ticks >= 4 {
                                break;
                            }
                            continue;
                        }
                        if !fallback_sent && tick >= 5 {
                            fallback_sent = true;
                            if let Some(ref fb) = fallback_play {
                                let _ = launch_uri_windows(fb);
                                max_ticks = (tick + 12).min(28);
                            } else if !now.playing && prev.title.is_empty() {
                                let _ = smtc_spotify(true);
                            }
                        }
                    }
                }
            } else {
                for _ in 0..28 {
                    std::thread::sleep(Duration::from_millis(500));
                    let _ = minimize_spotify_windows();
                    if let Some(now) = smtc_spotify(false) {
                        if !now.playing {
                            std::thread::sleep(Duration::from_millis(900));
                            let target = fallback_play.as_deref().unwrap_or(&play_uri);
                            let _ = launch_uri_windows(target);
                            std::thread::sleep(Duration::from_millis(1200));
                            let _ = smtc_spotify(true);
                        }
                        for _ in 0..8 {
                            std::thread::sleep(Duration::from_millis(250));
                            let _ = minimize_spotify_windows();
                        }
                        break;
                    }
                }
            }
        });
        return Ok(());
    }

    #[cfg(not(windows))]
    {
        let _ = (trimmed, fallback_uri);
        Err("Pembukaan URI Spotify hanya didukung di Windows.".into())
    }
}
