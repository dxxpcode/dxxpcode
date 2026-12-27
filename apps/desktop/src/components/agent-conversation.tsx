import { useMemo, type ReactNode, type RefObject } from "react";
import type { Approval, Item, Plan, ReadyInfo, Todo } from "../types";
import { TOOL_DISPLAY } from "../types";
import {
  diffStats,
  groupItems,
  groupTurns,
  ItemView,
  Logo,
  RunProgress,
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
  tokRate,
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
  tokRate: number;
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

  const activeGate = useMemo(() => {
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (item.k === "user" || item.k === "done") break;
      if (item.k === "verify" || item.k === "review") return Boolean(item.pending);
      if (item.k === "tool" || item.k === "text" || item.k === "think") return false;
    }
    return false;
  }, [items]);

  const streamingText = running && items[items.length - 1]?.k === "text";

  const turns = useMemo(() => groupTurns(groupItems(items)).filter((turn) => turn.length > 0).map((turn) => {
    let plan: Plan | undefined;
    let todos: Todo[] | undefined;
    const body = turn.filter((segment) => {
      if (Array.isArray(segment)) return true;
      if (segment.item.k === "plan") {
        plan = segment.item.plan;
        return false;
      }
      if (segment.item.k === "todos") {
        todos = segment.item.items;
        return false;
      }
      return true;
    });
    return { body, plan, todos };
  }), [items]);
  const waiting = approvals.some((a) => !a.answered) || diffs.some((d) => !d.decided);

  const renderSegment = (segment: (typeof turns)[number]["body"][number], segmentIndex: number) =>
    Array.isArray(segment) ? (
      <TGroup key={`g${segmentIndex}`} seg={segment} onCmd={onCmd} />
    ) : (
      <ItemView key={segment.idx} item={segment.item} toolCount={turnTools.get(segment.idx)} tokRate={tokRate} onCmd={onCmd} />
    );

  const isLedgerSegment = (segment: (typeof turns)[number]["body"][number]) =>
    Array.isArray(segment) || segment.item.k === "verify" || segment.item.k === "review";

  const renderExecutionLedger = (
    segments: (typeof turns)[number]["body"],
    progress: ReactNode,
  ) => {
    const nodes: ReactNode[] = [];
    let ledger: typeof segments = [];
    let ledgerIndex = 0;
    let progressIncluded = false;
    const flush = () => {
      if (ledger.length === 0 && (progressIncluded || !progress)) return;
      nodes.push(
        <div className="turn-ledger" key={`ledger-${ledgerIndex++}`}>
          {!progressIncluded && progress}
          {ledger.map((segment, segmentIndex) => renderSegment(segment, segmentIndex + 1))}
        </div>,
      );
      progressIncluded = true;
      ledger = [];
    };
    segments.forEach((segment, segmentIndex) => {
      if (isLedgerSegment(segment)) {
        ledger.push(segment);
      } else {
        flush();
        nodes.push(renderSegment(segment, segmentIndex + 1));
      }
    });
    flush();
    return nodes;
  };

  return (
    <div className="agent-conversation" ref={scrollRef} onScroll={onScroll} role="log" aria-label="Agent conversation">
      <span className="sr-only" aria-live="polite">{status}</span>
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
        {turns.map((turn, turnIndex) => {
          const [head, ...rest] = turn.body;
          const currentTurn = turnIndex === turns.length - 1;
          const completed = turn.body.some((segment) => !Array.isArray(segment) && segment.item.k === "done" && segment.item.status === "completed");
          return (
            <section className="agent-turn" key={turnIndex}>
              {head && renderSegment(head, 0)}
              {renderExecutionLedger(
                rest,
                (turn.plan || turn.todos) ? <RunProgress plan={turn.plan} todos={turn.todos} running={running && currentTurn} completed={completed} /> : null,
              )}
            </section>
          );
        })}

        {running && !thinking && !streamingText && !waiting && !activeTool && !activeGate && (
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
