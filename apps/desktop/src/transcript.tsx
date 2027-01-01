import { memo, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, FlaskConical, Folder, ListChecks, MousePointer2, PenLine, Search, ShieldCheck, TerminalSquare } from "lucide-react";
import type { Item, Plan, Todo } from "./types";
import { TOOL_DISPLAY } from "./types";
import { md } from "./lib/markdown";

// Markdown is expensive (marked + highlight.js) — parse once per text value
// and let memo skip re-renders when the string hasn't changed.
export const Md = memo(function Md({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => md(text), [text]);
  return <div className={className} dangerouslySetInnerHTML={html} />;
});

const MENTION_RE = /(^|\s)(@[A-Za-z0-9_./~-]+(?:#\d+(?:-\d+)?)?)/g;

function UserText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(MENTION_RE)) {
    const token = match[2];
    const start = match.index + match[1].length;
    if (start > last) parts.push(text.slice(last, start));
    parts.push(<span className="mention-chip" key={key++}>{token}</span>);
    last = start + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function ItemViewImpl({ item, toolCount, tokRate = 0, onCmd }: { item: Item; toolCount?: number; tokRate?: number; onCmd?: (name: string) => void }) {
  switch (item.k) {
    case "user":
      return (
        <div className="usermsg row">
          <UserText text={item.text} />
          {item.annotation && (
            <div className="visual-annotation-ref">
              <MousePointer2 size={10} aria-hidden="true" />
              <span>Visual annotation</span>
              <strong>{item.annotation.elementName || "selected element"}</strong>
              {item.annotation.selector && <code>{item.annotation.selector}</code>}
            </div>
          )}
        </div>
      );
    case "text":
      return (
        <div className="reply row">
          <Md className="reply-body text" text={item.text} />
          {item.interrupted && <span className="interrupted">— interrupted</span>}
        </div>
      );
    case "think":
      // Reasoning tokens: live dim stream while arriving, collapsible after.
      return item.live ? (
        <div className="think row">
          <div className="think-head"><span className="think-dot" /><span className="think-shimmer">Reasoning…</span>{tokRate > 0 && <span className="think-rate">~{tokRate} tok/s</span>}</div>
          <div className="think-text">{item.text}<span className="caret tool-caret" aria-hidden /></div>
        </div>
      ) : (
        <details className="think row">
          <summary>
            {item.ms != null ? `Reasoning · ${Math.max(1, Math.round(item.ms / 1000))}s` : "Reasoning"}
            <span className="think-n">{item.text.trim().split("\n")[0].slice(0, 64)}{(item.text.trim().split("\n")[0] ?? "").length > 64 || item.text.includes("\n") ? "…" : ""}</span>
          </summary>
          <div className="think-text">{item.text}</div>
        </details>
      );
    case "tool":
      return <ToolRow item={item} />;
    case "plan": {
      const st = item.plan.stepStatus;
      const doneCount = st ? st.filter((s) => s === "completed").length : 0;
      const card = (
        <section className="reply reply-section plan row">
          <h2 className="reply-title">Plan{item.plan.amended && <span className="plan-amended">edited by you</span>}</h2>
          <div className="reply-body">
            {item.plan.summary && <p className="reply-intro">{item.plan.summary}</p>}
            <ol className="plan-steps">
              {item.plan.steps.map((s, i) => {
                const status = st?.[i];
                return (
                  <li
                    className={`plan-step${status === "completed" ? " done" : status === "in_progress" ? " active" : ""}`}
                    key={i}
                  >{s}</li>
                );
              })}
            </ol>
          </div>
        </section>
      );
      if (!item.plan.collapsed) return card;
      return (
        <details className="plan-fold row">
          <summary>
            <span className="plan-fold-title">Plan{item.plan.amended && <span className="plan-amended">edited by you</span>}</span>
            <span className="plan-fold-meta">
              {st ? `${doneCount}/${item.plan.steps.length} steps` : `${item.plan.steps.length} step${item.plan.steps.length === 1 ? "" : "s"}`}
              {item.plan.summary ? ` — ${item.plan.summary}` : ""}
            </span>
          </summary>
          {card}
        </details>
      );
    }
    case "replan":
      return (
        <div className="build-cue row">
          <button className="build-btn" onClick={() => onCmd?.("replan")}>Re-plan</button>
          <span className="build-hint">runs the same task through planning again</span>
        </div>
      );
    case "build":
      return (
        <div className="build-cue row">
          <button className="build-btn" onClick={() => onCmd?.("build")}>Build this plan</button>
          <span className="build-hint">runs the approved steps · saved to .dxxpcode/plan.md</span>
        </div>
      );
    case "todos":
      return (
        <section className="reply reply-section todos row">
          <h2 className="reply-title">Tasks</h2>
          <ul className="todo-list reply-body">
            {item.items.map((t, i) => (
              <li className={`todo-item ${t.status === "completed" ? "done" : t.status === "in_progress" ? "active" : ""}`} key={i}>
                <span className="mark">{t.status === "completed" ? "✓" : t.status === "in_progress" ? "▶" : "○"}</span>
                <span className="lbl">{t.status === "in_progress" && t.activeForm ? t.activeForm : t.content}</span>
              </li>
            ))}
          </ul>
        </section>
      );
    case "table":
      return (
        <section className="reply reply-section row">
          {item.title && <h2 className="reply-title">{item.title}</h2>}
          <div className="reply-table reply-body">
            <table className="kv">
              <tbody>
                {item.rows.map(([k, v], i) => (
                  <tr key={i}><th scope="row" className="k">{k}</th><td className="v mono">{v}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      );
    case "markdown":
      return (
        <section className="reply reply-section row">
          {item.title && <h2 className="reply-title">{item.title}</h2>}
          <Md className="reply-body text" text={item.text} />
        </section>
      );
    case "diffcard":
      return (
        <div className="card row">
          <div className="card-title">{item.title}</div>
          <div className="card-body" style={{ padding: "8px 0" }}>
            <Diff diff={item.diff} />
          </div>
        </div>
      );
    case "note":
      return <div className={`note row${item.steer ? " steer" : ""}`}>{item.steer ? "⎿ " : ""}{item.text}</div>;
    case "error":
      return (
        <div className="errrow row">
          <span className="erricon">✗</span>
          <div className="errbody">
            <div>{item.text}</div>
            {item.hint && <div className="errhint">{item.hint}</div>}
            {item.detail && (
              <details className="errdetail"><summary>details</summary><pre>{item.detail}</pre></details>
            )}
          </div>
        </div>
      );
    case "denied":
      return <div className="note row" style={{ color: "var(--red)" }}>⎿ Denied: {item.reason} ({item.tool})</div>;
    case "checkpoint":
      return (
        <div className="ckpt row">
          <span className="ckpt-dot" />
          <span className="ckpt-label">Checkpoint {item.seq}</span>
          <span className="ckpt-meta">
            {item.paths.slice(0, 4).map((p) => <FileChip key={p} path={p} />)}
            {item.paths.length > 4 && <span className="ckpt-more">+{item.paths.length - 4}</span>}
          </span>
          {onCmd && (
            <span className="ckpt-acts">
              <button className="ckpt-act" onClick={() => onCmd("/undo")}>Restore</button>
              <button className="ckpt-act" onClick={() => onCmd("/review")}>Review</button>
            </span>
          )}
        </div>
      );
    case "verify":
      return <VerifyGate item={item} />;
    case "review":
      return <ReviewGate item={item} />;
    case "done": {
      const ok = item.status === "completed";
      const cancelled = item.status === "cancelled";
      const fail = item.status === "error" || item.status === "failed";
      const tools = item.toolCalls ?? toolCount;
      const meta = [
        tools ? `${tools} tool${tools === 1 ? "" : "s"}` : null,
        item.filesChanged.length > 0 ? `${item.filesChanged.length} file${item.filesChanged.length === 1 ? "" : "s"}` : null,
        item.tokens ? fmtK(item.tokens) + " tokens" : null,
        item.verificationState === "unavailable" ? "no verifier detected" : null,
        item.reviewState === "skipped" ? "review skipped" : null,
      ].filter(Boolean).join(" · ");
      const label = ok ? "Completed" : cancelled ? "Stopped" : fail ? "Failed" : item.status === "incomplete" ? "Incomplete" : item.status === "max_iterations" ? "Stopped at limit" : item.status;
      return (
        <div className={`worked row${ok ? "" : cancelled ? " stop" : fail ? " fail" : " warn"}`}>
          <span className="worked-dot" />
          <span className="worked-label">{label}{item.secs != null ? ` ${ok ? "in" : "after"} ${fmtDuration(item.secs)}` : ""}</span>
          {meta && <span className="meta">{meta}</span>}
          {item.filesChanged.length > 0 && (
            <div className="fchips">
              {item.filesChanged.map((f) => <FileChip key={f} path={f} />)}
            </div>
          )}
        </div>
      );
    }
    case "raw":
      return <div className="note row mono">{item.text}</div>;
  }
}

// Item objects keep their identity across `setItems` appends, so memo
// skips every row except the one still streaming.
export const ItemView = memo(ItemViewImpl);

function gateDuration(ms?: number) {
  if (ms == null) return null;
  if (ms < 1000) return "<1s";
  return fmtDuration(Math.round(ms / 1000));
}

function VerifyGate({ item }: { item: Extract<Item, { k: "verify" }> }) {
  const state = item.pending ? "running" : item.stale ? "stale" : item.ok ? "passed" : "failed";
  const output = item.output?.trim();
  return (
    <div className={`quality-gate row verify-gate ${state}`}>
      <div className="quality-main">
        <span className="quality-icon" aria-hidden><FlaskConical size={13} strokeWidth={1.9} /></span>
        <span className="quality-title">Verification</span>
        <code className="quality-command">{item.command}</code>
        <span className="quality-state">{item.pending ? "Running" : item.stale ? "Superseded" : item.ok ? "Passed" : "Failed"}</span>
        {item.pending && item.startedAt ? <Elapsed since={item.startedAt} /> : gateDuration(item.ms) && <span className="quality-time">{gateDuration(item.ms)}</span>}
      </div>
      {output && (
        <details className="quality-details" open={state === "failed"}>
          <summary>{state === "failed" ? "Failure output" : "Output"}</summary>
          <pre>{output}</pre>
        </details>
      )}
    </div>
  );
}

function ReviewGate({ item }: { item: Extract<Item, { k: "review" }> }) {
  const state = item.pending ? "running" : item.stale ? "stale" : item.state ?? "skipped";
  const label = item.pending ? "Reviewing" : item.stale ? "Superseded" : state === "clean" ? "Clean" : state === "issues" ? "Issues found" : "Skipped";
  const detail = item.findings?.trim() || item.error?.trim();
  return (
    <div className={`quality-gate row review-gate ${state}`}>
      <div className="quality-main">
        <span className="quality-icon" aria-hidden><ShieldCheck size={13} strokeWidth={1.9} /></span>
        <span className="quality-title">Blind review</span>
        <span className="quality-subtitle">fresh context · diff only</span>
        <span className="quality-state">{label}</span>
        {item.pending && item.startedAt ? <Elapsed since={item.startedAt} /> : gateDuration(item.ms) && <span className="quality-time">{gateDuration(item.ms)}</span>}
      </div>
      {detail && (
        <details className="quality-details" open={state === "issues"}>
          <summary>{state === "issues" ? "Findings" : "Details"}</summary>
          <pre>{detail}</pre>
        </details>
      )}
    </div>
  );
}

const Chevron = (
  <svg className="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6"/></svg>
);


function fmtDuration(secs: number) {
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

function fmtK(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;
}

function Elapsed({ since }: { since: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.floor((Date.now() - since) / 1000);
  return <span className="elapsed">{s}s</span>;
}

const FILE_ARG_TOOLS = new Set([
  "read_file", "write_file", "edit_file", "delete_file", "list_directory", "search_files", "git_diff",
]);

type ToolItem = Extract<Item, { k: "tool" }>;
type ToolPhase = "understand" | "change" | "verify" | "execute" | "plan";

const VERIFY_COMMAND_RE = /\b(test|tests|typecheck|lint|check|build|verify|pytest|vitest|jest)\b/i;

function toolPhase(item: ToolItem): ToolPhase {
  if (item.phase === "understand" || item.phase === "change" || item.phase === "verify" || item.phase === "execute" || item.phase === "plan") return item.phase;
  if (["read_file", "list_directory", "search_files", "git_status", "git_diff", "git_log"].includes(item.tool)) return "understand";
  if (["write_file", "edit_file", "delete_file"].includes(item.tool)) return "change";
  if (["propose_plan", "todo_write"].includes(item.tool)) return "plan";
  if (["run_command", "run_background", "check_process", "kill_process"].includes(item.tool)) {
    return VERIFY_COMMAND_RE.test(item.arg) ? "verify" : "execute";
  }
  return "execute";
}

function compactTarget(item: ToolItem): string {
  const arg = item.arg.trim();
  if (!arg) return TOOL_DISPLAY[item.tool] ?? item.tool;
  if (FILE_ARG_TOOLS.has(item.tool)) return arg.split("/").pop() ?? arg;
  return arg.length > 34 ? `${arg.slice(0, 33)}…` : arg;
}

function phaseSummary(phase: ToolPhase, tools: ToolItem[]): string {
  const count = tools.length;
  const first = compactTarget(tools[0]);
  if (phase === "understand") return count === 1 ? first : `${count} inspections`;
  if (phase === "change") {
    let add = 0;
    let del = 0;
    for (const tool of tools) {
      if (!tool.diff) continue;
      const stats = diffStats(tool.diff);
      add += stats.add;
      del += stats.del;
    }
    const base = count === 1 ? first : `${count} changes`;
    return add || del ? `${base} · +${add} −${del}` : base;
  }
  if (phase === "verify") return count === 1 ? first : `${count} checks`;
  if (phase === "plan") return count === 1 ? "planning update" : `${count} planning updates`;
  return count === 1 ? first : `${count} actions`;
}

function phaseTitle(phase: ToolPhase): string {
  return phase === "understand" ? "Understand" : phase === "change" ? "Change" : phase === "verify" ? "Verify" : phase === "plan" ? "Plan" : "Execute";
}

function PhaseIcon({ phase }: { phase: ToolPhase }) {
  const Icon = phase === "understand" ? Search : phase === "change" ? PenLine : phase === "verify" ? FlaskConical : phase === "plan" ? ListChecks : TerminalSquare;
  return <Icon size={13} strokeWidth={1.9} />;
}

function PhaseGroup({ phase, seg, onCmd }: { phase: ToolPhase; seg: Grouped[]; onCmd?: (name: string) => void }) {
  const tools = seg.map((g) => g.item as ToolItem);
  const anyPending = tools.some((tool) => tool.pending);
  const anyError = tools.some((tool) => tool.isError);
  const [open, setOpen] = useState(anyPending);
  const bodyId = useId();
  useEffect(() => {
    setOpen(anyPending);
  }, [anyPending]);
  const state = anyPending ? "running" : anyError ? "failed" : "complete";
  return (
    <section className={`activity-phase phase-${phase} ${state}`}>
      <button className="phase-summary" type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
        <span className="phase-icon" aria-hidden><PhaseIcon phase={phase} /></span>
        <span className="phase-title">{phaseTitle(phase)}</span>
        <span className="phase-meta">{phaseSummary(phase, tools)}</span>
        {anyPending && <span className="phase-state">Running</span>}
        {!anyPending && anyError && <span className="phase-state error">Failed</span>}
        {!anyPending && !anyError && phase === "verify" && <span className="phase-state passed">Passed</span>}
        <ChevronDown className={`phase-chevron${open ? " open" : ""}`} size={13} strokeWidth={1.9} aria-hidden />
      </button>
      {open && (
        <div className="phase-tools" id={bodyId}>
          {seg.map((it) => (
            <ItemView key={it.idx} item={it.item} onCmd={onCmd} />
          ))}
        </div>
      )}
    </section>
  );
}

function TGroupImpl({ seg, onCmd }: { seg: Grouped[]; onCmd?: (name: string) => void }) {
  const phases = useMemo(() => {
    const grouped: { phase: ToolPhase; seg: Grouped[] }[] = [];
    for (const entry of seg) {
      if (entry.item.k !== "tool") continue;
      const phase = toolPhase(entry.item);
      const last = grouped[grouped.length - 1];
      if (last?.phase === phase) last.seg.push(entry);
      else grouped.push({ phase, seg: [entry] });
    }
    return grouped;
  }, [seg]);
  return (
    <div className="run-ledger">
      {phases.map((group, index) => (
        <PhaseGroup key={`${group.phase}-${group.seg[0]?.idx ?? index}`} phase={group.phase} seg={group.seg} onCmd={onCmd} />
      ))}
    </div>
  );
}

// Grouped wrappers are rebuilt on every render — compare by item identity
// so finished groups don't re-render while siblings stream.
export const TGroup = memo(TGroupImpl, (a, b) =>
  a.onCmd === b.onCmd &&
  a.seg.length === b.seg.length &&
  a.seg.every((g, i) => g.idx === b.seg[i].idx && g.item === b.seg[i].item),
);

type ProgressStep = { label: string; activeLabel?: string; status: string };

export function RunProgress({ plan, todos, running, completed = false }: { plan?: Plan; todos?: Todo[]; running: boolean; completed?: boolean }) {
  const sourceSteps: ProgressStep[] = todos?.length
    ? todos.map((todo) => ({ label: todo.content, activeLabel: todo.activeForm, status: todo.status }))
    : (plan?.steps ?? []).map((step, index) => ({ label: step, status: plan?.stepStatus?.[index] ?? "pending" }));
  const steps = sourceSteps;
  const [open, setOpen] = useState(running);
  const bodyId = useId();
  useEffect(() => {
    setOpen(running);
  }, [running]);
  if (!steps.length) return null;
  const done = steps.filter((step) => step.status === "completed").length;
  const activeIndex = steps.findIndex((step) => step.status === "in_progress");
  const active = activeIndex >= 0 ? steps[activeIndex] : undefined;
  const complete = done === steps.length;
  const position = complete ? `${done}/${steps.length}` : activeIndex >= 0 ? `Step ${activeIndex + 1} of ${steps.length}` : `${done}/${steps.length}`;
  const unfinishedAfterCompletion = completed && !complete;
  const current = active ? (active.activeLabel ?? active.label) : complete ? "Complete" : unfinishedAfterCompletion ? "Checklist unfinished" : (plan?.summary ?? "Execution plan");
  const percent = Math.round((done / steps.length) * 100);
  return (
    <section className={`run-progress row${complete ? " complete" : unfinishedAfterCompletion ? " unfinished" : ""}`}>
      <button className="progress-summary" type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
        <span className="progress-icon" aria-hidden><ListChecks size={13} strokeWidth={1.9} /></span>
        <span className="progress-count">{position}</span>
        <span className="progress-current">{current}</span>
        <span className="progress-meter" aria-hidden><span style={{ width: `${percent}%` }} /></span>
        <ChevronDown className={`phase-chevron${open ? " open" : ""}`} size={13} strokeWidth={1.9} aria-hidden />
      </button>
      {open && (
        <div className="progress-body" id={bodyId}>
          {plan?.summary && <p className="progress-intro">{plan.summary}{plan.amended && <span className="plan-amended">edited by you</span>}</p>}
          <ol className="progress-steps">
            {steps.map((step, index) => (
              <li className={`progress-step${step.status === "completed" ? " done" : step.status === "in_progress" ? " active" : ""}`} key={index}>
                <span className="progress-step-mark" aria-hidden />
                <span>{step.status === "in_progress" && step.activeLabel ? step.activeLabel : step.label}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function FileChip({ path }: { path: string }) {
  const base = path.split("/").pop() ?? path;
  const dir = path.slice(0, path.length - base.length);
  return (
    <button
      className="fchip"
      title={`${path} — click to copy`}
      onClick={() => void navigator.clipboard.writeText(path)}
    >
      <span className="dc-path">
        <span className="dc-base">{base}</span>
        {dir && <span className="dc-dir">{dir}</span>}
      </span>
    </button>
  );
}

function toolName(item: ToolItem): string {
  if (item.tool === "run_command") return VERIFY_COMMAND_RE.test(item.arg) ? "Verify" : "Run";
  if (item.tool === "run_background") return "Start";
  if (item.tool === "check_process") return "Monitor";
  if (item.tool === "kill_process") return "Stop";
  return TOOL_DISPLAY[item.tool] ?? item.tool;
}

function outputSummary(output: string): string | undefined {
  const lines = output.split("\n").filter((line) => line.trim());
  if (!lines.length) return undefined;
  const failure = lines.find((line) => /\b(error|failed|failure)\b/i.test(line) && !/\b0\s+(failed|failures?|errors?)\b/i.test(line));
  if (failure) return failure.trim().slice(0, 120);
  const tests = lines.find((line) => /(\d+\s+(tests?|specs?)\s+passed|test result:\s*ok|typecheck passed|build succeeded)/i.test(line));
  return (tests ?? lines[0]).trim().slice(0, 120);
}

function ToolRow({ item }: { item: Extract<Item, { k: "tool" }> }) {
  const name = toolName(item);
  const first = item.out ? outputSummary(item.out) : undefined;
  // While running, show the tail of the streamed output; once finished it
  // collapses into the usual details/summary.
  const tail = item.pending && item.out?.trim()
    ? item.out.trimEnd().split("\n").slice(-6).join("\n")
    : null;
  const dstat = item.diff ? diffStats(item.diff) : null;
  return (
    <div className={`tool row${item.isError ? " err" : ""}${item.pending ? " pending" : ""}`}>
      <div className="head">
        <span className="tsym" aria-hidden>{item.pending ? "·" : item.isError ? "×" : "✓"}</span>
        <span className="name">{name}</span>
        {item.arg && <span className="arg">{item.arg}</span>}
        {dstat && (dstat.add > 0 || dstat.del > 0) && (
          <span className="tstat"><span className="ds-add">+{dstat.add}</span><span className="ds-del">−{dstat.del}</span></span>
        )}
        {item.pending && (
          <>
            <span className="caret tool-caret" aria-hidden />
            {item.startedAt && <Elapsed since={item.startedAt} />}
          </>
        )}
      </div>
      {item.think && (
        <details className="think tool-think">
          <summary>
            {item.think.ms != null ? `Reasoning · ${Math.max(1, Math.round(item.think.ms / 1000))}s` : "Reasoning"}
            <span className="think-n">{item.think.text.trim().split("\n")[0].slice(0, 64)}…</span>
          </summary>
          <div className="think-text">{item.think.text}</div>
        </details>
      )}
      {tail && <div className="out live">{tail}</div>}
      {!item.pending && item.out && item.out.trim() && !item.diff ? (
        <details>
          <summary className={item.isError ? "" : ""}>{item.isError ? "error: " : ""}{first}{item.out.split("\n").length > 1 ? ` (+${item.out.split("\n").length - 1} lines)` : ""}</summary>
          <div className={`out${item.isError ? " err" : ""}`}>{item.out}</div>
        </details>
      ) : null}
    </div>
  );
}

type Grouped = { idx: number; item: Item };

// Turn = a user prompt plus everything until the next one — rendered in a
// turn wrapper so prompts read as separators and whitespace does the
// grouping.
export function groupTurns(segs: (Grouped | Grouped[])[]): (Grouped | Grouped[])[][] {
  const turns: (Grouped | Grouped[])[][] = [[]];
  for (const s of segs) {
    if (!Array.isArray(s) && s.item.k === "user") turns.push([]);
    turns[turns.length - 1].push(s);
  }
  return turns.filter((t) => t.length > 0);
}

export function groupItems(items: Item[]): (Grouped | Grouped[])[] {
  const segs: (Grouped | Grouped[])[] = [];
  items.forEach((item, idx) => {
    const last = segs[segs.length - 1];
    if (item.k === "tool") {
      if (Array.isArray(last)) last.push({ idx, item });
      else segs.push([{ idx, item }]);
    } else {
      segs.push({ idx, item });
    }
  });
  return segs;
}

const SUMMARY_CLAMP_LINES = 6;

// Plan approval body: summary + editable step list. Steps are borderless
// inputs (rail-rename style); the user's edited steps ride back on the
// approve message.
export function PlanApproval({
  summary,
  steps,
  extraChoice,
  onAnswer,
}: {
  summary: string;
  steps: string[];
  extraChoice?: { choice: string; label: string };
  onAnswer: (choice: string, steps: string[]) => void;
}) {
  const [edited, setEdited] = useState<string[]>(steps);
  const finalSteps = () => edited.map((s) => s.trim()).filter(Boolean);
  return (
    <>
      <div className="agent-review-body">
        {summary && <Md className="plan-summary text" text={summary} />}
        <ol className="plan-edit">
          {edited.map((s, i) => (
            <li className="plan-edit-row" key={i}>
              <input
                className="plan-edit-input"
                value={s}
                placeholder="Describe the step…"
                aria-label={`Plan step ${i + 1}`}
                onChange={(e) => setEdited((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))}
              />
              <button
                className="plan-edit-del"
                aria-label={`Remove step ${i + 1}`}
                title="Remove step"
                onClick={() => setEdited((cur) => cur.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
        <button className="plan-edit-add" onClick={() => setEdited((cur) => [...cur, ""])}>+ add step</button>
      </div>
      <div className="agent-review-actions">
        <button className="agent-action primary" onClick={() => onAnswer("y", finalSteps())}>Approve plan</button>
        <button className="agent-action danger" onClick={() => onAnswer("n", [])}>Deny</button>
        {extraChoice && (
          <button className="agent-action quiet" onClick={() => onAnswer(extraChoice.choice, finalSteps())}>
            {extraChoice.label}
          </button>
        )}
      </div>
    </>
  );
}

export function ApprovalSummary({ text, kind }: { text: string; kind: "plan" | "tool" }) {
  const [open, setOpen] = useState(false);
  const long = text.split("\n").length > SUMMARY_CLAMP_LINES + 2;
  return (
    <div className={`summary-md${long && !open ? " clamped" : ""}`}>
      <div className="summary-cap">{kind === "plan" ? "Plan" : "Command"}</div>
      <Md className="text" text={text} />
      {long && (
        <button className="summary-more" onClick={() => setOpen((v) => !v)}>
          {open ? "show less" : `show ${text.split("\n").length - SUMMARY_CLAMP_LINES} more lines`}
        </button>
      )}
    </div>
  );
}

export function diffStats(diff: string): { add: number; del: number } {
  let add = 0, del = 0;
  for (const l of diff.split("\n")) {
    if (l.startsWith("+") && !l.startsWith("+++")) add++;
    else if (l.startsWith("-") && !l.startsWith("---")) del++;
  }
  return { add, del };
}

type DiffRow = { cls: string; line: string; sign: string; text: string; chg?: [number, number] };

// Pair each run of deletions with the following run of additions and highlight
// the differing infix inside each paired line (common prefix/suffix trimmed).
function wordChanges(rows: DiffRow[]) {
  let i = 0;
  while (i < rows.length) {
    if (rows[i].cls !== "del") { i++; continue; }
    let j = i;
    while (j < rows.length && rows[j].cls === "del") j++;
    let k = j;
    while (k < rows.length && rows[k].cls === "add") k++;
    const dels = rows.slice(i, j), adds = rows.slice(j, k);
    for (let n = 0; n < Math.min(dels.length, adds.length); n++) {
      const a = dels[n].text, b = adds[n].text;
      let pre = 0;
      while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
      let suf = 0;
      while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
      if (a.length - pre - suf > 0) dels[n].chg = [pre, a.length - suf];
      if (b.length - pre - suf > 0) adds[n].chg = [pre, b.length - suf];
    }
    i = k;
  }
}

function DiffImpl({ diff }: { diff: string }) {
  const [expanded, setExpanded] = useState(false);
  const rows: DiffRow[] = [];
  let oldN = 0, newN = 0;
  for (const l of diff.split("\n")) {
    const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@\s*(.*)$/.exec(l);
    if (h) {
      oldN = Number(h[1]); newN = Number(h[2]);
      rows.push({ cls: "hunk", line: "", sign: "", text: h[3]?.trim() ? `in ${h[3].trim()}` : "Changes" });
    } else if (l.startsWith("@@")) {
      rows.push({ cls: "hunk", line: "", sign: "", text: "Changes" });
    } else if (l.startsWith("+++") || l.startsWith("---") || l.startsWith("diff ") || l.startsWith("index ")) {
      continue;
    } else if (l.startsWith("+")) {
      rows.push({ cls: "add", line: newN ? String(newN++) : "", sign: "+", text: l.slice(1) });
    } else if (l.startsWith("-")) {
      rows.push({ cls: "del", line: oldN ? String(oldN++) : "", sign: "−", text: l.slice(1) });
    } else if (l.startsWith("\\")) {
      rows.push({ cls: "note", line: "", sign: "", text: l });
    } else if (oldN > 0 || newN > 0) {
      const line = newN ? String(newN) : String(oldN);
      if (oldN) oldN++;
      if (newN) newN++;
      rows.push({ cls: "ctx", line, sign: "", text: l.startsWith(" ") ? l.slice(1) : l });
    }
  }
  wordChanges(rows);
  // Fold long runs of context lines (keep head+tail, collapse the middle).
  const FOLD_KEEP = 2;
  const view: (DiffRow | { fold: number })[] = [];
  let n = 0;
  while (n < rows.length) {
    if (rows[n].cls === "ctx" && rows[n].line) {
      let m = n;
      while (m < rows.length && rows[m].cls === "ctx" && rows[m].line) m++;
      const run = m - n;
      if (!expanded && run > FOLD_KEEP * 2 + 1) {
        view.push(...rows.slice(n, n + FOLD_KEEP), { fold: run - FOLD_KEEP * 2 }, ...rows.slice(m - FOLD_KEEP, m));
      } else {
        view.push(...rows.slice(n, m));
      }
      n = m;
    } else {
      view.push(rows[n]); n++;
    }
  }
  const renderText = (r: DiffRow) => {
    const body = r.chg
      ? <>{syntaxSpans(r.text.slice(0, r.chg[0]))}<mark className="chg">{syntaxSpans(r.text.slice(r.chg[0], r.chg[1]))}</mark>{syntaxSpans(r.text.slice(r.chg[1]))}</>
      : syntaxSpans(r.text);
    return <span className="code">{body}</span>;
  };
  return (
    <div className="diff">
      {view.map((r, i) =>
        "fold" in r ? (
          <button className="ln fold" key={i} onClick={() => setExpanded(true)}>
            <span className="gutter" /><span className="sign" /><span>⋮ {r.fold} unchanged lines</span>
          </button>
        ) : r.cls === "hunk" ? (
          <div className="ln hunk" key={i}><span className="gutter" /><span className="hunkchip">{r.text}</span></div>
        ) : (
          <div className={`ln ${r.cls}`} key={i}>
            <span className="gutter">{r.line}</span>
            <span className="sign">{r.sign}</span>
            {renderText(r)}
          </div>
        ),
      )}
    </div>
  );
}

export const Diff = memo(DiffImpl);

const SYN_RE = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\/\/.*|\/\*.*\*\/|#(?!include)[^\n]*)|\b(\d[\d_]*(?:\.\d+)?)\b|\b(const|let|var|function|return|if|else|elif|for|while|do|switch|case|break|continue|import|from|export|default|class|extends|new|this|self|struct|enum|fn|pub|use|impl|trait|def|print|None|True|False|null|undefined|async|await|try|catch|except|finally|match|mod|type|interface|static|void|int|float|str|bool|mut|ref|move|where|in|is|and|or|not)\b/g;

function syntaxSpans(text: string) {
  const out: React.ReactNode[] = [];
  let last = 0, k = 0;
  for (const m of text.matchAll(SYN_RE)) {
    const i = m.index!;
    if (i > last) out.push(text.slice(last, i));
    const cls = m[1] ? "syn-str" : m[2] ? "syn-com" : m[3] ? "syn-num" : "syn-kw";
    out.push(<span key={k++} className={cls}>{m[0]}</span>);
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 442 270" fill="currentColor" role="img" aria-label="DxxpCode" className={className}>
      <path pathLength={1000} d="M0 0L95 135L0 270H66L257 0H191L128.5 88L66 0ZM375 0L185.5 270H252L314 183L375.5 270H441L347 135L441.5 0ZM267 23L234 70L272 123.5L305.5 76.5ZM171 148L138 195L176 248.5L209.5 201.5Z" />
    </svg>
  );
}

