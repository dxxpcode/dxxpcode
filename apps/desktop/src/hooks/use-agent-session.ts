import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Approval, Item, Plan, PreviewInfo, Todo, VisualAnnotationSummary } from "../types";
import { TOOL_DISPLAY, toolArg } from "../types";

export interface AgentEvent { type: string; [k: string]: unknown }

const send = (cmd: object) => invoke("pty_write", { data: JSON.stringify(cmd) + "\n" });

const SYSTEM_USER_TEXT_RE = /^(The user edited the plan before approving|Execute this approved plan exactly|Plan approved\. Execute it now|Verification failed \(`|A blind review of your changes found|The task is not done —|You changed files but ran no checks|You've made \d+ tool calls this run|You've repeated the same tool call|The user sent this while you were working:)/s;

function isSystemUserText(text: string): boolean {
  return SYSTEM_USER_TEXT_RE.test(text.trim());
}

type LedgerEntry = Record<string, unknown>;

function ledgerItems(entries: LedgerEntry[]): Item[] {
  const out: Item[] = [];
  const markVerifyStale = () => {
    for (let i = out.length - 1; i >= 0; i--) {
      const item = out[i];
      if (item.k === "verify" && !item.pending && item.ok === true && !item.stale) {
        out[i] = { ...item, stale: true };
        return;
      }
    }
  };
  const markReviewStale = () => {
    for (let i = out.length - 1; i >= 0; i--) {
      const item = out[i];
      if (item.k === "review" && !item.pending && item.state === "clean" && !item.stale) {
        out[i] = { ...item, stale: true };
        return;
      }
    }
  };
  for (const entry of entries) {
    switch (entry.type) {
      case "plan":
        if (entry.plan && typeof entry.plan === "object") {
          out.push({ k: "plan", plan: { ...(entry.plan as Plan), amended: entry.amended === true } });
        }
        break;
      case "todo":
        if (Array.isArray(entry.items)) out.push({ k: "todos", items: entry.items as Todo[] });
        break;
      case "checkpoint":
        out.push({
          k: "checkpoint",
          seq: Number(entry.seq ?? 0),
          paths: Array.isArray(entry.paths) ? (entry.paths as string[]) : [],
        });
        break;
      case "verify":
        out.push({
          k: "verify",
          command: String(entry.command ?? ""),
          pending: false,
          ok: entry.ok === true,
          output: typeof entry.output === "string" ? entry.output : undefined,
          ms: typeof entry.ms === "number" ? entry.ms : undefined,
        });
        break;
      case "verify_invalidated":
        markVerifyStale();
        break;
      case "review": {
        const state = entry.state === "clean" || entry.state === "issues" || entry.state === "skipped" ? entry.state : "skipped";
        out.push({
          k: "review",
          pending: false,
          state,
          findings: typeof entry.findings === "string" ? entry.findings : undefined,
          error: typeof entry.error === "string" ? entry.error : undefined,
          ms: typeof entry.ms === "number" ? entry.ms : undefined,
        });
        break;
      }
      case "review_invalidated":
        markReviewStale();
        break;
      case "done":
        out.push({
          k: "done",
          status: String(entry.status ?? "unknown"),
          summary: String(entry.summary ?? ""),
          filesChanged: Array.isArray(entry.filesChanged) ? (entry.filesChanged as string[]) : [],
          secs: typeof entry.durationSecs === "number" ? entry.durationSecs : undefined,
          tokens: typeof entry.tokens === "number" ? entry.tokens : undefined,
          toolCalls: typeof entry.toolCalls === "number" ? entry.toolCalls : undefined,
          verificationState: typeof entry.verificationState === "string" ? entry.verificationState : undefined,
          reviewState: typeof entry.reviewState === "string" ? entry.reviewState : undefined,
        });
        break;
    }
  }
  return out;
}

export function useAgentSession(queueKey: string | null) {
  const [items, setItems] = useState<Item[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [diffs, setDiffs] = useState<{ id: number; path: string; diff: string; decided?: string }[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [chatMode, setChatMode] = useState(false);
  const [queue, setQueue] = useState<string[]>([]);
  const [tokRate, setTokRate] = useState(0);
  const [previews, setPreviews] = useState<Record<string, PreviewInfo>>({});

  const activeTask = useRef<Approval["task"]>(undefined);
  const queueRef = useRef<string[]>([]);
  const lastDone = useRef<string | null>(null);
  const lastSubmit = useRef<{ text: string; planOnly: boolean } | null>(null);
  const textBuf = useRef("");
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thinkBuf = useRef("");
  const thinkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rateChars = useRef(0);
  const rateStart = useRef(0);
  const rateTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const runStart = useRef(0);

  const countStream = useCallback((n: number) => {
    if (!rateStart.current) {
      rateStart.current = Date.now();
      rateTimer.current = setInterval(() => {
        const el = (Date.now() - rateStart.current) / 1000;
        setTokRate(el > 0 ? Math.round(rateChars.current / 4 / el) : 0);
      }, 400);
    }
    rateChars.current += n;
  }, []);

  const stopRate = useCallback(() => {
    if (rateTimer.current) clearInterval(rateTimer.current);
    rateTimer.current = null;
    rateStart.current = 0;
    rateChars.current = 0;
    setTokRate(0);
  }, []);

  const flushThink = useCallback(() => {
    thinkTimer.current = null;
    const t = thinkBuf.current;
    thinkBuf.current = "";
    if (!t) return;
    setItems((prev) => {
      const last = prev[prev.length - 1];
      if (last?.k === "think" && last.live) return [...prev.slice(0, -1), { ...last, text: last.text + t }];
      return [...prev, { k: "think", text: t, live: true, startedAt: Date.now() }];
    });
  }, []);

  const appendThink = useCallback((t: string) => {
    thinkBuf.current += t;
    countStream(t.length);
    if (!thinkTimer.current) thinkTimer.current = setTimeout(flushThink, 32);
  }, [countStream, flushThink]);

  const closeThink = useCallback(() => {
    if (thinkTimer.current) { clearTimeout(thinkTimer.current); flushThink(); }
    setItems((prev) => {
      const last = prev[prev.length - 1];
      if (last?.k === "think" && last.live)
        return [...prev.slice(0, -1), { ...last, live: false, ms: last.startedAt ? Date.now() - last.startedAt : undefined }];
      return prev;
    });
  }, [flushThink]);

  const flushText = useCallback(() => {
    if (textTimer.current) clearTimeout(textTimer.current);
    textTimer.current = null;
    const t = textBuf.current;
    textBuf.current = "";
    if (!t) return;
    setItems((prev) => {
      const last = prev[prev.length - 1];
      if (last?.k === "text") return [...prev.slice(0, -1), { k: "text", text: last.text + t }];
      return [...prev, { k: "text", text: t }];
    });
  }, []);

  const appendText = useCallback((t: string) => {
    textBuf.current += t;
    countStream(t.length);
    if (!textTimer.current) textTimer.current = setTimeout(flushText, 32);
  }, [countStream, flushText]);

  const push = useCallback((item: Item) => {
    flushText();
    closeThink();
    if (item.k === "tool") {
      setItems((prev) => {
        const last = prev[prev.length - 1];
        if (last?.k === "think" && !last.live)
          return [...prev.slice(0, -1), { ...item, think: { text: last.text, ms: last.ms } }];
        return [...prev, item];
      });
      return;
    }
    setItems((prev) => [...prev, item]);
  }, [closeThink, flushText]);

  const resetSession = useCallback(() => {
    textBuf.current = "";
    thinkBuf.current = "";
    if (textTimer.current) clearTimeout(textTimer.current);
    textTimer.current = null;
    if (thinkTimer.current) clearTimeout(thinkTimer.current);
    thinkTimer.current = null;
    stopRate();
    activeTask.current = undefined;
    setItems([]);
    setApprovals([]);
    setDiffs([]);
    setStatus(null);
    setRunning(false);
    setChatMode(false);
    setPreviews({});
  }, [stopRate]);

  const clearSession = useCallback(() => {
    textBuf.current = "";
    thinkBuf.current = "";
    if (textTimer.current) clearTimeout(textTimer.current);
    textTimer.current = null;
    setItems([]);
  }, []);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    if (!queueKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(queueKey) ?? "[]") as string[];
      setQueue(Array.isArray(saved) ? saved : []);
      queueRef.current = Array.isArray(saved) ? saved : [];
    } catch {
      setQueue([]);
      queueRef.current = [];
    }
  }, [queueKey]);

  useEffect(() => {
    if (queueKey) localStorage.setItem(queueKey, JSON.stringify(queue));
  }, [queueKey, queue]);

  const handleEvent = useCallback((ev: AgentEvent) => {
    switch (ev.type) {
      case "user": {
        setItems((prev) => prev.filter((it) => it.k !== "build" && it.k !== "replan"));
        const annotation = ev.annotation && typeof ev.annotation === "object" ? ev.annotation as VisualAnnotationSummary : undefined;
        const task = { k: "user" as const, text: String(ev.text), annotation };
        activeTask.current = task;
        push(task);
        setRunning(true);
        runStart.current = Date.now();
        break;
      }
      case "table":
        push({ k: "table", title: String(ev.title), rows: ev.rows as [string, string][] });
        break;
      case "diff_card":
        push({ k: "diffcard", title: String(ev.title), diff: String(ev.diff) });
        break;
      case "error":
        push({
          k: "error",
          text: String(ev.message ?? ev.text),
          hint: ev.hint != null ? String(ev.hint) : undefined,
          detail: ev.detail != null ? String(ev.detail) : undefined,
          code: ev.code != null ? String(ev.code) : undefined,
        });
        break;
      case "preview_update": {
        const name = String(ev.name ?? "");
        if (!name) break;
        const state = ev.state === "starting" || ev.state === "ready" || ev.state === "offline" || ev.state === "unavailable" ? ev.state : "unavailable";
        const root = typeof ev.root === "string" ? ev.root : undefined;
        const key = `${root ?? ""}:${name}`;
        setPreviews((prev) => ({
          ...prev,
          [key]: {
            ...prev[key],
            name,
            command: typeof ev.command === "string" ? ev.command : prev[key]?.command ?? "",
            state,
            url: typeof ev.url === "string" ? ev.url : prev[key]?.url,
            pid: typeof ev.pid === "number" ? ev.pid : prev[key]?.pid,
            owned: typeof ev.owned === "boolean" ? ev.owned : prev[key]?.owned,
            root: root ?? prev[key]?.root,
            embeddable: typeof ev.embeddable === "boolean" ? ev.embeddable : prev[key]?.embeddable,
            embedError: typeof ev.embedError === "string" ? ev.embedError : undefined,
            updatedAt: Date.now(),
          },
        }));
        break;
      }
      case "status":
        setStatus(String(ev.message));
        break;
      case "think":
        setStatus("Thinking…");
        appendThink(String(ev.text));
        break;
      case "text":
        closeThink();
        appendText(String(ev.text));
        setStatus(null);
        break;
      case "history": {
        const msgs =
          (ev.messages as {
            role: string;
            content?: {
              type?: string;
              text?: string;
              name?: string;
              input?: Record<string, unknown>;
              id?: string;
              toolUseId?: string;
              content?: unknown;
              isError?: boolean;
            }[];
          }[]) ?? [];
        const raw: Item[] = [];
        const toolIdx = new Map<string, number>();
        for (const m of msgs) {
          for (const b of m.content ?? []) {
            if (b.type === "text" && b.text) {
              if (m.role === "user" && isSystemUserText(b.text)) continue;
              raw.push(m.role === "user" ? { k: "user", text: b.text } : { k: "text", text: b.text });
            } else if (b.type === "tool_use" && b.name) {
              toolIdx.set(String(b.id), raw.length);
              raw.push({ k: "tool", tool: b.name, arg: toolArg(b.input ?? {}), pending: false });
            } else if (b.type === "tool_result") {
              const i = toolIdx.get(String(b.toolUseId));
              if (i !== undefined) {
                const it = raw[i];
                if (it.k === "tool") {
                  raw[i] = {
                    ...it,
                    out: typeof b.content === "string" ? b.content : JSON.stringify(b.content ?? ""),
                    isError: b.isError === true,
                  };
                }
              }
            }
          }
        }

        const entries = (Array.isArray(ev.runLedger) ? ev.runLedger : []) as LedgerEntry[];
        if (!entries.some((entry) => entry.type === "todo") && Array.isArray(ev.todos)) {
          entries.push({ type: "todo", turn: Number.MAX_SAFE_INTEGER, items: ev.todos });
        }
        const byTurn = new Map<number, LedgerEntry[]>();
        entries.forEach((entry, index) => {
          const turn = typeof entry.turn === "number" && entry.turn > 0 ? entry.turn : 1;
          if (!byTurn.has(turn)) byTurn.set(turn, []);
          byTurn.get(turn)?.push({ ...entry, __order: index });
        });
        for (const list of byTurn.values()) {
          list.sort((a, b) => Number(a.__order ?? 0) - Number(b.__order ?? 0));
        }
        const restored: Item[] = [];
        const flushed = new Set<number>();
        const flushTurn = (turn: number) => {
          if (flushed.has(turn)) return;
          flushed.add(turn);
          restored.push(...ledgerItems(byTurn.get(turn) ?? []));
        };
        let turnNo = 0;
        for (const item of raw) {
          if (item.k === "user") {
            if (turnNo > 0) flushTurn(turnNo);
            turnNo += 1;
          }
          restored.push(item);
        }
        if (turnNo > 0) flushTurn(turnNo);
        Array.from(byTurn.keys())
          .sort((a, b) => a - b)
          .forEach((turn) => {
            if (!flushed.has(turn)) flushTurn(turn);
          });
        setItems(restored);
        break;
      }
      case "plan": {
        const plan = { ...(ev.plan as Plan), amended: ev.amended === true };
        setItems((prev) => {
          const next = [...prev];
          let idx = -1;
          for (let i = next.length - 1; i >= 0; i--) {
            if (next[i].k === "plan") { idx = i; break; }
            if (next[i].k === "user" || next[i].k === "done") break;
          }
          if (idx >= 0) next[idx] = { k: "plan", plan };
          else next.push({ k: "plan", plan });
          return next;
        });
        break;
      }
      case "tool_start": {
        const tool = String(ev.tool);
        setStatus(`${TOOL_DISPLAY[tool] ?? tool}…`);
        push({
          k: "tool", tool,
          arg: toolArg((ev.input as Record<string, unknown>) ?? {}),
          phase: typeof ev.phase === "string" ? ev.phase : undefined,
          pending: true, startedAt: Date.now(),
        });
        break;
      }
      case "tool_delta": {
        const delta = String(ev.text);
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "tool" && it.pending && it.tool === ev.tool) {
              next[i] = { ...it, out: (it.out ?? "") + delta };
              return next;
            }
          }
          return next;
        });
        break;
      }
      case "tool_end": {
        const res = ev.result as { content?: string; isError?: boolean; diff?: string };
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "tool" && it.pending && it.tool === ev.tool) {
              next[i] = { ...it, pending: false, out: res.content, isError: res.isError, diff: res.diff };
              return next;
            }
          }
          return next;
        });
        setStatus("Thinking…");
        break;
      }
      case "verify_start":
        push({ k: "verify", command: String(ev.command), pending: true, startedAt: Date.now() });
        break;
      case "verify_end": {
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "verify" && it.pending) {
              next[i] = {
                ...it,
                pending: false,
                ok: ev.ok === true,
                output: typeof ev.output === "string" ? ev.output : undefined,
                ms: typeof ev.ms === "number" ? ev.ms : it.startedAt ? Date.now() - it.startedAt : undefined,
              };
              return next;
            }
            if (it.k === "user" || it.k === "done") break;
          }
          return next;
        });
        break;
      }
      case "verify_invalidated": {
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "verify" && !it.pending && it.ok === true && !it.stale) {
              next[i] = { ...it, stale: true };
              return next;
            }
            if (it.k === "user" || it.k === "done") break;
          }
          return next;
        });
        break;
      }
      case "review_start":
        push({ k: "review", pending: true, startedAt: Date.now() });
        break;
      case "review_end": {
        const state = ev.state === "clean" || ev.state === "issues" || ev.state === "skipped" ? ev.state : "skipped";
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "review" && it.pending) {
              next[i] = {
                ...it,
                pending: false,
                state,
                findings: typeof ev.findings === "string" ? ev.findings : undefined,
                error: typeof ev.error === "string" ? ev.error : undefined,
                ms: typeof ev.ms === "number" ? ev.ms : it.startedAt ? Date.now() - it.startedAt : undefined,
              };
              return next;
            }
            if (it.k === "user" || it.k === "done") break;
          }
          return next;
        });
        break;
      }
      case "review_invalidated": {
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "review" && !it.pending && it.state === "clean" && !it.stale) {
              next[i] = { ...it, stale: true };
              return next;
            }
            if (it.k === "user" || it.k === "done") break;
          }
          return next;
        });
        break;
      }
      case "todo": {
        flushText();
        closeThink();
        const todoItems = ev.items as Todo[];
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "todos") {
              next[i] = { ...it, items: todoItems };
              break;
            }
            if (it.k === "user" || it.k === "done") break;
          }
          if (!next.some((it) => it.k === "todos" && it.items === todoItems)) next.push({ k: "todos", items: todoItems });
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "plan") {
              const stepStatus = it.plan.steps.map((s, si) => {
                const t = todoItems.find((todo) => todo.id === `step-${si + 1}` || todo.content.trim() === s.trim());
                return t ? t.status : "pending";
              });
              if (stepStatus.some((s) => s !== "pending")) {
                next[i] = { k: "plan", plan: { ...it.plan, stepStatus } };
              }
              break;
            }
            if (it.k === "user" || it.k === "done") break;
          }
          return next;
        });
        break;
      }
      case "checkpoint": {
        flushText();
        closeThink();
        const seq = Number(ev.seq);
        const paths = (ev.paths as string[]) ?? [];
        setItems((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const it = next[i];
            if (it.k === "checkpoint") {
              next[i] = { ...it, seq, paths: Array.from(new Set([...it.paths, ...paths])) };
              return next;
            }
            if (it.k === "user" || it.k === "done") break;
          }
          return [...next, { k: "checkpoint", seq, paths }];
        });
        break;
      }
      case "denied":
        push({ k: "denied", tool: String(ev.tool), reason: String(ev.reason) });
        break;
      case "compacted":
        push({ k: "note", text: `compacted context — ${ev.blocks} old result(s) summarized` });
        break;
      case "approval": {
        flushText();
        closeThink();
        const task = ev.kind === "plan" ? activeTask.current : undefined;
        setApprovals((prev) => [
          ...prev,
          {
            id: Number(ev.id), kind: ev.kind as "plan" | "tool",
            tool: typeof ev.tool === "string" ? ev.tool : undefined,
            summary: String(ev.summary), reason: ev.reason as string | undefined,
            allowAlways: ev.allowAlways === true,
            extraChoice: ev.extraChoice as { choice: string; label: string } | undefined,
            steps: Array.isArray(ev.steps) ? (ev.steps as string[]) : undefined,
            task,
          },
        ]);
        break;
      }
      case "diff_review":
        flushText();
        closeThink();
        setDiffs((prev) => [
          ...prev,
          { id: Number(ev.id), path: String(ev.path), diff: String(ev.diff) },
        ]);
        break;
      case "steer":
        push({ k: "note", text: `steering: ${ev.text}`, steer: true });
        break;
      case "note": {
        const text = String(ev.text);
        if (/^review(: clean| found issues| skipped)/.test(text)) break;
        push({ k: "note", text });
        break;
      }
      case "mode": {
        const chat = String(ev.mode) === "chat";
        setChatMode(chat);
        push({ k: "note", text: `mode: ${chat ? "chat" : "code"}` });
        break;
      }
      case "done": {
        const r = ev.result as {
          status: string; summary: string; filesChanged?: string[];
          usage?: { inputTokens?: number; outputTokens?: number };
          toolCalls?: number; durationSecs?: number; verificationState?: string; reviewState?: string;
        };
        if (r.status === "cancelled") {
          flushText();
          setItems((prev) => {
            const next = [...prev];
            for (let i = next.length - 1; i >= 0; i--) {
              const item = next[i];
              if (item.k === "text") {
                next[i] = { ...item, interrupted: true };
                break;
              }
              if (next[i].k === "user" || next[i].k === "done") break;
            }
            return next;
          });
        }
        lastDone.current = r.status;
        push({
          k: "done", status: r.status, summary: r.summary ?? "",
          filesChanged: r.filesChanged ?? [],
          secs: r.durationSecs ?? (runStart.current ? Math.round((Date.now() - runStart.current) / 1000) : undefined),
          tokens: r.usage ? (r.usage.inputTokens ?? 0) + (r.usage.outputTokens ?? 0) : undefined,
          toolCalls: r.toolCalls,
          verificationState: r.verificationState,
          reviewState: r.reviewState,
        });
        if (r.status === "plan_only") push({ k: "build" });
        break;
      }
      case "idle": {
        flushText();
        if (thinkTimer.current) { clearTimeout(thinkTimer.current); flushThink(); }
        closeThink();
        stopRate();
        activeTask.current = undefined;
        setRunning(false);
        setStatus(null);
        if (lastDone.current === "completed" && queueRef.current.length > 0) {
          const [next, ...rest] = queueRef.current;
          queueRef.current = rest;
          setQueue(rest);
          setTimeout(() => {
            void send({ type: "command", name: "/new" });
            push({ k: "note", text: `queued: ${next}` });
            setTimeout(() => {
              lastSubmit.current = { text: next, planOnly: false };
              void send({ type: "submit", text: next });
            }, 120);
          }, 120);
        }
        break;
      }
      case "usage":
        break;
    }
  }, [appendText, appendThink, closeThink, flushText, flushThink, push, stopRate]);

  const answer = useCallback((id: number, choice: string, steps?: string[]) => {
    const ap = approvals.find((a) => a.id === id);
    setApprovals((prev) => prev.map((a) => (a.id === id ? { ...a, answered: choice } : a)));
    void send({ type: "approve", id, choice, plan: steps ? { steps } : undefined });
    if (ap?.task) {
      setItems((prev) => {
        let taskIndex = prev.length - 1;
        let planIndex = -1;
        for (; taskIndex >= 0; taskIndex--) {
          const item = prev[taskIndex];
          if (item.k === "user" || item.k === "done") break;
          if (item.k === "plan" && planIndex === -1) planIndex = taskIndex;
        }
        if (prev[taskIndex] !== ap.task) return prev;
        const next = [...prev];
        const plan = prev[planIndex];
        if (plan?.k === "plan") next[planIndex] = { k: "plan", plan: { ...plan.plan, collapsed: true } };
        if (choice === "n") next.push({ k: "replan" });
        return next;
      });
    }
  }, [approvals]);

  const decideDiff = useCallback((id: number, decision: string) => {
    setDiffs((prev) => prev.map((d) => (d.id === id ? { ...d, decided: decision } : d)));
    void send({ type: "diff_decide", id, decision });
  }, []);

  return {
    items,
    approvals,
    diffs,
    status,
    running,
    chatMode,
    queue,
    setQueue,
    tokRate,
    previews,
    lastSubmit,
    push,
    resetSession,
    clearSession,
    handleEvent,
    answer,
    decideDiff,
  };
}
