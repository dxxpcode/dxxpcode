import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Copy, ExternalLink, Monitor, MousePointer2, RotateCw, Send, Square, X } from "lucide-react";
import type { PreviewInfo } from "../types";
import { Button } from "./ui/button";

type AnnotationContext = Record<string, unknown>;
type ScreenshotCapture = { path: string; dataBase64: string };
type AnnotationPoll = { payload?: AnnotationContext | null; active?: boolean; selected?: boolean };

export interface VisualAnnotationSubmission {
  instruction: string;
  context: AnnotationContext;
  screenshotPath?: string;
  preview: {
    name: string;
    url?: string;
    pid?: number;
    root?: string;
  };
}

function stateLabel(preview: PreviewInfo): string {
  switch (preview.state) {
    case "starting": return "Starting";
    case "ready": return "Live";
    case "offline": return "Offline";
    case "unavailable": return "Unavailable";
  }
}

function nested(value: unknown, path: string[]): unknown {
  let cur = value;
  for (const key of path) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}



function numberValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())) : [];
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function PreviewPane({
  previews,
  selectedName,
  running,
  obscured,
  onSelect,
  onClose,
  onStop,
  onAnnotationSubmit,
}: {
  previews: PreviewInfo[];
  selectedName?: string;
  running: boolean;
  obscured: boolean;
  onSelect: (name: string) => void;
  onClose: () => void;
  onStop: (name: string) => void;
  onAnnotationSubmit: (submission: VisualAnnotationSubmission) => void;
}) {
  const selected = useMemo(
    () => previews.find((p) => p.name === selectedName) ?? previews.find((p) => p.state === "ready") ?? previews[0],
    [previews, selectedName],
  );
  const [nonce, setNonce] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [annotationMode, setAnnotationMode] = useState(false);
  const [annotation, setAnnotation] = useState<AnnotationContext | null>(null);
  const [instruction, setInstruction] = useState("");
  const [screenshot, setScreenshot] = useState<ScreenshotCapture | null>(null);
  const [screenshotPending, setScreenshotPending] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const nativeVisible = useRef(false);
  const annotationCaptureId = useRef(0);
  const tauri = isTauriRuntime();
  const [nativeSupported, setNativeSupported] = useState(false);
  const native = tauri && nativeSupported;

  useEffect(() => {
    if (!tauri) return;
    let active = true;
    void invoke<boolean>("preview_native_supported")
      .then((supported) => { if (active) setNativeSupported(supported); })
      .catch(() => { if (active) setNativeSupported(false); });
    return () => { active = false; };
  }, [tauri]);

  const live = selected?.state === "ready" && Boolean(selected?.url);
  const blocked = !native && live && selected?.embeddable === false;
  const canStop = selected?.state !== "offline" && selected?.owned !== false;
  const canAnnotate = Boolean(native && live && !blocked);

  const hideNative = useCallback(() => {
    if (!native || !nativeVisible.current) return;
    nativeVisible.current = false;
    void invoke("preview_webview_hide").catch(() => {});
  }, [native]);

  const syncNative = useCallback(() => {
    if (!native) return;
    const el = stageRef.current;
    if (obscured) {
      if (nativeVisible.current) void invoke("preview_webview_set_visible", { visible: false }).catch(() => {});
      return;
    }
    if (!el || !live || !selected?.url) {
      hideNative();
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) {
      hideNative();
      return;
    }
    const frame = {
      x: rect.left + 1,
      y: rect.top + 1,
      width: Math.max(1, rect.width - 2),
      height: Math.max(1, rect.height - 2),
    };
    nativeVisible.current = true;
    void invoke("preview_webview_show", { url: selected.url, frame })
      .then(() => invoke("preview_webview_frame", { frame }))
      .then(() => invoke("preview_webview_set_visible", { visible: true }))
      .catch((e) => {
        nativeVisible.current = false;
        setActionError(String(e));
      });
  }, [hideNative, live, native, obscured, selected?.url]);

  useLayoutEffect(() => {
    syncNative();
    if (!native) return;
    const observer = new ResizeObserver(syncNative);
    if (stageRef.current) observer.observe(stageRef.current);
    observer.observe(document.body);
    window.addEventListener("resize", syncNative);
    const interval = window.setInterval(syncNative, 700);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncNative);
      window.clearInterval(interval);
    };
  }, [native, nonce, syncNative]);

  useEffect(() => () => {
    if (nativeVisible.current) void invoke("preview_webview_hide").catch(() => {});
  }, []);

  useEffect(() => {
    setNonce(0);
    setActionError(null);
    setAnnotationMode(false);
    setAnnotation(null);
    setInstruction("");
    setScreenshot(null);
    setScreenshotPending(false);
    annotationCaptureId.current += 1;
  }, [selected?.name]);

  useEffect(() => {
    if (!native || !annotationMode || !live) return;
    let disposed = false;
    const startedAt = Date.now();
    void invoke("preview_annotation_activate", { active: true })
      .catch((e) => setActionError(String(e)));
    let pollInFlight = false;
    const timer = window.setInterval(() => {
      if (pollInFlight) return;
      pollInFlight = true;
      void invoke<AnnotationPoll | null>("preview_annotation_poll")
        .then((result) => {
          if (disposed || !result) return;
          if (!result.payload) {
            if (result.active === false && Date.now() - startedAt > 700) setAnnotationMode(false);
            return;
          }
          setAnnotation(result.payload);
          setAnnotationMode(false);
          setScreenshotPending(true);
          const captureId = ++annotationCaptureId.current;
          void invoke<ScreenshotCapture>("preview_capture_screenshot")
            .then((shot) => {
              if (annotationCaptureId.current !== captureId) return;
              setScreenshot(shot);
              setScreenshotPending(false);
            })
            .catch((e) => {
              if (annotationCaptureId.current !== captureId) return;
              setActionError(String(e));
              setScreenshotPending(false);
            });
        })
        .catch(() => {})
        .finally(() => { pollInFlight = false; });
    }, 240);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      void invoke("preview_annotation_activate", { active: false }).catch(() => {});
    };
  }, [annotationMode, live, native]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (annotationMode) {
        setAnnotationMode(false);
        void invoke("preview_annotation_clear").catch(() => {});
      } else if (annotation) {
        clearAnnotation();
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  if (!selected) {
    return (
      <section className="preview-pane" aria-label="Application preview">
        <div className="preview-empty">
          <Monitor size={22} />
          <strong>No preview available</strong>
          <span>The agent has not started a local web application yet.</span>
        </div>
      </section>
    );
  }

  const openExternal = () => {
    if (!selected.url) return;
    setActionError(null);
    invoke("open_local_url", { url: selected.url }).catch((e) => setActionError(String(e)));
  };
  const copyUrl = () => {
    if (!selected.url) return;
    void navigator.clipboard.writeText(selected.url).catch(() => setActionError("Could not copy the preview URL"));
  };
  const reload = () => {
    setActionError(null);
    if (native) {
      void invoke("preview_webview_reload").catch((e) => setActionError(String(e)));
    } else {
      setNonce((n) => n + 1);
    }
  };
  const clearAnnotation = (discardScreenshot = true) => {
    annotationCaptureId.current += 1;
    const screenshotPath = screenshot?.path;
    setAnnotation(null);
    setInstruction("");
    setScreenshot(null);
    setScreenshotPending(false);
    setAnnotationMode(false);
    if (native) {
      void invoke("preview_annotation_clear").catch(() => {});
      if (discardScreenshot && screenshotPath) {
        void invoke("preview_delete_screenshot", { path: screenshotPath }).catch(() => {});
      }
    }
  };
  const submitAnnotation = () => {
    const trimmed = instruction.trim();
    if (!annotation || !trimmed || running) return;
    onAnnotationSubmit({
      instruction: trimmed,
      context: annotation,
      screenshotPath: screenshot?.path,
      preview: {
        name: selected.name,
        url: selected.url,
        pid: selected.pid,
        root: selected.root,
      },
    });
    clearAnnotation(false);
  };

  const elementName = text(nested(annotation, ["element", "name"]), "selected element");
  const selector = text(annotation?.selector);
  const annotationTitle = text(nested(annotation, ["title"]), "Untitled page");
  const componentNames = stringList(annotation?.components).slice(0, 3);
  const viewportWidth = numberValue(nested(annotation, ["viewport", "width"]));
  const viewportHeight = numberValue(nested(annotation, ["viewport", "height"]));
  const boxX = numberValue(nested(annotation, ["box", "x"])) ?? 0;
  const boxY = numberValue(nested(annotation, ["box", "y"])) ?? 0;
  const boxWidth = numberValue(nested(annotation, ["box", "width"])) ?? 0;
  const boxHeight = numberValue(nested(annotation, ["box", "height"])) ?? 0;
  const focusX = viewportWidth ? Math.max(0, Math.min(100, ((boxX + boxWidth / 2) / viewportWidth) * 100)) : 50;
  const focusY = viewportHeight ? Math.max(0, Math.min(100, ((boxY + boxHeight / 2) / viewportHeight) * 100)) : 35;

  return (
    <section className="preview-pane" aria-label="Application preview">
      <div className="preview-toolbar">
        <div className="preview-process">
          <Monitor size={14} aria-hidden="true" />
          {previews.length > 1 ? (
            <select
              aria-label="Preview process"
              value={selected.name}
              onChange={(e) => onSelect(e.target.value)}
            >
              {previews.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
            </select>
          ) : (
            <strong>{selected.name}</strong>
          )}
          <span className="preview-state">{stateLabel(selected)}</span>
        </div>
        <div className="preview-url" title={selected.url ?? selected.command}>{selected.url ?? selected.command}</div>
        <div className="preview-actions">
          <Button
            className="preview-action annotate-action"
            variant="ghost"
            size="icon"
            aria-label={annotationMode ? "Cancel element annotation" : "Annotate an element"}
            title={native ? (annotationMode ? "Cancel annotation" : "Annotate an element") : "Annotations require the native macOS preview"}
            aria-pressed={annotationMode}
            data-active={annotationMode || annotation ? "" : undefined}
            disabled={!canAnnotate}
            onClick={() => {
              if (annotationMode) {
                setAnnotationMode(false);
                void invoke("preview_annotation_clear").catch(() => {});
              } else {
                clearAnnotation();
                setAnnotationMode(true);
              }
            }}
          >
            <MousePointer2 size={14} />
          </Button>
          <Button className="preview-action" variant="ghost" size="icon" aria-label="Reload preview" title="Reload preview" disabled={!live} onClick={reload}>
            <RotateCw size={14} />
          </Button>
          <Button className="preview-action" variant="ghost" size="icon" aria-label="Copy preview URL" title="Copy URL" disabled={!selected.url} onClick={copyUrl}>
            <Copy size={14} />
          </Button>
          <Button className="preview-action" variant="ghost" size="icon" aria-label="Open preview externally" title="Open externally" disabled={!selected.url} onClick={openExternal}>
            <ExternalLink size={14} />
          </Button>
          <Button className="preview-action" variant="ghost" size="icon" aria-label={`Stop ${selected.name}`} title={selected.owned === false ? "Restarted preview processes cannot be stopped safely" : "Stop server"} disabled={!canStop} onClick={() => onStop(selected.name)}>
            <Square size={13} />
          </Button>
          <Button className="preview-action" variant="ghost" size="icon" aria-label="Close preview" title="Close preview" onClick={onClose}>
            <X size={14} />
          </Button>
        </div>
      </div>
      <div className={`preview-stage${annotationMode ? " annotating" : ""}`} ref={stageRef}>
        {live && !blocked ? (
          native ? (
            <div className="preview-native-placeholder" aria-hidden="true" />
          ) : (
            <iframe
              key={`${selected.name}:${nonce}`}
              className="preview-frame"
              src={selected.url}
              title={`${selected.name} application preview`}
              sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads"
              referrerPolicy="no-referrer"
            />
          )
        ) : (
          <div className="preview-empty">
            <Monitor size={22} />
            <strong>{blocked ? "Can't embed this preview" : selected.state === "starting" ? "Starting preview" : "Preview offline"}</strong>
            <span>
              {blocked
                ? (selected.embedError ?? "The application refuses framed embedding. Open it in a browser instead.")
                : selected.state === "starting"
                  ? "Waiting for the local application to finish starting."
                  : "The preview process is no longer running."}
            </span>
            {selected.url && (
              <Button variant="outline" size="sm" onClick={openExternal}>
                <ExternalLink size={13} /> Open externally
              </Button>
            )}
          </div>
        )}
      </div>
      {annotation && (
        <div className="annotation-composer" aria-label="Visual annotation">
          {screenshot?.dataBase64 && (
            <img className="annotation-shot" src={`data:image/png;base64,${screenshot.dataBase64}`} alt="Preview screenshot with the selected element highlighted" style={{ objectPosition: `${focusX}% ${focusY}%` }} />
          )}
          <div className="annotation-main">
            <div className="annotation-kicker">Visual annotation</div>
            <div className="annotation-summary">
              <strong>{elementName}</strong>
              <span title={selector}>{selector || annotationTitle}</span>
              {componentNames.map((name) => <em key={name}>{name}</em>)}
            </div>
            <textarea
              className="annotation-input"
              value={instruction}
              autoFocus
              rows={2}
              placeholder="Describe the change for this element"
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitAnnotation();
                }
              }}
            />
            <details className="annotation-details">
              <summary>Context sent to the agent</summary>
              <div className="annotation-context-hint">Selector, component ancestry, computed styles, bounded DOM excerpt, viewport, and screenshot</div>
              <pre>{JSON.stringify({ ...annotation, screenshot: screenshot?.path, preview: { name: selected.name, url: selected.url, pid: selected.pid, root: selected.root } }, null, 2)}</pre>
            </details>
          </div>
          <div className="annotation-actions">
            <Button className="annotation-cancel" variant="ghost" size="sm" onClick={clearAnnotation}>Cancel</Button>
            <Button className="annotation-send" size="sm" disabled={!instruction.trim() || running || screenshotPending} onClick={submitAnnotation}>
              <Send size={13} /> Send
            </Button>
          </div>
        </div>
      )}
      {annotationMode && (
        <div className="preview-notice" role="status">Click an element in the preview to annotate it. Press Escape to cancel.</div>
      )}
      {screenshotPending && annotation && <div className="preview-notice" role="status">Capturing the selected element screenshot…</div>}
      {running && annotation && <div className="preview-notice" role="status">Wait for the current run to finish before sending an annotation.</div>}
      {actionError && <div className="preview-notice" role="alert">{actionError}</div>}
    </section>
  );
}
