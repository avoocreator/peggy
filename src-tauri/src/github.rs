use serde::Serialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::time::Duration;

#[derive(Serialize, Clone)]
pub struct GhDay {
    pub date: String,
    pub count: u32,
    pub level: u8,
}

#[derive(Serialize, Clone)]
pub struct GhRepo {
    pub name: String,
    pub full_name: String,
    pub url: String,
    pub language: String,
    pub pushed_at: String,
    pub stars: u32,
}

#[derive(Serialize, Clone)]
pub struct GhCommit {
    pub sha: String,
    pub message: String,
    pub repo: String,
    pub url: String,
    pub date: String,
}

#[derive(Serialize)]
pub struct GitHubPayload {
    pub username: String,
    pub profile_url: String,
    pub days: Vec<GhDay>,
    pub repos: Vec<GhRepo>,
    pub commits: Vec<GhCommit>,
}

fn valid_username(u: &str) -> bool {
    !u.is_empty()
        && u.len() <= 39
        && u.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
        && !u.starts_with('-')
        && !u.ends_with('-')
}

fn gh_req(client: &reqwest::Client, url: &str, token: &Option<String>) -> reqwest::RequestBuilder {
    let mut r = client
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28");
    if let Some(t) = token.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        r = r.header("Authorization", format!("Bearer {}", t));
    }
    r
}

fn extract_attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let needle = format!("{}=\"", name);
    let idx = tag.find(&needle)? + needle.len();
    let rest = &tag[idx..];
    let end = rest.find('"')?;
    Some(&rest[..end])
}

fn parse_github_contrib_html(html: &str) -> Vec<GhDay> {
    let mut counts: HashMap<String, u32> = HashMap::new();
    let mut cursor = html;
    while let Some(pos) = cursor.find("<tool-tip") {
        cursor = &cursor[pos..];
        let Some(gt) = cursor.find('>') else { break };
        let open_tag = &cursor[..gt];
        let after_open = &cursor[gt + 1..];
        let Some(close) = after_open.find("</tool-tip>") else { break };
        let inner = after_open[..close].trim();
        if let Some(target_id) = extract_attr(open_tag, "for") {
            let num = inner
                .split_whitespace()
                .next()
                .and_then(|tok| tok.parse::<u32>().ok())
                .unwrap_or(0);
            counts.insert(target_id.to_string(), num);
        }
        cursor = &after_open[close + 11..];
    }

    let mut days = Vec::new();
    let mut cur = html;
    while let Some(pos) = cur.find("data-date=\"") {
        let prefix = &cur[..pos];
        let tag_start = prefix.rfind('<').unwrap_or(pos);
        let rest = &cur[tag_start..];
        let Some(tag_end) = rest.find('>') else { break };
        let tag = &rest[..tag_end];
        if let Some(date) = extract_attr(tag, "data-date") {
            let level = extract_attr(tag, "data-level")
                .and_then(|s| s.parse::<u8>().ok())
                .unwrap_or(0)
                .min(4);
            let id = extract_attr(tag, "id").unwrap_or("");
            let count = counts
                .get(id)
                .copied()
                .unwrap_or(if level > 0 { level as u32 } else { 0 });
            days.push(GhDay {
                date: date.to_string(),
                count,
                level,
            });
        }
        cur = &rest[tag_end + 1..];
    }
    days.sort_by(|a, b| a.date.cmp(&b.date));
    days
}

async fn fetch_contributions(client: &reqwest::Client, user: &str) -> Vec<GhDay> {
    let api_url = format!("https://github-contributions-api.jogruber.de/v4/{}?y=last", user);
    if let Ok(resp) = client.get(&api_url).send().await {
        if resp.status().is_success() {
            if let Ok(text) = resp.text().await {
                if let Ok(json) = serde_json::from_str::<Value>(&text) {
                    if let Some(arr) = json.get("contributions").and_then(|v| v.as_array()) {
                        let mut out: Vec<GhDay> = arr
                            .iter()
                            .filter_map(|it| {
                                let date = it.get("date")?.as_str()?.to_string();
                                let count = it.get("count").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
                                let level = it.get("level").and_then(|v| v.as_u64()).unwrap_or(0).min(4) as u8;
                                Some(GhDay { date, count, level })
                            })
                            .collect();
                        if !out.is_empty() {
                            out.sort_by(|a, b| a.date.cmp(&b.date));
                            return out;
                        }
                    }
                }
            }
        }
    }

    let html_url = format!("https://github.com/users/{}/contributions", user);
    if let Ok(resp) = client.get(&html_url).send().await {
        if resp.status().is_success() {
            if let Ok(text) = resp.text().await {
                return parse_github_contrib_html(&text);
            }
        }
    }
    vec![]
}

fn is_bot_str(s: &str) -> bool {
    let low = s.to_ascii_lowercase();
    low.contains("[bot]")
        || low.contains("github-actions")
        || low.contains("dependabot")
        || low.contains("renovate")
        || low == "actions-user"
}

fn is_bot_commit(c: &Value, msg: &str) -> bool {
    let checks = [
        c.pointer("/author/login").and_then(|v| v.as_str()),
        c.pointer("/committer/login").and_then(|v| v.as_str()),
        c.pointer("/commit/author/name").and_then(|v| v.as_str()),
        c.pointer("/commit/author/email").and_then(|v| v.as_str()),
        c.pointer("/commit/committer/name").and_then(|v| v.as_str()),
    ];
    if checks.iter().flatten().any(|s| is_bot_str(s)) {
        return true;
    }
    let mlow = msg.to_ascii_lowercase();
    mlow.starts_with("generate profile summary cards")
        || mlow.starts_with("update readme") && mlow.contains("automated")
}

fn parse_commit_item(c: &Value, repo_name: &str, full_repo: &str) -> Option<(String, GhCommit)> {
    let full_sha = c.get("sha").and_then(|v| v.as_str())?;
    if full_sha.is_empty() {
        return None;
    }
    let msg = c
        .pointer("/commit/message")
        .and_then(|v| v.as_str())
        .unwrap_or("(tanpa pesan)")
        .lines()
        .next()
        .unwrap_or("(tanpa pesan)")
        .trim()
        .to_string();

    if is_bot_commit(c, &msg) {
        return None;
    }

    let date = c
        .pointer("/commit/author/date")
        .or_else(|| c.pointer("/commit/committer/date"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    let url = c
        .get("html_url")
        .and_then(|v| v.as_str())
        .map(str::to_string)
        .unwrap_or_else(|| format!("https://github.com/{}/commit/{}", full_repo, full_sha));

    Some((
        full_sha.to_string(),
        GhCommit {
            sha: full_sha.chars().take(7).collect(),
            message: msg,
            repo: repo_name.to_string(),
            url,
            date,
        },
    ))
}

#[tauri::command]
pub async fn fetch_github(username: String, token: Option<String>) -> Result<GitHubPayload, String> {
    let user = username.trim().trim_start_matches('@').to_string();
    if !valid_username(&user) {
        return Err("Username GitHub tidak valid.".into());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("Peg-Dock/0.1")
        .build()
        .map_err(|_| "Gagal menyiapkan koneksi HTTP.".to_string())?;

    let repos_url = format!(
        "https://api.github.com/users/{}/repos?sort=pushed&direction=desc&per_page=6",
        user
    );
    let repos_resp = gh_req(&client, &repos_url, &token)
        .send()
        .await
        .map_err(|e| {
            if e.is_timeout() {
                "Koneksi ke GitHub timeout.".to_string()
            } else {
                "Tidak bisa terhubung ke GitHub.".to_string()
            }
        })?;

    if repos_resp.status().as_u16() == 404 {
        return Err(format!("Pengguna @{} tidak ditemukan di GitHub.", user));
    }
    if repos_resp.status().as_u16() == 403 {
        return Err("Batas akses GitHub API tercapai — tunggu sebentar atau tambahkan token.".into());
    }
    if !repos_resp.status().is_success() {
        return Err(format!("GitHub mengembalikan HTTP {}.", repos_resp.status().as_u16()));
    }

    let repos_text = repos_resp.text().await.unwrap_or_default();
    let repos_json: Value = serde_json::from_str(&repos_text).unwrap_or(Value::Array(vec![]));
    let all_repos: Vec<GhRepo> = repos_json
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|r| {
                    let name = r.get("name")?.as_str()?.to_string();
                    let full_name = r.get("full_name").and_then(|v| v.as_str()).unwrap_or(&name).to_string();
                    let url = r.get("html_url").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let language = r.get("language").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let pushed_at = r
                        .get("pushed_at")
                        .or_else(|| r.get("updated_at"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    let stars = r.get("stargazers_count").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
                    Some(GhRepo { name, full_name, url, language, pushed_at, stars })
                })
                .collect()
        })
        .unwrap_or_default();

    let days = fetch_contributions(&client, &user).await;

    let mut commits: Vec<GhCommit> = Vec::new();
    let mut seen_sha: HashSet<String> = HashSet::new();

    for r in all_repos.iter().take(5) {
        let c_url = format!(
            "https://api.github.com/repos/{}/commits?author={}&per_page=5",
            r.full_name, user
        );
        if let Ok(resp) = gh_req(&client, &c_url, &token).send().await {
            if resp.status().is_success() {
                if let Ok(text) = resp.text().await {
                    if let Ok(Value::Array(arr)) = serde_json::from_str::<Value>(&text) {
                        for c in arr {
                            if let Some((full_sha, item)) = parse_commit_item(&c, &r.name, &r.full_name) {
                                if seen_sha.insert(full_sha) {
                                    commits.push(item);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if commits.is_empty() {
        for r in all_repos.iter().take(3) {
            let c_url = format!(
                "https://api.github.com/repos/{}/commits?per_page=5",
                r.full_name
            );
            if let Ok(resp) = gh_req(&client, &c_url, &token).send().await {
                if resp.status().is_success() {
                    if let Ok(text) = resp.text().await {
                        if let Ok(Value::Array(arr)) = serde_json::from_str::<Value>(&text) {
                            for c in arr {
                                if let Some((full_sha, item)) = parse_commit_item(&c, &r.name, &r.full_name) {
                                    if seen_sha.insert(full_sha) {
                                        commits.push(item);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    commits.sort_by(|a, b| b.date.cmp(&a.date));
    commits.truncate(3);

    let repos: Vec<GhRepo> = all_repos.into_iter().take(3).collect();

    Ok(GitHubPayload {
        profile_url: format!("https://github.com/{}", user),
        username: user,
        days,
        repos,
        commits,
    })
}
