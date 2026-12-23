import { useMemo, type RefObject } from "react";
import { Files, ListChecks } from "lucide-react";
import type { Approval, Item, ReadyInfo } from "../types";
import { TOOL_DISPLAY } from "../types";
import {
  ApprovalSummary,
  Diff,
  diffStats,
  groupItems,
  groupTurns,
  ItemView,
  Logo,
  PlanApproval,
  TGroup,
} from "../transcript";

interface DiffReview {
  id: number;
  path: string;
  diff: string;
  decided?: string;
}

export function AgentConversation({
  ready,
  bootGone,
  idle,
  items,
  approvals,
  diffs,
  running,
  scrollRef,
  onScroll,
  onCmd,
  onAnswer,
  onDecideDiff,
}: {
  ready: ReadyInfo | null;
  bootGone: boolean;
  idle: boolean;
  items: Item[];
  approvals: Approval[];
  diffs: DiffReview[];
  running: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onCmd: (name: string) => void;
  onAnswer: (id: number, choice: string, steps?: string[]) => void;
  onDecideDiff: (id: number, decision: string) => void;
}) {
  const turnTools = useMemo(() => {
    const counts = new Map<number, number>();
    let count = 0;
    items.forEach((item, index) => {
      if (item.k === "user") count = 0;
      else if (item.k === "tool") count++;
      else if (item.k === "done") counts.set(index, count);
    });
    return counts;
  }, [items]);

  const lastTool = useMemo(() => {
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (item.k === "user") break;
      if (item.k === "tool") return `${TOOL_DISPLAY[item.tool] ?? item.tool}${item.arg ? ` ${item.arg}` : ""}`;
    }
    return null;
  }, [items]);

  const thinking = useMemo(() => {
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (item.k === "user") break;
      if (item.k === "think" && item.live) return true;
      if (item.k === "tool") return false;
    }
    return false;
  }, [items]);

  const turns = useMemo(() => groupTurns(groupItems(items)).filter((turn) => turn.length > 0), [items]);
  const waiting = approvals.some((a) => !a.answered) || diffs.some((d) => !d.decided);

  return (
    <div className="agent-conversation" ref={scrollRef} onScroll={onScroll} role="log" aria-live="polite" aria-relevant="additions" aria-label="Agent conversation">
      {(!ready || !bootGone) && (
        <div className={`agent-boot${ready ? " out" : ""}`} role="status">
          <Logo className="agent-boot-mark" />
          <span>Starting DxxpCode</span>
        </div>
      )}

      {idle && ready && bootGone && (
        <div className="agent-empty">
          <Logo className="agent-empty-mark" />
          <h1>What should we build?</h1>
          <p>{ready.project.name} is ready.</p>
        </div>
      )}

      <div className="agent-timeline">
        {turns.map((turn, turnIndex) => (
          <section className="agent-turn" key={turnIndex}>
            {turn.map((segment, segmentIndex) =>
              Array.isArray(segment) ? (
                <TGroup key={`g${segmentIndex}`} seg={segment} running={running} lastIdx={items.length - 1} onCmd={onCmd} />
              ) : (
                <ItemView key={segment.idx} item={segment.item} toolCount={turnTools.get(segment.idx)} onCmd={onCmd} />
              ),
            )}
          </section>
        ))}

        {running && !thinking && !waiting && (
          <div className="agent-activity" role="status">
            <span className="agent-activity-spinner" aria-hidden="true" />
            <span>Working</span>
            {lastTool && <span className="agent-activity-tool">{lastTool}</span>}
          </div>
        )}

        {approvals.map((approval) =>
          approval.answered ? (
            <div className={`agent-resolution${approval.answered === "n" ? " denied" : ""}`} key={`ap${approval.id}`}>
              <span aria-hidden="true">{approval.answered === "n" ? "×" : "✓"}</span>
              {approval.answered === "n" ? "Denied" : approval.answered === "a" ? "Always allow" : approval.answered === "s" ? "Approved and saved" : "Allowed"}
              {approval.tool && <span className="agent-resolution-tool">{TOOL_DISPLAY[approval.tool] ?? approval.tool}</span>}
            </div>
          ) : (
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
          ),
        )}

        {diffs.map((diff) => {
          const stats = diffStats(diff.diff);
          if (diff.decided) {
            return (
              <div className={`agent-resolution${diff.decided === "discard" ? " denied" : ""}`} key={`df${diff.id}`}>
                <span aria-hidden="true">{diff.decided === "discard" ? "×" : "✓"}</span>
                {diff.path.split("/").pop()} {diff.decided === "discard" ? "discarded" : "applied"}
                <span className="agent-resolution-tool">+{stats.add} −{stats.del}</span>
              </div>
            );
          }
          return (
            <section className="agent-review" key={`df${diff.id}`} data-pending-review="diff" tabIndex={-1} aria-labelledby={`diff-title-${diff.id}`}>
              <header className="agent-review-head">
                <span className="agent-review-icon"><Files size={14} aria-hidden="true" /></span>
                <span className="agent-review-heading">
                  <span className="agent-review-title" id={`diff-title-${diff.id}`}>Review change</span>
                  <span className="agent-review-meta" title={diff.path}>{diff.path}</span>
                </span>
                <span className="agent-review-diffstat"><span>+{stats.add}</span><span>−{stats.del}</span></span>
              </header>
              <div className="agent-review-body agent-review-diff"><Diff diff={diff.diff} /></div>
              <div className="agent-review-actions">
                <button type="button" className="agent-action primary" onClick={() => onDecideDiff(diff.id, "apply")}>Apply</button>
                <button type="button" className="agent-action danger" onClick={() => onDecideDiff(diff.id, "discard")}>Discard</button>
                <button type="button" className="agent-action quiet" onClick={() => onDecideDiff(diff.id, "apply_all")}>Apply all</button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
