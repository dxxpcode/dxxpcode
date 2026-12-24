import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, FileCode2, ListChecks, Maximize2, X } from "lucide-react";
import type { Approval } from "../types";
import { TOOL_DISPLAY } from "../types";
import { ApprovalSummary, diffStats, PlanApproval } from "../transcript";

interface DiffReview {
  id: number;
  path: string;
  diff: string;
  decided?: string;
}

type XcodeDiffRow = {
  kind: "add" | "del" | "ctx" | "note";
  oldLine: number | null;
  newLine: number | null;
  text: string;
  chg?: [number, number];
};

type XcodeHunk = {
  oldStart: number;
  newStart: number;
  label: string;
  rows: XcodeDiffRow[];
};

function markWordChanges(rows: XcodeDiffRow[]) {
  let i = 0;
  while (i < rows.length) {
    if (rows[i].kind !== "del") { i++; continue; }
    let j = i;
    while (j < rows.length && rows[j].kind === "del") j++;
    let k = j;
    while (k < rows.length && rows[k].kind === "add") k++;
    const dels = rows.slice(i, j);
    const adds = rows.slice(j, k);
    for (let n = 0; n < Math.min(dels.length, adds.length); n++) {
      const a = dels[n].text;
      const b = adds[n].text;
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

function parseHunks(diff: string): XcodeHunk[] {
  const hunks: XcodeHunk[] = [];
  let current: XcodeHunk | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const line of diff.split("\n")) {
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@\s*(.*)$/.exec(line);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[3]);
      const context = hunk[5]?.trim();
      const newCount = Number(hunk[4] ?? "1");
      const range = newCount > 1 ? `Lines ${newLine}–${newLine + newCount - 1}` : `Line ${newLine}`;
      current = { oldStart: oldLine, newStart: newLine, label: context ? `in ${context}` : range, rows: [] };
      hunks.push(current);
      continue;
    }
    if (!current || line === "" || line.startsWith("+++") || line.startsWith("---") || line.startsWith("diff ") || line.startsWith("index ")) continue;
    if (line.startsWith("+")) {
      current.rows.push({ kind: "add", oldLine: null, newLine, text: line.slice(1) });
      newLine++;
    } else if (line.startsWith("-")) {
      current.rows.push({ kind: "del", oldLine, newLine: null, text: line.slice(1) });
      oldLine++;
    } else if (line.startsWith("\\")) {
      current.rows.push({ kind: "note", oldLine: null, newLine: null, text: "No newline at end of file" });
    } else {
      current.rows.push({ kind: "ctx", oldLine, newLine, text: line.startsWith(" ") ? line.slice(1) : line });
      oldLine++;
      newLine++;
    }
  }
  const result = hunks.filter((h) => h.rows.length > 0);
  result.forEach((h) => markWordChanges(h.rows));
  return result;
}

function rowText(row: XcodeDiffRow) {
  if (!row.chg) return row.text || " ";
  return (
    <>
      {row.text.slice(0, row.chg[0])}
      <mark className={`xcode-word ${row.kind}`}>{row.text.slice(row.chg[0], row.chg[1])}</mark>
      {row.text.slice(row.chg[1])}
    </>
  );
}

function XcodeDiff({ hunks, idPrefix, wide = false }: { hunks: XcodeHunk[]; idPrefix: string; wide?: boolean }) {
  const [contextExpanded, setContextExpanded] = useState(false);
  const totalRows = hunks.reduce((count, hunk) => count + hunk.rows.length, 0);
  const changeTicks: number[] = [];
  let rowNumber = 0;
  hunks.forEach((hunk) => {
    hunk.rows.forEach((row) => {
      rowNumber++;
      if (row.kind === "add" || row.kind === "del") changeTicks.push(rowNumber / Math.max(1, totalRows));
    });
  });

  const rowsFor = (rows: XcodeDiffRow[]) => {
    const view: (XcodeDiffRow | { fold: number })[] = [];
    let index = 0;
    while (index < rows.length) {
      if (rows[index].kind !== "ctx") {
        view.push(rows[index]);
        index++;
        continue;
      }
      let end = index;
      while (end < rows.length && rows[end].kind === "ctx") end++;
      const run = end - index;
      if (!contextExpanded && run > 5) {
        view.push(...rows.slice(index, index + 2), { fold: run - 4 }, ...rows.slice(end - 2, end));
      } else {
        view.push(...rows.slice(index, end));
      }
      index = end;
    }
    return view;
  };

  return (
    <div className="xcode-diff-scroll">
      <div className={`xcode-diff${wide ? " wide" : ""}`} role="table" aria-label="File diff">
        {hunks.map((hunk, hunkIndex) => (
          <section className="xcode-hunk" id={`${idPrefix}-hunk-${hunkIndex}`} key={`${hunk.oldStart}-${hunk.newStart}-${hunkIndex}`}>
            <div className="xcode-hunk-head">
              <span className="xcode-hunk-label">{hunk.label}</span>
              <span className="xcode-hunk-meta">{hunkIndex + 1} of {hunks.length}</span>
            </div>
            {rowsFor(hunk.rows).map((row, rowIndex) =>
              "fold" in row ? (
                <button type="button" className="xcode-row xcode-fold" key={`fold-${rowIndex}`} onClick={() => setContextExpanded(true)}>
                  ⌄ {row.fold} unchanged lines
                </button>
              ) : (
                <div className={`xcode-row ${row.kind}`} role="row" key={rowIndex}>
                  <span className="xcode-num" aria-hidden="true">{row.oldLine ?? ""}</span>
                  <span className="xcode-num" aria-hidden="true">{row.newLine ?? ""}</span>
                  <span className="xcode-sign" aria-hidden="true">{row.kind === "add" ? "+" : row.kind === "del" ? "−" : ""}</span>
                  <span className="xcode-code">{rowText(row)}</span>
                </div>
              ),
            )}
          </section>
        ))}
        {changeTicks.length > 0 && (
          <div className="xcode-change-rail" aria-hidden="true">
            {changeTicks.map((position, index) => <i key={index} style={{ top: `${position * 100}%` }} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function HunkNavigator({ hunks, diffId }: { hunks: XcodeHunk[]; diffId: number }) {
  const [active, setActive] = useState(0);
  const navigate = (direction: 1 | -1) => {
    const next = Math.max(0, Math.min(hunks.length - 1, active + direction));
    setActive(next);
    document.getElementById(`diff-${diffId}-hunk-${next}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  return (
    <div className="xcode-diffnav">
      <span>Hunk {active + 1} of {hunks.length}</span>
      <span className="xcode-navbtns">
        <button type="button" aria-label="Previous hunk" disabled={active === 0} onClick={() => navigate(-1)}><ChevronUp size={12} /></button>
        <button type="button" aria-label="Next hunk" disabled={active >= hunks.length - 1} onClick={() => navigate(1)}><ChevronDown size={12} /></button>
      </span>
    </div>
  );
}

function fileDirectory(path: string) {
  const index = path.lastIndexOf("/");
  return index > 0 ? path.slice(0, index) : path;
}

function DiffFileCard({ diff, onDecideDiff, onFocus }: { diff: DiffReview; onDecideDiff: (id: number, decision: string) => void; onFocus: (id: number) => void }) {
  const [open, setOpen] = useState(true);
  const stats = diffStats(diff.diff);
  const hunks = useMemo(() => parseHunks(diff.diff), [diff.diff]);
  const fileName = diff.path.split("/").pop() ?? diff.path;
  const total = Math.max(1, stats.add + stats.del);
  const addWidth = Math.max(4, Math.round((stats.add / total) * 34));
  return (
    <section className="agent-review xcode-file" data-pending-review="diff" tabIndex={-1} aria-labelledby={`diff-title-${diff.id}`}>
      <div className="xcode-file-head">
        <button
          type="button"
          className="xcode-disclosure"
          aria-expanded={open}
          aria-label={`${open ? "Collapse" : "Expand"} ${fileName}`}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <span className="xcode-file-icon"><FileCode2 size={14} aria-hidden="true" /></span>
        <span className="xcode-file-heading">
          <span className="xcode-file-title" id={`diff-title-${diff.id}`}>{fileName}</span>
          <span className="xcode-file-path" title={diff.path}>{fileDirectory(diff.path)}</span>
        </span>
        <span className="xcode-meter" title={`${stats.add} additions, ${stats.del} deletions`}>
          <span className="xcode-meterbar"><i style={{ width: addWidth }} /></span>
          <span>{stats.add + stats.del}</span>
        </span>
        <span className="xcode-file-actions">
          <button type="button" aria-label={`Open ${fileName} in focused review`} title="Open focused review" onClick={() => onFocus(diff.id)}>
            <Maximize2 size={12} />
          </button>
          <button type="button" aria-label={`Discard ${fileName}`} title={`Discard ${fileName}`} onClick={() => onDecideDiff(diff.id, "discard")}>
            <X size={13} />
          </button>
          <button type="button" className="apply" aria-label={`Approve ${fileName}`} title={`Approve ${fileName}`} onClick={() => onDecideDiff(diff.id, "apply")}>
            <Check size={13} />
          </button>
        </span>
      </div>
      {open && (
        <>
          <HunkNavigator hunks={hunks} diffId={diff.id} />
          <XcodeDiff hunks={hunks} idPrefix={`diff-${diff.id}`} />
        </>
      )}
    </section>
  );
}

function FocusedReview({ diffs, initialId, onClose, onDecideDiff }: { diffs: DiffReview[]; initialId: number; onClose: () => void; onDecideDiff: (id: number, decision: string) => void }) {
  const [selectedId, setSelectedId] = useState(initialId);
  const [view, setView] = useState<"changes" | "summary">("changes");
  const selected = diffs.find((diff) => diff.id === selectedId) ?? diffs[0];
  const hunks = useMemo(() => selected ? parseHunks(selected.diff) : [], [selected]);
  const totals = diffs.reduce((acc, diff) => {
    const stats = diffStats(diff.diff);
    return { add: acc.add + stats.add, del: acc.del + stats.del };
  }, { add: 0, del: 0 });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        diffs.forEach((diff) => onDecideDiff(diff.id, "apply"));
      } else if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "d") {
        event.preventDefault();
        diffs.forEach((diff) => onDecideDiff(diff.id, "discard"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [diffs, onClose, onDecideDiff]);

  if (!selected) return null;
  const selectedIndex = diffs.indexOf(selected);
  const selectOffset = (direction: 1 | -1) => {
    const next = diffs[Math.max(0, Math.min(diffs.length - 1, selectedIndex + direction))];
    if (next) setSelectedId(next.id);
  };
  return (
    <aside className="review-pane review-focused" aria-label="Focused review">
      <header className="review-focused-top">
        <div>
          <strong>Review changes</strong>
          <span>{diffs.length} file{diffs.length === 1 ? "" : "s"}</span>
          <em>Focused review</em>
        </div>
        <button type="button" className="review-focus-close" aria-label="Close focused review" onClick={onClose}><X size={14} /></button>
      </header>
      <div className="review-focus-body">
        <nav className="review-filelist" aria-label="Changed files">
          <h4>Changed files</h4>
          {diffs.map((diff) => {
            const stats = diffStats(diff.diff);
            const fileName = diff.path.split("/").pop() ?? diff.path;
            return (
              <button type="button" key={diff.id} className="review-fileitem" data-active={diff.id === selected.id || undefined} onClick={() => setSelectedId(diff.id)}>
                <span className="xcode-file-icon"><FileCode2 size={13} /></span>
                <span className="review-fileitem-copy">
                  <span className="xcode-file-title">{fileName}</span>
                  <span className="xcode-file-path">{fileDirectory(diff.path)}</span>
                </span>
                <span className="review-filecount">{stats.add + stats.del}</span>
              </button>
            );
          })}
        </nav>
        <section className="review-focus-content">
          <header className="review-focus-filehead">
            <span className="xcode-file-icon"><FileCode2 size={15} /></span>
            <span className="review-focus-filecopy">
              <strong>{selected.path.split("/").pop() ?? selected.path}</strong>
              <span>{selected.path}</span>
            </span>
            <span className="review-focus-controls">
              <span className="review-focus-seg" role="group" aria-label="Review view">
                <button type="button" data-active={view === "changes" || undefined} onClick={() => setView("changes")}>Changes</button>
                <button type="button" data-active={view === "summary" || undefined} onClick={() => setView("summary")}>Summary</button>
              </span>
              <button type="button" aria-label="Previous file" disabled={selectedIndex <= 0} onClick={() => selectOffset(-1)}><ChevronUp size={13} /></button>
              <button type="button" aria-label="Next file" disabled={selectedIndex >= diffs.length - 1} onClick={() => selectOffset(1)}><ChevronDown size={13} /></button>
            </span>
          </header>
          {view === "changes" ? (
            <div className="review-focus-scroll">
              <div className="review-widecard">
                <XcodeDiff hunks={hunks} idPrefix={`focus-${selected.id}`} wide />
              </div>
            </div>
          ) : (
            <div className="review-focus-scroll">
              <div className="review-summarycard">
                <h3>Change summary</h3>
                <p>{totals.add} additions and {totals.del} deletions across {diffs.length} file{diffs.length === 1 ? "" : "s"}.</p>
                {diffs.map((diff) => {
                  const stats = diffStats(diff.diff);
                  return <div className="review-summaryrow" key={diff.id}><span>{diff.path}</span><span>+{stats.add} −{stats.del}</span></div>;
                })}
              </div>
            </div>
          )}
          <div className="review-focus-decisions">
            <span>{diffs.length} file{diffs.length === 1 ? "" : "s"} · {totals.add} additions · {totals.del} deletions</span>
            <button type="button" className="agent-action danger" onClick={() => diffs.forEach((diff) => onDecideDiff(diff.id, "discard"))}>Discard</button>
            <button type="button" className="agent-action primary" onClick={() => diffs.forEach((diff) => onDecideDiff(diff.id, "apply"))}>Approve</button>
          </div>
        </section>
      </div>
    </aside>
  );
}

export function ReviewPane({
  approvals,
  diffs,
  onAnswer,
  onDecideDiff,
}: {
  approvals: Approval[];
  diffs: DiffReview[];
  onAnswer: (id: number, choice: string, steps?: string[]) => void;
  onDecideDiff: (id: number, decision: string) => void;
}) {
  const [focusId, setFocusId] = useState<number | null>(null);
  const pendingApprovals = approvals.filter((approval) => !approval.answered);
  const pendingDiffs = diffs.filter((diff) => !diff.decided);
  if (pendingApprovals.length === 0 && pendingDiffs.length === 0) return null;

  if (focusId !== null && pendingDiffs.length > 0) {
    return <FocusedReview diffs={pendingDiffs} initialId={focusId} onClose={() => setFocusId(null)} onDecideDiff={onDecideDiff} />;
  }

  return (
    <aside
      className="review-pane"
      aria-label="Review changes"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) return;
        if (event.key.toLowerCase() === "a") {
          event.preventDefault();
          pendingDiffs.forEach((diff) => onDecideDiff(diff.id, "apply"));
        } else if (event.key.toLowerCase() === "d") {
          event.preventDefault();
          pendingDiffs.forEach((diff) => onDecideDiff(diff.id, "discard"));
        }
      }}
    >
      <header className="review-pane-head">
        <strong>Review changes</strong>
        <span>{pendingApprovals.length + pendingDiffs.length} pending</span>
      </header>
      <div className="review-pane-list">
        {pendingApprovals.map((approval) => (
          <section className="agent-review" key={`ap${approval.id}`} data-pending-review="approval" tabIndex={-1} aria-labelledby={`approval-title-${approval.id}`}>
            <header className="agent-review-head">
              <span className="agent-review-icon"><ListChecks size={14} aria-hidden="true" /></span>
              <span className="agent-review-heading">
                <span className="agent-review-title" id={`approval-title-${approval.id}`}>{approval.kind === "plan" ? "Review plan" : "Approval required"}</span>
                {approval.task && <span className="agent-review-meta" title={approval.task.text}>{approval.task.text}</span>}
                {approval.tool && <span className="agent-review-meta">{TOOL_DISPLAY[approval.tool] ?? approval.tool}</span>}
              </span>
            </header>
            {approval.kind === "plan" && approval.steps ? (
              <PlanApproval
                summary={approval.summary}
                steps={approval.steps}
                extraChoice={approval.extraChoice}
                onAnswer={(choice, steps) => onAnswer(approval.id, choice, steps)}
              />
            ) : (
              <>
                <div className="agent-review-body">
                  <ApprovalSummary text={approval.summary} kind={approval.kind} />
                  {approval.reason && <div className="agent-review-reason">Reason: {approval.reason}</div>}
                </div>
                <div className="agent-review-actions">
                  <button type="button" className="agent-action primary" onClick={() => onAnswer(approval.id, "y")}>Allow once</button>
                  <button type="button" className="agent-action danger" onClick={() => onAnswer(approval.id, "n")}>Deny</button>
                  {approval.allowAlways && <button type="button" className="agent-action quiet" onClick={() => onAnswer(approval.id, "a")}>Always allow</button>}
                  {approval.extraChoice && <button type="button" className="agent-action quiet" onClick={() => onAnswer(approval.id, approval.extraChoice!.choice)}>{approval.extraChoice.label}</button>}
                </div>
              </>
            )}
          </section>
        ))}

        {pendingDiffs.map((diff) => (
          <DiffFileCard key={`df${diff.id}`} diff={diff} onDecideDiff={onDecideDiff} onFocus={setFocusId} />
        ))}
      </div>
      {pendingDiffs.length > 0 && (
        <div className="review-pane-footer">
          <span className="review-keyhint">⇧⌘A approve · ⇧⌘D discard</span>
          <button
            type="button"
            className="agent-action danger"
            onClick={() => pendingDiffs.forEach((diff) => onDecideDiff(diff.id, "discard"))}
          >
            Discard
          </button>
          <button
            type="button"
            className="agent-action primary"
            onClick={() => pendingDiffs.forEach((diff) => onDecideDiff(diff.id, "apply"))}
          >
            Approve
          </button>
        </div>
      )}
    </aside>
  );
}
