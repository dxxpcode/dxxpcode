import { Files, ListChecks } from "lucide-react";
import type { Approval } from "../types";
import { TOOL_DISPLAY } from "../types";
import { ApprovalSummary, Diff, diffStats, PlanApproval } from "../transcript";

interface DiffReview {
  id: number;
  path: string;
  diff: string;
  decided?: string;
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

        {pendingDiffs.map((diff) => {
          const stats = diffStats(diff.diff);
          return (
            <section className="agent-review" key={`df${diff.id}`} data-pending-review="diff" tabIndex={-1} aria-labelledby={`diff-title-${diff.id}`}>
              <header className="agent-review-head">
                <span className="agent-review-icon"><Files size={14} aria-hidden="true" /></span>
                <span className="agent-review-heading">
                  <span className="agent-review-title" id={`diff-title-${diff.id}`}>{diff.path.split("/").pop() ?? diff.path}</span>
                  <span className="agent-review-meta" title={diff.path}>{diff.path}</span>
                </span>
                <span className="agent-review-diffstat"><span>+{stats.add}</span><span>−{stats.del}</span></span>
              </header>
              <div className="agent-review-body agent-review-diff"><Diff diff={diff.diff} /></div>

            </section>
          );
        })}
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
