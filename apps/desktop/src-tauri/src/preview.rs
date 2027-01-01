use serde::Deserialize;
use serde_json::Value;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, State};

const PREVIEW_LABEL: &str = "app-preview";
const ANNOTATION_SCRIPT: &str = include_str!("preview_annotation.js");

pub(crate) struct PreviewRuntime {
    url: Mutex<Option<String>>,
    op: Mutex<()>,
}

impl Default for PreviewRuntime {
    fn default() -> Self {
        Self {
            url: Mutex::new(None),
            op: Mutex::new(()),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreviewFrame {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl PreviewFrame {
    fn position(&self) -> LogicalPosition<f64> {
        LogicalPosition::new(self.x.max(0.0), self.y.max(0.0))
    }

    fn size(&self) -> LogicalSize<f64> {
        LogicalSize::new(self.width.max(1.0), self.height.max(1.0))
    }
}

fn valid_preview_url(url: &str) -> Result<tauri::Url, String> {
    if !crate::is_loopback_http_url(url) {
        return Err("only localhost preview URLs can be embedded".into());
    }
    tauri::Url::parse(url).map_err(|e| format!("invalid preview URL: {e}"))
}

fn position_preview(app: &AppHandle, frame: &PreviewFrame) -> Result<(), String> {
    let webview = app
        .get_webview(PREVIEW_LABEL)
        .ok_or_else(|| "preview webview is not open".to_string())?;
    webview
        .set_position(frame.position())
        .map_err(|e| e.to_string())?;
    webview.set_size(frame.size()).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub(crate) async fn preview_native_supported() -> bool {
    cfg!(target_os = "macos")
}

#[tauri::command]
pub(crate) async fn preview_webview_show(
    app: AppHandle,
    runtime: State<'_, PreviewRuntime>,
    url: String,
    frame: PreviewFrame,
) -> Result<(), String> {
    let parsed = valid_preview_url(&url)?;
    let _op = runtime.op.lock().unwrap();
    if let Some(webview) = app.get_webview(PREVIEW_LABEL) {
        let needs_navigation = runtime.url.lock().unwrap().as_deref() != Some(url.as_str());
        if needs_navigation {
            webview.navigate(parsed).map_err(|e| e.to_string())?;
            *runtime.url.lock().unwrap() = Some(url);
        }
        return position_preview(&app, &frame);
    }

    let window = app
        .get_window("main")
        .ok_or_else(|| "main window unavailable".to_string())?;
    let builder =
        tauri::webview::WebviewBuilder::new(PREVIEW_LABEL, tauri::WebviewUrl::External(parsed))
            .initialization_script(ANNOTATION_SCRIPT)
            .on_navigation(|url| crate::is_loopback_http_url(url.as_str()));
    window
        .add_child(builder, frame.position(), frame.size())
        .map_err(|e| e.to_string())?;
    *runtime.url.lock().unwrap() = Some(url);
    Ok(())
}

#[tauri::command]
pub(crate) async fn preview_webview_frame(
    app: AppHandle,
    frame: PreviewFrame,
) -> Result<(), String> {
    position_preview(&app, &frame)
}

#[tauri::command]
pub(crate) async fn preview_webview_hide(
    app: AppHandle,
    runtime: State<'_, PreviewRuntime>,
) -> Result<(), String> {
    let _op = runtime.op.lock().unwrap();
    if let Some(webview) = app.get_webview(PREVIEW_LABEL) {
        webview.close().map_err(|e| e.to_string())?;
    }
    *runtime.url.lock().unwrap() = None;
    Ok(())
}

#[tauri::command]
pub(crate) async fn preview_webview_set_visible(
    app: AppHandle,
    visible: bool,
) -> Result<(), String> {
    let webview = app
        .get_webview(PREVIEW_LABEL)
        .ok_or_else(|| "preview webview is not open".to_string())?;
    if visible {
        webview.show().map_err(|e| e.to_string())
    } else {
        webview.hide().map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub(crate) async fn preview_webview_reload(app: AppHandle) -> Result<(), String> {
    let webview = app
        .get_webview(PREVIEW_LABEL)
        .ok_or_else(|| "preview webview is not open".to_string())?;
    webview.reload().map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn preview_annotation_activate(
    app: AppHandle,
    active: bool,
) -> Result<(), String> {
    let webview = app
        .get_webview(PREVIEW_LABEL)
        .ok_or_else(|| "preview webview is not open".to_string())?;
    let js =
        format!("window.__dxxpcodeAnnotation && window.__dxxpcodeAnnotation.setActive({active})");
    webview.eval(js).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn preview_annotation_clear(app: AppHandle) -> Result<(), String> {
    let webview = app
        .get_webview(PREVIEW_LABEL)
        .ok_or_else(|| "preview webview is not open".to_string())?;
    webview
        .eval("window.__dxxpcodeAnnotation && window.__dxxpcodeAnnotation.clear()")
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) async fn preview_annotation_poll(app: AppHandle) -> Result<Option<Value>, String> {
    let webview = app
        .get_webview(PREVIEW_LABEL)
        .ok_or_else(|| "preview webview is not open".to_string())?;
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    webview
        .eval_with_callback(
            "window.__dxxpcodeAnnotation ? window.__dxxpcodeAnnotation.poll() : null",
            move |result| {
                let _ = tx.send(result);
            },
        )
        .map_err(|e| e.to_string())?;
    let raw = rx
        .recv_timeout(Duration::from_millis(1200))
        .map_err(|e| format!("annotation poll failed: {e}"))?;
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed == "null" || trimmed == "undefined" {
        return Ok(None);
    }
    let value = serde_json::from_str::<Value>(trimmed)
        .map_err(|e| format!("invalid annotation payload: {e}"))?;
    if value.is_null() {
        Ok(None)
    } else {
        Ok(Some(value))
    }
}

#[cfg(any(
    target_os = "linux",
    target_os = "dragonfly",
    target_os = "freebsd",
    target_os = "netbsd",
    target_os = "openbsd"
))]
fn capture_webview_png(webview: tauri::Webview) -> Result<Vec<u8>, String> {
    use webkit2gtk::{SnapshotOptions, SnapshotRegion, WebViewExt};

    let (tx, rx) = std::sync::mpsc::channel::<Result<Vec<u8>, String>>();
    webview
        .with_webview(move |platform| {
            let view = platform.inner();
            let tx = tx.clone();
            view.snapshot(
                SnapshotRegion::Visible,
                SnapshotOptions::NONE,
                None::<&webkit2gtk::gio::Cancellable>,
                move |result| {
                    let out = result
                        .map_err(|e| format!("snapshot failed: {e}"))
                        .and_then(|surface| {
                            let mut bytes = Vec::new();
                            surface
                                .write_to_png(&mut bytes)
                                .map_err(|e| format!("encode screenshot: {e}"))?;
                            Ok(bytes)
                        });
                    let _ = tx.send(out);
                },
            );
        })
        .map_err(|e| e.to_string())?;
    rx.recv_timeout(Duration::from_secs(4))
        .map_err(|e| format!("screenshot timed out: {e}"))?
}

#[cfg(target_os = "macos")]
fn capture_webview_png(webview: tauri::Webview) -> Result<Vec<u8>, String> {
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSImage};
    use objc2_foundation::{NSDictionary, NSError};
    use objc2_web_kit::{WKSnapshotConfiguration, WKWebView};

    unsafe fn png_from_image(image: &NSImage) -> Result<Vec<u8>, String> {
        let Some(tiff) = image.TIFFRepresentation() else {
            return Err("snapshot image has no TIFF representation".into());
        };
        let Some(rep) = NSBitmapImageRep::imageRepWithData(&tiff) else {
            return Err("could not decode snapshot image".into());
        };
        let properties: Retained<
            NSDictionary<objc2_app_kit::NSBitmapImageRepPropertyKey, AnyObject>,
        > = NSDictionary::new();
        let Some(png) =
            rep.representationUsingType_properties(NSBitmapImageFileType::PNG, &properties)
        else {
            return Err("could not encode snapshot as PNG".into());
        };
        Ok(png.to_vec())
    }

    let (tx, rx) = std::sync::mpsc::channel::<Result<Vec<u8>, String>>();
    webview
        .with_webview(move |platform| {
            let tx = tx.clone();
            unsafe {
                let view = &*(platform.inner() as *const WKWebView);
                let Some(mtm) = MainThreadMarker::new() else {
                    let _ = tx.send(Err("snapshot must run on the main thread".into()));
                    return;
                };
                let config = WKSnapshotConfiguration::new(mtm);
                config.setAfterScreenUpdates(true);
                let handler = RcBlock::new(move |image: *mut NSImage, error: *mut NSError| {
                    let out = if !image.is_null() {
                        png_from_image(&*image)
                    } else if !error.is_null() {
                        Err(format!("snapshot failed: {:?}", &*error))
                    } else {
                        Err("snapshot returned no image".into())
                    };
                    let _ = tx.send(out);
                });
                view.takeSnapshotWithConfiguration_completionHandler(Some(&config), &handler);
            }
        })
        .map_err(|e| e.to_string())?;
    rx.recv_timeout(Duration::from_secs(4))
        .map_err(|e| format!("screenshot timed out: {e}"))?
}

#[cfg(not(any(
    target_os = "linux",
    target_os = "dragonfly",
    target_os = "freebsd",
    target_os = "netbsd",
    target_os = "openbsd",
    target_os = "macos"
)))]
fn capture_webview_png(_webview: tauri::Webview) -> Result<Vec<u8>, String> {
    Err("preview screenshots are not yet supported on this platform".into())
}

#[tauri::command]
pub(crate) async fn preview_capture_screenshot(
    app: AppHandle,
    session_cwd: State<'_, crate::SessionCwd>,
) -> Result<serde_json::Value, String> {
    let webview = app
        .get_webview(PREVIEW_LABEL)
        .ok_or_else(|| "preview webview is not open".to_string())?;
    let bytes = capture_webview_png(webview)?;
    let root = session_cwd.0.lock().unwrap().clone();
    let dir = std::path::Path::new(&root).join(".dxxpcode/annotations");
    std::fs::create_dir_all(&dir).map_err(|e| format!("create annotation directory: {e}"))?;
    let path = dir.join(format!("annotation-{}.png", chrono_timestamp_millis()));
    std::fs::write(&path, &bytes).map_err(|e| format!("write screenshot: {e}"))?;
    prune_annotation_shots(&dir, 12);
    Ok(serde_json::json!({
        "path": path.to_string_lossy(),
        "dataBase64": base64_encode(&bytes),
    }))
}

#[tauri::command]
pub(crate) async fn preview_delete_screenshot(
    session_cwd: State<'_, crate::SessionCwd>,
    path: String,
) -> Result<(), String> {
    if path.len() > 1024 || path.contains('\0') {
        return Err("invalid screenshot path".into());
    }
    let root = session_cwd.0.lock().unwrap().clone();
    let root_canonical = std::fs::canonicalize(&root).map_err(|e| e.to_string())?;
    let annotations = root_canonical.join(".dxxpcode").join("annotations");
    let canonical = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&annotations)
        || canonical.extension().and_then(|e| e.to_str()) != Some("png")
    {
        return Err("screenshot path is outside the annotation store".into());
    }
    std::fs::remove_file(canonical).map_err(|e| e.to_string())
}

fn prune_annotation_shots(dir: &std::path::Path, keep: usize) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let mut shots: Vec<(std::time::SystemTime, std::path::PathBuf)> = entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("png") {
                return None;
            }
            let modified = entry.metadata().ok()?.modified().ok()?;
            Some((modified, path))
        })
        .collect();
    if shots.len() <= keep {
        return;
    }
    shots.sort_by_key(|(modified, _)| *modified);
    let remove_count = shots.len().saturating_sub(keep);
    for (_, path) in shots.into_iter().take(remove_count) {
        let _ = std::fs::remove_file(path);
    }
}

fn chrono_timestamp_millis() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 63) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 63) as usize] as char
        } else {
            '='
        });
    }
    out
}
