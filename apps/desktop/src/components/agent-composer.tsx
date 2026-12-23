import type { RefObject } from "react";
import { ArrowUp, ChevronDown, CornerDownLeft, Folder, GitBranch, ListEnd, Square, X } from "lucide-react";
import type { ReadyInfo } from "../types";
import { ComposerSelector } from "./composer-selector";
import { PermissionSelector } from "./permission-selector";
import { Button } from "./ui/button";

interface WorkerTask {
  id: number;
  text: string;
  phase: "running" | "done" | "failed" | "merged" | "discarded";
  status: string;
  result?: string;
}

interface CommandInfo {
  name: string;
  desc: string;
}

interface FileSuggestion {
  name: string;
  desc: string;
}

export function AgentComposer({
  ready,
  input,
  setInput,
  chatMode,
  planMode,
  setPlanMode,
  running,
  setupOpen,
  palette,
  files,
  cmdSel,
  setCmdSel,
  submit,
  submitAction,
  submitLabel,
  completeMention,
  clearSuggestions,
  queue,
  setQueue,
  workers,
  startParallel,
  stopWorker,
  resolveWorker,
  modelOpts,
  sendCommand,
  runBuiltin,
  openProject,
  cancelRun,
  taRef,
  composerRef,
  suggestionsRef,
  status,
  tokenRate,
  waitingForReview,
}: {
  ready: ReadyInfo | null;
  input: string;
  setInput: (value: string) => void;
  chatMode: boolean;
  planMode: boolean;
  setPlanMode: (value: boolean | ((current: boolean) => boolean)) => void;
  running: boolean;
  setupOpen: boolean;
  palette: CommandInfo[];
  files: FileSuggestion[];
  cmdSel: number;
  setCmdSel: (value: number | ((current: number) => number)) => void;
  submit: () => void;
  submitAction: string;
  submitLabel: string;
  completeMention: (name: string) => void;
  clearSuggestions: () => void;
  queue: string[];
  setQueue: (value: string[] | ((current: string[]) => string[])) => void;
  workers: WorkerTask[];
  startParallel: (text: string, index: number) => Promise<void>;
  stopWorker: (id: number) => void;
  resolveWorker: (id: number, merge: boolean) => Promise<void>;
  modelOpts: string[];
  sendCommand: (name: string) => void;
  runBuiltin: (name: string) => void;
  openProject: () => void;
  cancelRun: () => void;
  taRef: RefObject<HTMLTextAreaElement | null>;
  composerRef: RefObject<HTMLDivElement | null>;
  suggestionsRef: RefObject<HTMLDivElement | null>;
  status: string | null;
  tokenRate: number;
  waitingForReview: boolean;
}) {
  const activeWorkers = workers.filter((w) => w.phase !== "merged" && w.phase !== "discarded");
  const activity = waitingForReview ? "Waiting for review" : status;
  const setupLocked = setupOpen || Boolean(ready?.needsSetup);

  return (
    <div className="agent-composer" ref={composerRef}>
      {palette.length > 0 && (
        <div className="agent-suggestions" ref={suggestionsRef}>
          {palette.map((command, index) => (
            <button
              type="button"
              key={command.name}
              className={`agent-suggestion${index === Math.min(cmdSel, palette.length - 1) ? " sel" : ""}`}
              onMouseDown={(event) => {
                event.preventDefault();
                setInput(command.name);
                setCmdSel(0);
                taRef.current?.focus();
              }}
            >
              <span className="mono agent-suggestion-command">{command.name}</span>
              <span className="agent-suggestion-desc">{command.desc}</span>
            </button>
          ))}
        </div>
      )}
      {palette.length === 0 && files.length > 0 && (
        <div className="agent-suggestions" ref={suggestionsRef}>
          {files.map((file, index) => (
            <button
              type="button"
              key={file.name}
              className={`agent-suggestion${index === Math.min(cmdSel, files.length - 1) ? " sel" : ""}`}
              onMouseDown={(event) => {
                event.preventDefault();
                completeMention(file.name);
              }}
            >
              <span className="mono agent-suggestion-command">{file.name}</span>
              <span className="agent-suggestion-desc">{file.desc}</span>
            </button>
          ))}
        </div>
      )}

      {queue.length > 0 && (
        <div className="agent-queue" aria-label="Queued tasks">
          {queue.map((text, index) => (
            <div className="agent-queue-row" key={`${index}-${text.slice(0, 12)}`}>
              <span className="agent-queue-label mono">{index === 0 ? "next" : `+${index}`}</span>
              <span className="agent-queue-text truncate">{text}</span>
              {ready?.project.git && (
                <button type="button" className="agent-queue-action" title="Run now in a git worktree" aria-label="Run now in a git worktree" onClick={() => void startParallel(text, index)}>
                  <GitBranch size={11} />
                </button>
              )}
              <button type="button" className="agent-queue-action" title="Drop from queue" aria-label="Drop from queue" onClick={() => setQueue((q) => q.filter((_, j) => j !== index))}>
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      {activeWorkers.length > 0 && (
        <div className="agent-queue" aria-label="Parallel tasks">
          {activeWorkers.map((worker) => (
            <div className="agent-queue-row agent-worker-row" key={worker.id}>
              <span className="agent-queue-label mono">{worker.phase === "running" ? "‖" : worker.phase === "done" ? "✓" : "×"}</span>
              <span className="agent-queue-text truncate">{worker.text}</span>
              {worker.phase === "running" && (
                <>
                  <span className="agent-worker-status mono truncate">{worker.status}</span>
                  <button type="button" className="agent-queue-action" title="Stop and discard worktree" aria-label="Stop and discard worktree" onClick={() => stopWorker(worker.id)}>
                    <X size={11} />
                  </button>
                </>
              )}
              {worker.phase === "done" && (
                <>
                  <button type="button" className="agent-worker-action mono" onClick={() => void resolveWorker(worker.id, true)}>merge</button>
                  <button type="button" className="agent-worker-action mono" onClick={() => void resolveWorker(worker.id, false)}>discard</button>
                </>
              )}
              {worker.phase === "failed" && (
                <button type="button" className="agent-worker-action mono" title={worker.result} onClick={() => void resolveWorker(worker.id, false)}>discard</button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="agent-composer-stack">
        {(activity || tokenRate > 0) && (
          <div className="agent-composer-activity" role="status">
            {activity && <span>{activity}</span>}
            {tokenRate > 0 && <span className="agent-token-rate">{tokenRate} tok/s</span>}
          </div>
        )}
        <div className="agent-inputbox">
          <textarea
            ref={taRef}
            rows={1}
            autoFocus
            aria-label={chatMode ? "Codebase question" : "Task prompt"}
            placeholder={chatMode ? "Ask about this codebase…" : planMode ? "Describe the task to plan…" : "Describe a task…"}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
              const rows = palette.length > 0 ? palette.length : files.length;
              if (rows > 0 && event.key === "ArrowDown") {
                event.preventDefault();
                setCmdSel((selected) => (selected + 1) % rows);
              } else if (rows > 0 && event.key === "ArrowUp") {
                event.preventDefault();
                setCmdSel((selected) => (selected - 1 + rows) % rows);
              } else if (event.key === "Tab" && event.shiftKey) {
                event.preventDefault();
                setPlanMode((value) => !value);
              } else if (event.key === "Tab" && files.length > 0) {
                event.preventDefault();
                completeMention(files[Math.min(cmdSel, files.length - 1)].name);
                setCmdSel(0);
              } else if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit();
              } else if (event.key === "Escape") {
                if (palette.length > 0 || files.length > 0) {
                  clearSuggestions();
                  if (palette.length > 0) setInput("");
                } else if (running) cancelRun();
              }
            }}
          />
          <div className="agent-composer-toolbar">
            <div className="agent-composer-controls">
              {ready && (
                <>
                  <ComposerSelector
                    model={ready.model}
                    models={modelOpts}
                    provider={ready.provider}
                    effort={ready.effort ?? "default"}
                    disabled={running || setupLocked}
                    disabledReason={running ? "Available after this run" : "Complete setup to change model and effort"}
                    onModelsOpen={() => sendCommand("/models")}
                    onModelChange={(value) => sendCommand(`/model ${value}`)}
                    onCustomModel={() => runBuiltin("/model")}
                    onEffortChange={(value) => sendCommand(`/effort ${value}`)}
                    onCommit={() => taRef.current?.focus()}
                  />
                  <span className="agent-control-divider" aria-hidden="true" />
                  <PermissionSelector
                    mode={ready.mode}
                    plan={planMode}
                    disabled={setupLocked}
                    planLocked={running}
                    onChange={(value) => sendCommand(`/approval ${value}`)}
                    onPlanChange={setPlanMode}
                    onCommit={() => taRef.current?.focus()}
                  />
                  {ready.variant && (
                    <>
                      <span className="agent-control-divider" aria-hidden="true" />
                      <span className="agent-variant" title={`Model variant: ${ready.variant}`}>{ready.variant}</span>
                    </>
                  )}
                </>
              )}
            </div>
            <div className="agent-composer-actions">
              {running && <Button variant="ghost" size="icon" className="agent-stop" aria-label="Stop task" title="Stop task (Esc)" onClick={cancelRun}><Square size={13} /></Button>}
              <Button size="icon" className="agent-submit" aria-label={submitLabel} title={submitLabel} disabled={!ready || !input.trim()} onClick={() => { submit(); taRef.current?.focus(); }}>
                {submitAction === "queue" ? <ListEnd size={16} /> : submitAction === "complete" ? <CornerDownLeft size={16} /> : <ArrowUp size={17} />}
              </Button>
            </div>
          </div>
        </div>
        {ready && (
          <div className="agent-context-tray">
            <button type="button" className="agent-context-item" aria-label={`Change project: ${ready.project.name}`} title="Change project" onClick={openProject}>
              <Folder size={12} />
              <span className="agent-context-label">{ready.project.name}</span>
              <ChevronDown size={11} className="agent-context-chevron" />
            </button>
            {ready.project.git && (
              <span className="agent-context-item static" title={ready.project.git.dirty ? `On ${ready.project.git.branch} · uncommitted changes` : `On ${ready.project.git.branch}`}>
                <GitBranch size={12} />
                <span className="agent-context-label mono">{ready.project.git.branch}{ready.project.git.dirty ? "*" : ""}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
