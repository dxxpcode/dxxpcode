import { useMemo, type RefObject } from "react";
import type { Approval, Item, ReadyInfo } from "../types";
import { TOOL_DISPLAY } from "../types";
import {
  diffStats,
  groupItems,
  groupTurns,
  ItemView,
  Logo,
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
  items,
  approvals,
  diffs,
  running,
  status,
  scrollRef,
  onScroll,
  onCmd,
}: {
  ready: ReadyInfo | null;
  bootGone: boolean;
  items: Item[];
  approvals: Approval[];
  diffs: DiffReview[];
  running: boolean;
  status: string | null;
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onCmd: (name: string) => void;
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

  const activeTool = useMemo(() => {
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (item.k === "user") break;
      if (item.k === "tool") return Boolean(item.pending);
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

      {ready && bootGone && !running && turns.length === 0 && approvals.length === 0 && diffs.length === 0 && (
        <div className="agent-empty-hero" aria-hidden="true">
          <Logo className="agent-empty-mark" />
          <span className="agent-empty-title">What would you like to work on?</span>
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

        {running && !thinking && !waiting && !activeTool && (
          <div className="agent-activity" role="status">
            <span className="agent-activity-spinner" aria-hidden="true" />
            <span>{status || "Working"}</span>
            {!status && lastTool && <span className="agent-activity-tool">{lastTool}</span>}
          </div>
        )}

        {approvals.map((approval) =>
          approval.answered ? (
            <div className={`agent-resolution${approval.answered === "n" ? " denied" : ""}`} key={`ap${approval.id}`}>
              <span aria-hidden="true">{approval.answered === "n" ? "×" : "✓"}</span>
              {approval.answered === "n" ? "Denied" : approval.answered === "a" ? "Always allow" : approval.answered === "s" ? "Approved and saved" : "Allowed"}
              {approval.tool && <span className="agent-resolution-tool">{TOOL_DISPLAY[approval.tool] ?? approval.tool}</span>}
            </div>
          ) : null,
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
          return null;
        })}
      </div>
    </div>
  );
}
