import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Copy, ExternalLink, Monitor, RotateCw, Square, X } from "lucide-react";
import type { PreviewInfo } from "../types";
import { Button } from "./ui/button";

function stateLabel(preview: PreviewInfo): string {
  switch (preview.state) {
    case "starting": return "Starting";
    case "ready": return "Live";
    case "offline": return "Offline";
    case "unavailable": return "Unavailable";
  }
}

export function PreviewPane({
  previews,
  selectedName,
  onSelect,
  onClose,
  onStop,
}: {
  previews: PreviewInfo[];
  selectedName?: string;
  onSelect: (name: string) => void;
  onClose: () => void;
  onStop: (name: string) => void;
}) {
  const selected = useMemo(
    () => previews.find((p) => p.name === selectedName) ?? previews.find((p) => p.state === "ready") ?? previews[0],
    [previews, selectedName],
  );
  const [nonce, setNonce] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  useEffect(() => {
    setNonce(0);
    setActionError(null);
  }, [selected?.name]);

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

  const live = selected.state === "ready" && Boolean(selected.url);
  const blocked = live && selected.embeddable === false;
  const canStop = selected.state !== "offline" && selected.owned !== false;
  const openExternal = () => {
    if (!selected.url) return;
    setActionError(null);
    invoke("open_local_url", { url: selected.url }).catch((e) => setActionError(String(e)));
  };
  const copyUrl = () => {
    if (!selected.url) return;
    void navigator.clipboard.writeText(selected.url).catch(() => setActionError("Could not copy the preview URL"));
  };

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
          <span className={`preview-state ${selected.state}`}>{stateLabel(selected)}</span>
        </div>
        <div className="preview-url mono" title={selected.url ?? selected.command}>
          {selected.url ?? "Waiting for a local URL…"}
        </div>
        <div className="preview-actions">
          <Button variant="ghost" size="icon" className="preview-action" aria-label="Reload preview" title="Reload preview" disabled={!live} onClick={() => setNonce((n) => n + 1)}>
            <RotateCw size={14} />
          </Button>
          <Button variant="ghost" size="icon" className="preview-action" aria-label="Open preview externally" title="Open externally" disabled={!selected.url} onClick={openExternal}>
            <ExternalLink size={14} />
          </Button>
          <Button variant="ghost" size="icon" className="preview-action" aria-label="Copy preview URL" title="Copy URL" disabled={!selected.url} onClick={copyUrl}>
            <Copy size={14} />
          </Button>
          <Button variant="ghost" size="icon" className="preview-action" aria-label={`Stop ${selected.name}`} title={selected.owned === false ? "Restarted preview processes cannot be stopped safely" : "Stop server"} disabled={!canStop} onClick={() => onStop(selected.name)}>
            <Square size={13} />
          </Button>
          <Button variant="ghost" size="icon" className="preview-action" aria-label="Close preview" title="Close preview" onClick={onClose}>
            <X size={14} />
          </Button>
        </div>
      </div>
      {actionError && <div className="preview-notice" role="status">{actionError}</div>}
      <div className="preview-stage">
        {live && !blocked ? (
          <iframe
            key={`${selected.name}:${nonce}`}
            className="preview-frame"
            src={selected.url}
            title={`${selected.name} application preview`}
            sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="preview-empty">
            <Monitor size={22} />
            <strong>{blocked ? "Can't embed this preview" : selected.state === "starting" ? "Starting preview" : selected.state === "offline" ? "Preview offline" : "Preview unavailable"}</strong>
            <span>
              {blocked
                ? selected.embedError ?? "The application prevents embedding. Open it in your browser instead."
                : selected.state === "starting"
                  ? "Waiting for the local web server to respond."
                  : selected.state === "offline"
                    ? "The preview server has stopped. Restart it from the project or ask the agent to run it again."
                    : "No loopback URL was detected for this process."}
            </span>
            {selected.url && (
              <Button variant="outline" onClick={openExternal}>
                <ExternalLink size={13} />
                Open externally
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
