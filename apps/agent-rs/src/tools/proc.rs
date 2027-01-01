use super::*;

const MAX_OUTPUT: usize = 64 * 1024;
pub(super) const DEFAULT_TIMEOUT_MS: u64 = 120_000;
const MAX_TIMEOUT_MS: u64 = 600_000;

#[cfg(unix)]
const SIG_KILL: i32 = libc::SIGKILL;
#[cfg(unix)]
const SIG_TERM: i32 = libc::SIGTERM;
#[cfg(not(unix))]
const SIG_KILL: i32 = 0;
#[cfg(not(unix))]
const SIG_TERM: i32 = 0;

#[cfg(unix)]
fn kill_group(pid: u32, sig: i32) {
    unsafe {
        libc::kill(-(pid as i32), sig);
        libc::kill(pid as i32, sig);
    }
}
#[cfg(not(unix))]
fn kill_group(pid: u32, _sig: i32) {
    let _ = Command::new("taskkill")
        .args(["/PID", &pid.to_string(), "/F", "/T"])
        .output();
}

pub(super) fn exec_run_command(input: &Value, ctx: &Ctx) -> ToolResult {
    let Ok(command) = str_arg(input, "command") else {
        return ToolResult::err("missing or invalid \"command\"");
    };
    let timeout = (opt_num(input, "timeout_ms").unwrap_or(DEFAULT_TIMEOUT_MS as f64) as u64)
        .min(MAX_TIMEOUT_MS);

    let mut cmd = if cfg!(unix) {
        let mut c = Command::new("/bin/sh");
        c.args(["-c", &command]);
        c
    } else {
        let mut c = Command::new("cmd");
        c.args(["/C", &command]);
        c
    };
    cmd.current_dir(&ctx.root)
        .env("CI", "1")
        .env("PAGER", "cat")
        .env("GIT_PAGER", "cat")
        .env_remove("NODE_TEST_CONTEXT")
        .env_remove("NODE_V8_COVERAGE")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(unix)]
    unsafe {
        use std::os::unix::process::CommandExt;
        cmd.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return ToolResult::err(format!("failed to start: {e}")),
    };
    let pid = child.id();

    let out = Arc::new(Mutex::new(String::new()));
    let mut readers = vec![];
    let mut pipes: Vec<Box<dyn Read + Send>> = vec![];
    if let Some(p) = child.stdout.take() {
        pipes.push(Box::new(p));
    }
    if let Some(p) = child.stderr.take() {
        pipes.push(Box::new(p));
    }
    for mut p in pipes {
        let out = Arc::clone(&out);
        readers.push(std::thread::spawn(move || {
            let mut buf = [0u8; 8192];
            while let Ok(n) = p.read(&mut buf) {
                if n == 0 {
                    break;
                }
                let mut g = out.lock().unwrap();
                if g.len() < MAX_OUTPUT {
                    g.push_str(&String::from_utf8_lossy(&buf[..n]));
                }
                drop(g);
            }
        }));
    }

    let start = Instant::now();
    let mut timed_out = false;
    let mut cancelled = false;
    let mut sent = 0usize;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => {
                if let Some(live) = ctx.live_out.lock().unwrap().as_ref() {
                    let g = out.lock().unwrap();
                    if g.len() > sent {
                        live.lock().unwrap().push_str(&g[sent..]);
                        sent = g.len();
                    }
                }
                if start.elapsed() > Duration::from_millis(timeout) {
                    timed_out = true;
                    kill_group(pid, SIG_KILL);
                    let _ = child.wait();
                    break;
                }
                if ctx.aborted.load(std::sync::atomic::Ordering::Relaxed) {
                    cancelled = true;
                    kill_group(pid, SIG_KILL);
                    let _ = child.wait();
                    break;
                }
                std::thread::sleep(Duration::from_millis(15));
            }
            Err(_) => break,
        }
    }
    for r in readers {
        let _ = r.join();
    }
    let out = Arc::try_unwrap(out)
        .map(|m| m.into_inner().unwrap())
        .unwrap_or_default();
    let code = if timed_out || cancelled {
        None
    } else {
        child.try_wait().ok().flatten().and_then(|s| s.code())
    };

    if timed_out {
        return ToolResult::err(format!(
            "command timed out after {timeout}ms\n{}",
            &out[..out.len().min(MAX_OUTPUT)]
        ));
    }
    if cancelled {
        return ToolResult::err("command cancelled");
    }
    let body = if out.len() > MAX_OUTPUT {
        format!("{}\n… (truncated)", &out[..MAX_OUTPUT])
    } else {
        out
    };
    ToolResult {
        content: format!(
            "$ {command}\nexit {}\n{}",
            code.map(|c| c.to_string()).unwrap_or_else(|| "?".into()),
            body
        )
        .trim_end()
        .to_string(),
        is_error: code != Some(0),
        changed_file: None,
        diff: None,
        images: vec![],
    }
}

/* ------------------------------ preview URLs ----------------------------- */

fn trim_url_token(raw: &str) -> &str {
    raw.trim()
        .trim_end_matches(|c| matches!(c, ',' | ';' | '.' | ')' | ']' | '"' | '\''))
        .trim_start_matches(|c| matches!(c, '(' | '[' | '"' | '\''))
}

/// Normalize a loopback URL for embedding. External URLs are rejected here;
/// the product can offer them later only behind an explicit user choice.
fn normalize_loopback_url(raw: &str) -> Option<String> {
    let cleaned = trim_url_token(raw);
    if cleaned.is_empty() || cleaned.len() > 2048 {
        return None;
    }
    let with_scheme = if cleaned.contains("://") {
        cleaned.to_string()
    } else {
        format!("http://{cleaned}")
    };
    let (scheme, rest) = with_scheme.split_once("://")?;
    if scheme != "http" && scheme != "https" {
        return None;
    }
    let split_at = rest
        .find(|c| c == '/' || c == '?' || c == '#')
        .unwrap_or(rest.len());
    let authority = &rest[..split_at];
    let suffix = &rest[split_at..];
    if authority.is_empty() || authority.contains('@') {
        return None;
    }
    let (host, port) =
        if let Some(end) = authority.strip_prefix('[').and_then(|a| a.split_once(']')) {
            (end.0.to_string(), end.1.strip_prefix(':').map(String::from))
        } else if let Some((h, p)) = authority.rsplit_once(':') {
            if !h.is_empty() && !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()) {
                (h.to_string(), Some(p.to_string()))
            } else {
                (authority.to_string(), None)
            }
        } else {
            (authority.to_string(), None)
        };
    let host = host.trim().trim_matches(['[', ']']).to_ascii_lowercase();
    if !matches!(host.as_str(), "localhost" | "127.0.0.1" | "0.0.0.0" | "::1") {
        return None;
    }
    if let Some(p) = &port {
        let n: u32 = p.parse().ok()?;
        if n == 0 || n > 65535 {
            return None;
        }
    }
    let port = port.map(|p| format!(":{p}")).unwrap_or_default();
    let loopback = if host == "::1" { "[::1]" } else { "127.0.0.1" };
    Some(format!("{scheme}://{loopback}{port}{suffix}"))
}

fn log_window(path: &Path, max: u64) -> String {
    let Ok(mut f) = fs::File::open(path) else {
        return String::new();
    };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    let start = len.saturating_sub(max);
    use std::io::{Read as _, Seek as _, SeekFrom};
    if f.seek(SeekFrom::Start(start)).is_err() {
        return String::new();
    }
    let mut buf = Vec::new();
    if f.take(max).read_to_end(&mut buf).is_err() {
        return String::new();
    }
    String::from_utf8_lossy(&buf).to_string()
}

fn log_preview_urls(log: &str) -> Vec<String> {
    static RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    static ANSI: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let re = RE.get_or_init(|| {
        regex::Regex::new(
            r#"https?://(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?[^\s"'<>]*"#,
        )
        .unwrap()
    });
    let ansi = ANSI.get_or_init(|| regex::Regex::new(r"\x1b\[[0-9;?]*[ -/]*[@-~]").unwrap());
    let clean = ansi.replace_all(log, "");
    re.find_iter(&clean)
        .map(|m| m.as_str().to_string())
        .collect()
}

fn command_ports(command: &str) -> Vec<u16> {
    static RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let re = RE.get_or_init(|| {
        regex::Regex::new(r"(?i)(?:--port(?:=|\s+)|-p\s+|port=)(\d{2,5})").unwrap()
    });
    let mut out: Vec<u16> = re
        .captures_iter(command)
        .filter_map(|c| c.get(1)?.as_str().parse::<u16>().ok())
        .collect();
    static HTTP_SERVER_PORT: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let http_server_port = HTTP_SERVER_PORT
        .get_or_init(|| regex::Regex::new(r"(?i)http\.server[^\n]*?\b(\d{2,5})\b").unwrap());
    out.extend(
        http_server_port
            .captures_iter(command)
            .filter_map(|c| c.get(1)?.as_str().parse::<u16>().ok()),
    );
    let lower = command.to_ascii_lowercase();
    // Framework dev servers print their selected URL and may use project
    // config, so guessing their defaults risks attaching to an unrelated
    // service. Python's built-in server is the one deterministic no-config case.
    let default = if lower.contains("http.server") {
        Some(8000)
    } else {
        None
    };
    if out.is_empty() {
        if let Some(port) = default {
            out.push(port);
        }
    }
    out.sort_unstable();
    out.dedup();
    out
}

fn command_implies_preview(command: &str) -> bool {
    let lower = command.to_ascii_lowercase();
    [
        " dev",
        "dev server",
        "serve",
        "server",
        "vite",
        "next",
        "astro",
        "remix",
        "uvicorn",
        "flask",
        "streamlit",
        "http.server",
        "rails server",
        "artisan serve",
        "npm start",
        "pnpm start",
        "yarn start",
        "bun start",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
        || lower.trim_start().starts_with("dev")
}

fn preview_url_port(url: &str) -> Option<u16> {
    let rest = url.split_once("://")?.1;
    let end = rest
        .find(|c| c == '/' || c == '?' || c == '#')
        .unwrap_or(rest.len());
    let authority = &rest[..end];
    authority.rsplit_once(':')?.1.parse().ok()
}

fn loopback_port_urls(port: u16) -> [String; 2] {
    [
        format!("http://127.0.0.1:{port}/"),
        format!("http://[::1]:{port}/"),
    ]
}

#[cfg(unix)]
fn process_group(pid: u32) -> Option<u32> {
    let out = Command::new("ps")
        .args(["-o", "pgid=", "-p", &pid.to_string()])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    String::from_utf8_lossy(&out.stdout)
        .split_whitespace()
        .next()?
        .parse()
        .ok()
}

/// Decide whether the listener on `port` belongs to the background process's
/// process group. `None` means the platform/tools cannot prove either answer,
/// in which case probing remains the fallback. `Some(false)` prevents attaching
/// to an unrelated service when a dev server loses a port race.
#[cfg(unix)]
fn port_owner_matches(pid: u32, port: u16) -> Option<bool> {
    let wanted = process_group(pid)?;
    let out = Command::new("lsof")
        .args(["-nP", &format!("-iTCP:{port}"), "-sTCP:LISTEN", "-Fp"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    for line in String::from_utf8_lossy(&out.stdout).lines() {
        let Some(listener_pid) = line.strip_prefix('p').and_then(|v| v.parse::<u32>().ok()) else {
            continue;
        };
        if process_group(listener_pid) == Some(wanted) {
            return Some(true);
        }
    }
    Some(false)
}

#[cfg(not(unix))]
fn port_owner_matches(_pid: u32, _port: u16) -> Option<bool> {
    None
}

struct PreviewProbe {
    listening: bool,
    embeddable: bool,
    embed_error: Option<String>,
}

fn frame_block_reason(headers: &ureq::http::HeaderMap) -> Option<String> {
    if let Some(xfo) = headers
        .get("x-frame-options")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.to_ascii_lowercase())
    {
        if xfo.contains("deny") || xfo.contains("sameorigin") {
            return Some("the app sends X-Frame-Options that prevent embedding".into());
        }
    }
    if let Some(csp) = headers
        .get("content-security-policy")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.to_ascii_lowercase())
    {
        if let Some(directive) = csp
            .split(';')
            .map(str::trim)
            .find(|part| part.starts_with("frame-ancestors"))
        {
            if !directive.split_whitespace().any(|part| part == "*") {
                return Some("the app sends a restrictive frame-ancestors policy".into());
            }
        }
    }
    None
}

fn probe_preview_url(url: &str, owner_pid: u32, require_owner: bool) -> PreviewProbe {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_millis(650)))
        .http_status_as_error(false)
        .build()
        .into();
    let probe = match agent.get(url).call() {
        Ok(resp) => {
            let reason = frame_block_reason(resp.headers());
            PreviewProbe {
                listening: true,
                embeddable: reason.is_none(),
                embed_error: reason,
            }
        }
        // Any HTTP response proves something is listening. A 404 can still be
        // the right server when the app lives on a non-root path.
        Err(ureq::Error::StatusCode(_)) => PreviewProbe {
            listening: true,
            embeddable: true,
            embed_error: None,
        },
        Err(_) => PreviewProbe {
            listening: false,
            embeddable: false,
            embed_error: None,
        },
    };
    if !probe.listening {
        return probe;
    }
    if let Some(port) = preview_url_port(url) {
        let owner = port_owner_matches(owner_pid, port);
        if owner == Some(false) || (require_owner && owner != Some(true)) {
            return PreviewProbe {
                listening: false,
                embeddable: false,
                embed_error: None,
            };
        }
    }
    probe
}

fn emit_preview(
    events: &EventSink,
    root: &str,
    name: &str,
    command: &str,
    pid: u32,
    owned: bool,
    state: &str,
    url: Option<&str>,
    embeddable: Option<bool>,
    embed_error: Option<&str>,
) {
    let mut ev = json!({
        "type": "preview_update",
        "name": name,
        "state": state,
        "command": command,
        "pid": pid,
        "owned": owned,
        "root": root,
    });
    if let Some(url) = url {
        ev["url"] = json!(url);
    }
    if let Some(embeddable) = embeddable {
        ev["embeddable"] = json!(embeddable);
    }
    if let Some(embed_error) = embed_error {
        ev["embedError"] = json!(embed_error);
    }
    events(ev);
}

fn finish_preview_watch(procs: &CtxProcTable, name: &str) {
    if let Some(p) = procs.lock().unwrap().get_mut(name) {
        p.preview_watching = false;
    }
}

pub fn ensure_preview_watch(
    name: &str,
    ctx: &Ctx,
    explicit_url: Option<String>,
    explicit_port: Option<u16>,
) {
    let should_start = {
        let mut procs = ctx.procs.lock().unwrap();
        match procs.get_mut(name) {
            Some(p) if !p.preview_watching => {
                p.preview_watching = true;
                true
            }
            _ => false,
        }
    };
    if !should_start {
        return;
    }

    let name = name.to_string();
    let procs = Arc::clone(&ctx.procs);
    let root = ctx.root.clone();
    let events = Arc::clone(&ctx.events);
    std::thread::spawn(move || {
        let start = Instant::now();
        let mut announced_starting = false;
        let mut announced_unavailable = false;
        let mut ready = false;
        loop {
            let Some((command, log_file, pid, existing_url, alive, owned, log_trusted)) = ({
                let procs_guard = procs.lock().unwrap();
                procs_guard.get(&name).map(|p| {
                    (
                        p.command.clone(),
                        p.log_file.clone(),
                        p.pid,
                        p.preview_url.clone(),
                        proc_alive(p),
                        p.child.is_some(),
                        p.child.is_some() || p.log_trusted,
                    )
                })
            }) else {
                finish_preview_watch(&procs, &name);
                return;
            };

            if !alive {
                if ready || announced_starting || existing_url.is_some() {
                    emit_preview(
                        &events,
                        &root,
                        &name,
                        &command,
                        pid,
                        owned,
                        "offline",
                        existing_url.as_deref(),
                        None,
                        None,
                    );
                }
                finish_preview_watch(&procs, &name);
                return;
            }

            if !ready {
                let explicit = explicit_url.is_some() || explicit_port.is_some();
                let serverish = explicit || command_implies_preview(&command);
                let known_preview = serverish || existing_url.is_some();
                if serverish && existing_url.is_none() {
                    if !announced_starting {
                        emit_preview(
                            &events,
                            &root,
                            &name,
                            &command,
                            pid,
                            owned,
                            "starting",
                            existing_url.as_deref(),
                            None,
                            None,
                        );
                        announced_starting = true;
                    }
                }

                // The boolean marks candidates guessed only because the command
                // looks like a server. Those require positive process-group
                // ownership. Explicit or self-reported URLs can still fall
                // back to a plain probe where ownership is indeterminate.
                let mut candidates: Vec<(String, bool)> = vec![];
                if let Some(url) = &existing_url {
                    candidates.push((url.clone(), false));
                }
                if let Some(url) = &explicit_url {
                    candidates.push((url.clone(), false));
                }
                if let Some(port) = explicit_port {
                    candidates.extend(loopback_port_urls(port).into_iter().map(|url| (url, false)));
                }
                if log_trusted {
                    candidates.extend(
                        log_preview_urls(&log_window(&log_file, 64 * 1024))
                            .into_iter()
                            .map(|url| (url, false)),
                    );
                }
                candidates.extend(
                    command_ports(&command)
                        .into_iter()
                        .flat_map(loopback_port_urls)
                        .map(|url| (url, false)),
                );
                if explicit || command_implies_preview(&command) {
                    candidates.extend(
                        [3000u16, 5173, 8000, 8080]
                            .into_iter()
                            .flat_map(loopback_port_urls)
                            .map(|url| (url, true)),
                    );
                }
                candidates.dedup();

                let mut found = None;
                for (raw, require_owner) in candidates {
                    let Some(url) = normalize_loopback_url(&raw) else {
                        continue;
                    };
                    let probe = probe_preview_url(&url, pid, require_owner);
                    if probe.listening {
                        found = Some((url, probe));
                        break;
                    }
                }
                if let Some((url, probe)) = found {
                    {
                        let mut procs_guard = procs.lock().unwrap();
                        if let Some(p) = procs_guard.get_mut(&name) {
                            p.preview_url = Some(url.clone());
                            save_procs(&root, &procs_guard);
                        }
                    }
                    emit_preview(
                        &events,
                        &root,
                        &name,
                        &command,
                        pid,
                        owned,
                        "ready",
                        Some(&url),
                        Some(probe.embeddable),
                        probe.embed_error.as_deref(),
                    );
                    ready = true;
                } else {
                    let limit = if known_preview {
                        Duration::from_secs(120)
                    } else {
                        Duration::from_secs(20)
                    };
                    if start.elapsed() > limit {
                        if !known_preview {
                            finish_preview_watch(&procs, &name);
                            return;
                        }
                        if !announced_unavailable {
                            emit_preview(
                                &events,
                                &root,
                                &name,
                                &command,
                                pid,
                                owned,
                                "unavailable",
                                existing_url.as_deref(),
                                None,
                                None,
                            );
                            announced_unavailable = true;
                        }
                    }
                }
            }

            std::thread::sleep(if ready || announced_unavailable {
                Duration::from_millis(1000)
            } else {
                Duration::from_millis(320)
            });
        }
    });
}

/// Reattach watchers when a new agent run starts with processes restored from
/// an earlier session. Explicit metadata is unnecessary: persisted URLs,
/// command ports, and verified process logs are enough for re-detection.
pub fn watch_existing_previews(ctx: &Ctx) {
    let names: Vec<String> = ctx.procs.lock().unwrap().keys().cloned().collect();
    for name in names {
        ensure_preview_watch(&name, ctx, None, None);
    }
}

/* ------------------------------- background ------------------------------ */

fn log_tail(path: &Path, max: usize) -> String {
    let mut out = log_window(path, max as u64);
    if out.len() > max {
        let excess = out.len() - max;
        let mut drop = 0;
        for ch in out.chars() {
            if drop >= excess {
                break;
            }
            drop += ch.len_utf8();
        }
        out.drain(..drop);
    }
    out
}

fn proc_alive(p: &BgProc) -> bool {
    p.exit_code.lock().unwrap().is_none() && pid_alive(p.pid)
}

pub(super) fn exec_run_background(input: &Value, ctx: &Ctx) -> ToolResult {
    let Ok(name) = str_arg(input, "name") else {
        return ToolResult::err("missing or invalid \"name\"");
    };
    let Ok(command) = str_arg(input, "command") else {
        return ToolResult::err("missing or invalid \"command\"");
    };
    {
        let procs = ctx.procs.lock().unwrap();
        if let Some(p) = procs.get(&name) {
            if proc_alive(p) {
                return ToolResult::err(format!("'{name}' is already running (pid {})", p.pid));
            }
        }
    }
    let dir = bg_dir();
    let _ = fs::create_dir_all(&dir);
    let safe_name: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || "._-".contains(c) {
                c
            } else {
                '_'
            }
        })
        .collect();
    // Randomly scoped log names prevent two projects or process generations
    // with the same display name from truncating or sharing each other's logs.
    let log_file = dir.join(format!("{safe_name}-{:08x}.log", rand::random::<u32>()));
    let Ok(f) = fs::File::create(&log_file) else {
        return ToolResult::err("failed to open log file");
    };
    let f2 = f.try_clone().unwrap();

    let mut cmd = if cfg!(unix) {
        let mut c = Command::new("/bin/sh");
        c.args(["-c", &command]);
        c
    } else {
        let mut c = Command::new("cmd");
        c.args(["/C", &command]);
        c
    };
    cmd.current_dir(&ctx.root)
        .env("CI", "1")
        .stdin(Stdio::null())
        .stdout(Stdio::from(f))
        .stderr(Stdio::from(f2));
    #[cfg(unix)]
    unsafe {
        use std::os::unix::process::CommandExt;
        cmd.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }
    let child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return ToolResult::err(format!("failed to start: {e}")),
    };
    let pid = child.id();
    let child = Arc::new(Mutex::new(child));
    let exit_code = Arc::new(Mutex::new(None::<i32>));
    {
        let child = Arc::clone(&child);
        let exit_code = Arc::clone(&exit_code);
        std::thread::spawn(move || {
            let status = child.lock().unwrap().wait().ok();
            *exit_code.lock().unwrap() = status.and_then(|s| s.code());
        });
    }
    let log_path = log_file.display().to_string();
    let started_unix = now_unix();
    register_process_log(&ctx.root, &name, pid, &command, &log_file, started_unix);
    let replaced_log = {
        let procs = ctx.procs.lock().unwrap();
        procs.get(&name).and_then(|old| {
            ((old.child.is_some() || old.log_trusted) && old.log_file != log_file)
                .then(|| old.log_file.clone())
        })
    };
    if let Some(old_log) = replaced_log {
        remove_owned_log(&old_log);
    }
    {
        let mut procs = ctx.procs.lock().unwrap();
        procs.insert(
            name.clone(),
            BgProc {
                name: name.clone(),
                command: command.clone(),
                pid,
                log_file,
                started_unix,
                child: Some(child),
                log_trusted: true,
                exit_code,
                preview_url: None,
                preview_watching: false,
            },
        );
        save_procs(&ctx.root, &procs);
    }
    let explicit_port = opt_num(input, "port")
        .filter(|p| *p > 0.0 && *p <= 65535.0)
        .map(|p| p as u16);
    ensure_preview_watch(&name, ctx, opt_str(input, "preview_url"), explicit_port);
    ToolResult::ok(format!("started '{name}' in the background (pid {pid})\nlog: {log_path}\nuse check_process to read output or kill_process to stop it"))
}

pub(super) fn exec_check_process(input: &Value, ctx: &Ctx) -> ToolResult {
    let procs = ctx.procs.lock().unwrap();
    let name = opt_str(input, "name");
    let Some(name) = name else {
        if procs.is_empty() {
            return ToolResult::ok("no background processes");
        }
        let lines: Vec<String> = procs
            .values()
            .map(|p| {
                let secs = now_unix().saturating_sub(p.started_unix);
                let state = if proc_alive(p) {
                    format!("running (pid {}, {}s)", p.pid, secs)
                } else if let Some(code) = *p.exit_code.lock().unwrap() {
                    format!("exited ({code})")
                } else {
                    "not running".to_string()
                };
                format!("{}: {} — {}", p.name, state, p.command)
            })
            .collect();
        return ToolResult::ok(lines.join("\n"));
    };
    let Some(p) = procs.get(&name) else {
        return ToolResult::err(format!("no background process named '{name}'"));
    };
    let state = if proc_alive(p) {
        format!("running (pid {})", p.pid)
    } else if let Some(code) = *p.exit_code.lock().unwrap() {
        format!("exited ({code})")
    } else {
        "not running".to_string()
    };
    // Project-controlled process rows are not proof that their log path was
    // created by DxxpCode. Logs are read only for this sidecar's children or
    // when sidecar-controlled runtime metadata proves the root/name/pid/log
    // association; unverified rows still report liveness without becoming an
    // arbitrary local-file read.
    let trusted_log = p.child.is_some() || p.log_trusted;
    let tail = if trusted_log {
        log_tail(&p.log_file, 16 * 1024)
    } else {
        String::new()
    };
    let n = opt_num(input, "tail_lines").unwrap_or(60.0) as usize;
    let lines: Vec<&str> = tail.split('\n').collect();
    let shown = if lines.len() > n {
        lines[lines.len() - n..].join("\n")
    } else {
        tail
    };
    ToolResult::ok(format!(
        "{name}: {state}\n$ {}\n{}",
        p.command,
        if shown.trim_end().is_empty() {
            if trusted_log {
                "(no output yet)".into()
            } else {
                "(log output unavailable for an unverified restored process)".into()
            }
        } else {
            shown.trim_end().to_string()
        }
    ))
}

/// Terminate a process group by table name. Used by the desktop preview UI;
/// the process watcher reports the resulting offline lifecycle event.
pub fn terminate_process(procs: &CtxProcTable, name: &str) -> bool {
    let procs = procs.lock().unwrap();
    let Some(p) = procs.get(name) else {
        return false;
    };
    // Persisted process rows are only claims from the project directory. A
    // live Child handle proves this sidecar spawned the process; restored rows
    // can still be previewed, but must not become a way to signal arbitrary
    // user processes after PID reuse or a malicious procs.json.
    if p.child.is_none() || !proc_alive(p) {
        return false;
    }
    kill_group(p.pid, SIG_TERM);
    true
}

pub(super) fn exec_kill_process(input: &Value, ctx: &Ctx) -> ToolResult {
    let Ok(name) = str_arg(input, "name") else {
        return ToolResult::err("missing or invalid \"name\"");
    };
    let procs = ctx.procs.lock().unwrap();
    let Some(p) = procs.get(&name) else {
        return ToolResult::err(format!("no background process named '{name}'"));
    };
    if !proc_alive(p) {
        return ToolResult::ok(format!("'{name}' is not running"));
    }
    kill_group(p.pid, SIG_TERM);
    ToolResult::ok(format!("sent SIGTERM to '{name}' (pid {})", p.pid))
}

/* ---------------------------------- git ---------------------------------- */

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_loopback_urls_and_rejects_external() {
        assert_eq!(
            normalize_loopback_url("http://localhost:5173/"),
            Some("http://127.0.0.1:5173/".into())
        );
        assert_eq!(
            normalize_loopback_url("http://0.0.0.0:3000/app."),
            Some("http://127.0.0.1:3000/app".into())
        );
        assert_eq!(
            normalize_loopback_url("http://[::1]:3000/app"),
            Some("http://[::1]:3000/app".into())
        );
        assert_eq!(
            normalize_loopback_url("localhost:8080"),
            Some("http://127.0.0.1:8080".into())
        );
        assert_eq!(normalize_loopback_url("http://example.com:3000"), None);
        assert_eq!(
            normalize_loopback_url("http://user:pw@localhost:3000"),
            None
        );
    }

    #[test]
    fn discovers_urls_in_dev_server_logs() {
        let log = "VITE v5.4 ready\n  ➜  Local:   http://localhost:5173/\n";
        assert_eq!(log_preview_urls(log), vec!["http://localhost:5173/"]);
        let colored = "Local: \x1b[36mhttp://localhost:5174/\x1b[0m\n";
        assert_eq!(log_preview_urls(colored), vec!["http://localhost:5174/"]);
    }

    #[test]
    fn infers_explicit_and_framework_ports() {
        assert_eq!(command_ports("npm run dev -- --port 4317"), vec![4317]);
        assert_eq!(command_ports("PORT=4318 next dev"), vec![4318]);
        assert!(command_ports("python3 -m http.server").contains(&8000));
        assert_eq!(command_ports("python3 -m http.server 45991"), vec![45991]);
        assert!(!command_ports("./node_modules/.bin/vite").contains(&5173));
    }
    #[test]
    fn guessed_ports_require_positive_ownership() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            let _ = listener.accept();
        });
        let probe = probe_preview_url(&format!("http://127.0.0.1:{port}/"), 0, true);
        assert!(!probe.listening);
    }

    #[test]
    fn restored_process_rows_do_not_expose_arbitrary_logs() {
        let secret =
            std::env::temp_dir().join(format!("dxxpcode-restore-log-test-{}", std::process::id()));
        std::fs::write(&secret, "LOCAL-SECRET").unwrap();
        let mut procs = HashMap::new();
        procs.insert(
            "web-preview".to_string(),
            BgProc {
                name: "web-preview".into(),
                command: "python3 -m http.server".into(),
                pid: std::process::id(),
                log_file: secret.clone(),
                started_unix: now_unix(),
                child: None,
                log_trusted: false,
                exit_code: Arc::new(Mutex::new(None)),
                preview_url: None,
                preview_watching: false,
            },
        );
        let ctx = Ctx {
            root: std::env::temp_dir().display().to_string(),
            aborted: Arc::new(std::sync::atomic::AtomicBool::new(false)),
            procs: Arc::new(Mutex::new(procs)),
            live_out: Arc::new(Mutex::new(None)),
            browser: Arc::new(Mutex::new(None)),
            events: noop_event_sink(),
        };
        let result = exec_check_process(&json!({"name": "web-preview"}), &ctx);
        assert!(!result.content.contains("LOCAL-SECRET"));
        assert!(result
            .content
            .contains("log output unavailable for an unverified restored process"));
        let _ = std::fs::remove_file(secret);
    }

    #[test]
    fn preview_discovery_uses_full_raw_window_despite_later_invalid_utf8() {
        let path =
            std::env::temp_dir().join(format!("dxxpcode-log-window-test-{}", std::process::id()));
        let url = b"Local: http://127.0.0.1:4321/
";
        let mut raw = vec![b'x'; 1024];
        raw.extend_from_slice(url);
        while raw.len() < 64 * 1024 - 2048 {
            raw.push(b'a');
        }
        while raw.len() < 64 * 1024 {
            raw.push(0xff);
            raw.push(b'b');
        }
        raw.truncate(64 * 1024);
        std::fs::write(&path, raw).unwrap();
        let window = log_window(&path, 64 * 1024);
        assert!(log_preview_urls(&window).contains(&"http://127.0.0.1:4321/".to_string()));
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn log_tail_does_not_split_multibyte_characters() {
        let path =
            std::env::temp_dir().join(format!("dxxpcode-log-tail-test-{}", std::process::id()));
        let content = format!("é{}", "a".repeat(16 * 1024 - 1));
        std::fs::write(&path, content).unwrap();
        let tail = log_tail(&path, 16 * 1024);
        assert!(tail.len() <= 16 * 1024);
        assert!(!tail.contains('é'));
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn error_responses_keep_frame_header_metadata() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                use std::io::{Read as _, Write as _};
                let mut buf = [0u8; 1024];
                let _ = stream.read(&mut buf);
                let _ = stream.write_all(
                    b"HTTP/1.1 401 Unauthorized\r\ncontent-length: 2\r\nx-frame-options: DENY\r\n\r\nno",
                );
            }
        });
        let probe = probe_preview_url(&format!("http://127.0.0.1:{port}/"), 0, false);
        assert!(probe.listening);
        assert!(!probe.embeddable);
        assert!(probe.embed_error.unwrap().contains("X-Frame-Options"));
    }

    #[test]
    fn detects_framing_restrictions() {
        let mut headers = ureq::http::HeaderMap::new();
        assert!(frame_block_reason(&headers).is_none());
        headers.insert("x-frame-options", "DENY".parse().unwrap());
        assert!(frame_block_reason(&headers).is_some());
        let mut headers = ureq::http::HeaderMap::new();
        headers.insert(
            "content-security-policy",
            "default-src 'self'; frame-ancestors 'self'"
                .parse()
                .unwrap(),
        );
        assert!(frame_block_reason(&headers).is_some());
        let mut headers = ureq::http::HeaderMap::new();
        headers.insert(
            "content-security-policy",
            "frame-ancestors *".parse().unwrap(),
        );
        assert!(frame_block_reason(&headers).is_none());
    }
}
