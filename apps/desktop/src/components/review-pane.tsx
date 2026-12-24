import { useState } from "react";
import { Check, ChevronDown, ChevronRight, FileCode2, Files, ListChecks, X } from "lucide-react";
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
};

type XcodeHunk = {
  oldStart: number;
  newStart: number;
  label: string;
  rows: XcodeDiffRow[];
};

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
  return hunks.filter((h) => h.rows.length > 0);
}

function XcodeDiff({ diff }: { diff: string }) {
  const hunks = parseHunks(diff);
  return (
    <div className="xcode-diff-scroll">
      <div className="xcode-diff" role="table" aria-label="File diff">
        {hunks.map((hunk, hunkIndex) => (
          <section className="xcode-hunk" key={`${hunk.oldStart}-${hunk.newStart}-${hunkIndex}`}>
            <div className="xcode-hunk-head">
              <span className="xcode-hunk-label">{hunk.label}</span>
            </div>
            {hunk.rows.map((row, rowIndex) => (
              <div className={`xcode-row ${row.kind}`} role="row" key={rowIndex}>
                <span className="xcode-num" aria-hidden="true">{row.oldLine ?? ""}</span>
                <span className="xcode-num" aria-hidden="true">{row.newLine ?? ""}</span>
                <span className="xcode-sign" aria-hidden="true">{row.kind === "add" ? "+" : row.kind === "del" ? "−" : ""}</span>
                <span className="xcode-code">{row.text || " "}</span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

function DiffFileCard({ diff, onDecideDiff }: { diff: DiffReview; onDecideDiff: (id: number, decision: string) => void }) {
  const [open, setOpen] = useState(true);
  const stats = diffStats(diff.diff);
  const fileName = diff.path.split("/").pop() ?? diff.path;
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
          <span className="xcode-file-path" title={diff.path}>{diff.path}</span>
        </span>
        <span className="xcode-file-stats"><span>+{stats.add}</span><span>−{stats.del}</span></span>
        <span className="xcode-file-actions">
          <button
            type="button"
            aria-label={`Discard ${fileName}`}
            title={`Discard ${fileName}`}
            onClick={() => onDecideDiff(diff.id, "discard")}
          >
            <X size={13} />
          </button>
          <button
            type="button"
            className="apply"
            aria-label={`Approve ${fileName}`}
            title={`Approve ${fileName}`}
            onClick={() => onDecideDiff(diff.id, "apply")}
          >
            <Check size={13} />
          </button>
        </span>
      </div>
      {open && <XcodeDiff diff={diff.diff} />}
    </section>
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
  const pendingApprovals = approvals.filter((approval) => !approval.answered);
  const pendingDiffs = diffs.filter((diff) => !diff.decided);
  if (pendingApprovals.length === 0 && pendingDiffs.length === 0) return null;

  return (
    <aside className="review-pane" aria-label="Review changes">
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
          <DiffFileCard key={`df${diff.id}`} diff={diff} onDecideDiff={onDecideDiff} />
        ))}
      </div>
      {pendingDiffs.length > 0 && (
        <div className="review-pane-footer">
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
