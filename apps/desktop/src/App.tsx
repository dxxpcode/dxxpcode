import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { ScrollArea } from "./components/ui/scroll-area";
import { Plus, Search, ChevronDown, ChevronRight, Folder, SlidersHorizontal, ListEnd, GitBranch, PanelLeft, ExternalLink, Pin, ListChecks, MoreHorizontal, RotateCcw, Pencil, PencilLine, Settings, Files, Copy, Trash2, LayoutGrid, FlaskConical, ShieldCheck, TerminalSquare, CircleCheck, CircleAlert } from "lucide-react";
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import type { Item, MenuState, PromptState, ReadyInfo, SessionSummary, Todo } from "./types";
import { Logo, Md, toolPhase } from "./transcript";
import { AgentComposer } from "./components/agent-composer";
import { AgentConversation } from "./components/agent-conversation";
import { ReviewPane } from "./components/review-pane";
import { SetupSheet } from "./components/setup-sheet";
import { DesktopDialog } from "./components/desktop-dialog";
import { SettingsWindow } from "./components/settings-window";
import type { ComposerMode } from "./lib/permission-mode";
import { clampRailWidth, COLLAPSED_RAIL_WIDTH, DEFAULT_RAIL_WIDTH, MAX_RAIL_WIDTH, MIN_RAIL_WIDTH, sessionAge } from "./lib/sidebar-layout";
import { composerAction } from "./lib/composer-layout";
import { SETUP_PROVIDERS, setupConnection } from "./lib/setup";
import { useAgentSession } from "./hooks/use-agent-session";
import artStarryNight from "./assets/art/starry-night_van-gogh.jpg";
import artGreatWave from "./assets/art/great-wave_hokusai.jpg";
import artOhashiRain from "./assets/art/ohashi-rain_hiroshige.jpg";
import artWanderer from "./assets/art/wanderer_friedrich.jpg";
import artWaterLilies from "./assets/art/waterlilies_monet.jpg";
import artRedFuji from "./assets/art/red-fuji_hokusai.jpg";

// Curated built-in art backdrops — all public domain.
const ART_PIECES = [
  { id: "starry-night", title: "Starry Night", artist: "Vincent van Gogh", src: artStarryNight },
  { id: "great-wave", title: "The Great Wave off Kanagawa", artist: "Katsushika Hokusai", src: artGreatWave },
  { id: "ohashi-rain", title: "Sudden Shower over Shin-Ōhashi Bridge", artist: "Utagawa Hiroshige", src: artOhashiRain },
  { id: "wanderer", title: "Wanderer above the Sea of Fog", artist: "Caspar David Friedrich", src: artWanderer },
  { id: "water-lilies", title: "Water Lilies", artist: "Claude Monet", src: artWaterLilies },
  { id: "red-fuji", title: "Fine Wind, Clear Morning", artist: "Katsushika Hokusai", src: artRedFuji },
];


const send = (cmd: object) => invoke("pty_write", { data: JSON.stringify(cmd) + "\n" });

// macOS uses native overlay traffic lights positioned inside the floating thread panel.
const IS_MAC = navigator.userAgent.includes("Macintosh");

interface Ev { type: string; [k: string]: unknown }

// A queued prompt running in parallel: its own git worktree + sidecar.
interface WTask {
  id: number; text: string; dir: string; branch: string;
  phase: "running" | "done" | "failed" | "merged" | "discarded";
  status: string; calls: number; result?: string;
}

type VerifyItem = Extract<Item, { k: "verify" }>;
type ReviewItem = Extract<Item, { k: "review" }>;
type DoneItem = Extract<Item, { k: "done" }>;
type ToolItem = Extract<Item, { k: "tool" }>;

const prettyStatus = (value: string) => value ? value.charAt(0).toUpperCase() + value.slice(1) : value;

const runIconFor = (phase: string | undefined, tone: string) => {
  if (tone === "bad") return CircleAlert;
  if (tone === "ok" || phase === "complete") return CircleCheck;
  if (phase === "waiting") return Files;
  if (phase === "understand") return Search;
  if (phase === "change") return PencilLine;
  if (phase === "verify") return FlaskConical;
  if (phase === "review") return ShieldCheck;
  if (phase === "plan") return ListChecks;
  return TerminalSquare;
};

export default function App() {
  const [ready, setReady] = useState<ReadyInfo | null>(null);
  const queueKey = ready ? `dxxp_queue:${ready.project.name}` : null;
  const {
    items,
    approvals,
    diffs,
    status,
    running,
    chatMode,
    queue,
    setQueue,
    tokRate,
    lastSubmit,
    push,
    resetSession,
    clearSession,
    handleEvent,
    answer,
    decideDiff,
  } = useAgentSession(queueKey);
  const [input, setInput] = useState("");
  const [planMode, setPlanMode] = useState(() => localStorage.getItem("planMode") === "1");
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [promptReq, setPromptReq] = useState<PromptState | null>(null);
  const [promptVal, setPromptVal] = useState("");
  const [cmdSel, setCmdSel] = useState(0);
  const [fileSugs, setFileSugs] = useState<{ id: number; items: { name: string; desc: string }[] }>({ id: -1, items: [] });
  const [modelOpts, setModelOpts] = useState<string[]>([]);
  const fileReqId = useRef(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // In-app updates: checked once on launch, downloaded in the background,
  // then surfaced as a restart row in Settings → About.
  const [update, setUpdate] = useState<{ version: string; status: "downloading" | "ready" } | null>(null);
  useEffect(() => {
    check()
      .then((u) => {
        if (!u) return;
        setUpdate({ version: u.version, status: "downloading" });
        u.downloadAndInstall()
          .then(() => setUpdate({ version: u.version, status: "ready" }))
          .catch(() => setUpdate(null));
      })
      .catch(() => {});
  }, []);
  const [sessionInfo, setSessionInfo] = useState<{ id: string | null; tokens: number }>({ id: null, tokens: 0 });
  const [wtasks, setWtasks] = useState<WTask[]>([]);
  const wbuf = useRef<Record<number, string>>({});
  const wPending = useRef<Record<number, string>>({});
  const rootRef = useRef<string>("");
  const [projectPath, setProjectPath] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupProvider, setSetupProvider] = useState("anthropic");
  const [setupKey, setSetupKey] = useState("");
  const [setupBase, setSetupBase] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupConnected, setSetupConnected] = useState(false);
  const submitSetupKey = () => {
    if (!setupKey.trim() || setupBusy) return;
    setSetupBusy(true);
    setSetupError(null);
    void send(setupConnection(setupProvider, setupKey, setupBase));
  };
  const openSetup = useCallback(() => {
    const current = ready?.provider ?? "anthropic";
    setSetupProvider(SETUP_PROVIDERS.some((p) => p.id === current) ? current : "anthropic");
    setSetupConnected(Boolean(ready && !ready.needsSetup));
    setSetupError(null);
    setSetupKey("");
    setSetupBase("");
    setSetupOpen(true);
  }, [ready]);
  // Set when we respawn the sidecar for a project switch; the next ready
  // event then closes setup instead of re-showing it.
  const projectSwitchPending = useRef(false);
  const [docView, setDocView] = useState<{ title: string; text: string } | null>(null);
  const [palOpen, setPalOpen] = useState(false);
  const [palQuery, setPalQuery] = useState("");
  const [palIdx, setPalIdx] = useState(0);
  const [railOpen, setRailOpen] = useState(() => localStorage.getItem("railOpen") !== "0");
  const [railWidth, setRailWidth] = useState(() => clampRailWidth(Number(localStorage.getItem("railWidth") ?? DEFAULT_RAIL_WIDTH)));
  const [projectExpanded, setProjectExpanded] = useState(() => localStorage.getItem("railProjectExpanded") !== "0");
  const [railResizing, setRailResizing] = useState(false);
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const maxRailWidth = Math.max(MIN_RAIL_WIDTH, Math.min(MAX_RAIL_WIDTH, Math.floor(windowWidth * 0.45)));
  const displayedRailWidth = Math.min(railWidth, maxRailWidth);
  const railDrag = useRef<{ x: number; width: number } | null>(null);
  const [bootGone, setBootGone] = useState(false);
  const composerRef = useRef<HTMLDivElement>(null);
  const composerTop = useRef<number | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessMenu, setSessMenu] = useState<string | null>(null);
  const [renamingSess, setRenamingSess] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark" | "system">(() => {
    const saved = localStorage.getItem("theme");
    return saved === "light" || saved === "dark" || saved === "system" ? saved : "dark";
  });
  const [sysDark, setSysDark] = useState(() => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark" | "system" | null>(null);
  const shownTheme = previewTheme ?? theme;
  const [artPiece, setArtPiece] = useState(() => localStorage.getItem("artPiece") ?? "");
  const [artDir, setArtDir] = useState(() => localStorage.getItem("artDir") ?? "");
  const [artSrc, setArtSrc] = useState<string | null>(null);
  useEffect(() => {
    const piece = ART_PIECES.find((p) => p.id === artPiece);
    localStorage.setItem("artPiece", piece ? artPiece : "");
    localStorage.setItem("artDir", artDir);
    if (piece) {
      setArtSrc(piece.src);
      return;
    }
    setArtSrc(null);
    if (!artDir) return;
    invoke<{ dataUrl: string }>("art_image", { dir: artDir })
      .then((r) => setArtSrc(r.dataUrl))
      .catch(() => {});
  }, [artPiece, artDir]);
  const dark = artSrc != null || (shownTheme === "system" ? sysDark : shownTheme === "dark");
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", theme);
  }, [dark, theme]);
  useEffect(() => {
    localStorage.setItem("railOpen", railOpen ? "1" : "0");
    if (!railOpen) {
      railDrag.current = null;
      setRailResizing(false);
    }
  }, [railOpen]);
  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    localStorage.setItem("railWidth", String(railWidth));
  }, [railWidth]);
  useEffect(() => {
    localStorage.setItem("railProjectExpanded", projectExpanded ? "1" : "0");
  }, [projectExpanded]);
  useEffect(() => {
    localStorage.setItem("planMode", planMode ? "1" : "0");
  }, [planMode]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const textarea = taRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 140) + "px";
  }, [input, windowWidth]);

  const commands = ready?.commands ?? [];
  const palette = input.startsWith("/")
    ? commands.filter((c) => c.name.startsWith(input.split(/\s/)[0]))
    : [];
  const atMatch = input.match(/(?:^|\s)@([^\s]*)$/);
  const atFrag = palette.length === 0 && atMatch ? atMatch[1].split("#")[0] : null;
  const files = atFrag !== null ? fileSugs.items : [];
  const suggestionsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    suggestionsRef.current?.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
  }, [cmdSel, input, palette.length, files.length]);
  const handle = useCallback((ev: Ev) => {
    switch (ev.type) {
      case "ready": {
        const r = ev as unknown as ReadyInfo;
        setReady(r);
        if (projectSwitchPending.current) {
          projectSwitchPending.current = false;
          setSetupOpen(false);
        } else if (r.needsSetup) {
          setSetupProvider(SETUP_PROVIDERS.some((p) => p.id === r.provider) ? r.provider : "anthropic");
          setSetupConnected(false);
          setSetupError(null);
          setSetupOpen(true);
        }
        // A fresh ready = respawned sidecar (project switch) or first boot —
        // reset the agent session so the new session starts clean.
        resetSession();
        setSessionInfo({ id: null, tokens: 0 });
        break;
      }
      case "state":
        setReady((prev) =>
          prev
            ? {
                ...prev,
                provider: String(ev.provider),
                model: String(ev.model),
                effort: ev.effort as string | undefined,
                variant: ev.variant as string | undefined,
                variants: ev.variants as string[] | undefined,
                providers: ev.providers as string[] | undefined,
                mode: String(ev.mode),
              }
            : prev,
        );
        break;
      case "menu":
        setMenu({
          id: Number(ev.id), title: String(ev.title),
          options: ev.options as MenuState["options"],
          current: ev.current as number | undefined,
        });
        break;
      case "prompt":
        setPromptReq({ id: Number(ev.id), title: String(ev.title), secret: ev.secret === true });
        setPromptVal("");
        break;
      case "markdown":
        setDocView({ title: String(ev.title), text: String(ev.text) });
        break;
      case "exit":
        void getCurrentWindow().close();
        break;
      case "session":
        setSessionInfo({ id: ev.id as string | null, tokens: Number(ev.tokens) });
        break;
      case "sessions":
        setSessions(Array.isArray(ev.items) ? (ev.items as SessionSummary[]) : []);
        break;
      case "files":
        if (Number(ev.id) === fileReqId.current)
          setFileSugs({ id: fileReqId.current, items: ev.items as { name: string; desc: string }[] });
        break;
      case "models":
        if (Array.isArray(ev.items)) setModelOpts(ev.items as string[]);
        break;
      case "setup_result": {
        setSetupBusy(false);
        if (ev.ok === true) {
          setSetupConnected(true);
          setSetupKey("");
          setSetupBase("");
          setSetupError(null);
          setReady((prev) => prev ? {
            ...prev,
            needsSetup: false,
            provider: typeof ev.provider === "string" ? ev.provider : prev.provider,
            model: typeof ev.model === "string" ? ev.model : prev.model,
          } : prev);
        } else {
          setSetupError(String(ev.error ?? "could not validate key"));
        }
        break;
      }
      default:
        handleEvent(ev);
        break;
    }
  }, [handleEvent, resetSession]);

  useEffect(() => {
    let buf = "";
    const dec = new TextDecoder();
    const feed = (payload: number[]) => {
      buf += dec.decode(new Uint8Array(payload), { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        const t = line.trim();
        if (!t) continue;
        try {
          handle(JSON.parse(t) as Ev);
        } catch {
          push({ k: "raw", text: t });
        }
      }
    };
    const un = listen<number[]>("pty-out", (e) => feed(e.payload));
    // Tell the backend the listener is attached; buffered early output comes
    // back in the invoke response so it can't be dropped mid-registration.
    void un.then(() =>
      invoke<number[][]>("ui_ready").then((chunks) => chunks.forEach(feed))
    );
    return () => {
      void un.then((f) => f());
    };
  }, [handle]);

  // Stick to bottom: auto-scroll only while the user is already at the bottom;
  // scrolling up pauses follow so the transcript doesn't fight the reader.
  const stickBottom = useRef(true);
  const onTranscriptScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  }, []);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [items, approvals, status]);

  // Project root for worktrees and setup — the sidecar's cwd.
  useEffect(() => {
    if (!ready) return;
    let active = true;
    setProjectPath("");
    void invoke<string>("session_cwd").then((r) => {
      if (active) {
        rootRef.current = r;
        setProjectPath(r);
      }
    }).catch(() => { if (active) setProjectPath("Project path unavailable"); });
    return () => { active = false; };
  }, [ready]);

  // Worker sidecar events: NDJSON lines on `worker-out` tagged by worker id.
  const workerEvent = useCallback((id: number, ev: Ev) => {
    switch (ev.type) {
      case "ready": {
        const text = wPending.current[id];
        if (text) {
          void invoke("worker_write", { id, data: JSON.stringify({ type: "submit", text }) + "\n" });
          delete wPending.current[id];
        }
        break;
      }
      case "tool_start":
        setWtasks((ts) => ts.map((w) => w.id === id ? { ...w, calls: w.calls + 1, status: String(ev.tool) } : w));
        break;
      case "status":
        setWtasks((ts) => ts.map((w) => w.id === id ? { ...w, status: String(ev.text) } : w));
        break;
      case "done": {
        const r = ev.result as { status?: string; summary?: string };
        setWtasks((ts) => ts.map((w) => w.id === id ? {
          ...w, phase: r?.status === "completed" ? "done" : "failed",
          result: r?.summary || r?.status || "", status: "",
        } : w));
        break;
      }
      case "error":
        setWtasks((ts) => ts.map((w) => w.id === id ? { ...w, phase: "failed", result: String(ev.message ?? "error") } : w));
        break;
    }
  }, []);

  useEffect(() => {
    const dec = new TextDecoder();
    const un = listen<{ id: number; data: number[] }>("worker-out", (e) => {
      const { id, data } = e.payload;
      let buf = (wbuf.current[id] ?? "") + dec.decode(new Uint8Array(data), { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const t = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!t) continue;
        try { workerEvent(id, JSON.parse(t) as Ev); } catch { /* partial */ }
      }
      wbuf.current[id] = buf;
    });
    const un2 = listen<number>("worker-exit", (e) => {
      const id = e.payload;
      setWtasks((ts) => ts.map((w) =>
        w.id === id && w.phase === "running" ? { ...w, phase: "failed", result: "worker exited" } : w));
    });
    return () => { void un.then((f) => f()); void un2.then((f) => f()); };
  }, [workerEvent]);

  // Start a queued prompt immediately in a git worktree on its own sidecar.
  const startParallel = async (text: string, qi: number) => {
    const root = rootRef.current;
    if (!root) { push({ k: "note", text: "parallel needs a project" }); return; }
    const name = `w${Date.now().toString(36)}`;
    let wt: { dir: string; branch: string };
    try {
      wt = await invoke("worktree_create", { root, name });
    } catch (e) {
      push({ k: "note", text: `worktree failed — ${e}` });
      return;
    }
    const id = await invoke<number>("worker_start", { cwd: wt.dir });
    wPending.current[id] = text;
    setWtasks((ts) => [...ts, { id, text, dir: wt.dir, branch: wt.branch, phase: "running", status: "starting", calls: 0 }]);
    setQueue((q) => q.filter((_, j) => j !== qi));
  };

  const resolveWorker = async (id: number, merge: boolean) => {
    const t = wtasks.find((w) => w.id === id);
    if (!t) return;
    if (merge) {
      try {
        const stat = await invoke<string>("worktree_merge", { root: rootRef.current, dir: t.dir, branch: t.branch });
        push({ k: "note", text: stat === "no changes" ? `merged ${t.branch} — no changes` : `merged ${t.branch} — ${stat}` });
        setWtasks((ts) => ts.map((w) => w.id === id ? { ...w, phase: "merged" } : w));
      } catch (e) {
        push({ k: "note", text: String(e) });
        return;
      }
    } else {
      void invoke("worktree_discard", { root: rootRef.current, dir: t.dir, branch: t.branch }).catch(() => {});
      setWtasks((ts) => ts.map((w) => w.id === id ? { ...w, phase: "discarded" } : w));
    }
    void invoke("worker_stop", { id });
  };

  const stopWorker = (id: number) => {
    const t = wtasks.find((w) => w.id === id);
    void invoke("worker_stop", { id });
    if (t) void invoke("worktree_discard", { root: rootRef.current, dir: t.dir, branch: t.branch }).catch(() => {});
    setWtasks((ts) => ts.map((w) => w.id === id ? { ...w, phase: "discarded" } : w));
  };

  // Ask the CLI for @mention completions whenever the fragment changes.
  useEffect(() => {
    if (atFrag === null) return;
    const id = ++fileReqId.current;
    const t = setTimeout(() => {
      void send({ type: "list_files", id, text: atFrag });
    }, 120);
    return () => clearTimeout(t);
  }, [atFrag]);

  const completeMention = (name: string) => {
    setInput((v) => v.replace(/@[^\s]*$/, `@${name}`) + (name.endsWith("/") ? "" : " "));
    setFileSugs({ id: -1, items: [] });
    taRef.current?.focus();
  };

  const submitAction = composerAction(
    input, running, files.length > 0 && atFrag !== null,
    palette.length > 0 && !input.trim().includes(" ") && palette[Math.min(cmdSel, palette.length - 1)]?.name !== input.trim(),
  );
  const submitLabel = submitAction === "queue" ? "Queue task" : submitAction === "complete" ? "Complete suggestion" : "Send";

  const submit = () => {
    const text = input.trim();
    if (!ready || !text) return;
    if (files.length > 0 && atFrag !== null) {
      // File palette open — Enter completes the selected mention.
      completeMention(files[Math.min(cmdSel, files.length - 1)].name);
      setCmdSel(0);
      return;
    }
    if (palette.length > 0 && !text.includes(" ")) {
      // Palette open on an exact/partial command — take the selected suggestion.
      const pick = palette[Math.min(cmdSel, palette.length - 1)];
      if (pick && pick.name !== text) {
        setInput(pick.name);
        setCmdSel(0);
        return;
      }
    }
    setInput("");
    setCmdSel(0);
    if (text === "/clear") {
      clearSession();
      return;
    }
    if (text === "/exit") {
      void getCurrentWindow().close();
      return;
    }
    if (text === "/settings") {
      setSettingsOpen(true);
      return;
    }
    if (text === "/setup") {
      openSetup();
      return;
    }
    if (submitAction === "queue") {
      // Typed during a run → backlog, not an in-session steer. /steer is the
      // escape hatch for the old inject-mid-run behavior.
      setQueue((q) => [...q, text]);
      return;
    }
    if (running && text.startsWith("/steer")) {
      void send({ type: "submit", text: text.slice(6).trim() });
      return;
    }
    lastSubmit.current = { text, planOnly: planMode };
    void send({ type: "submit", text, planOnly: planMode });
  };

  const pickMenu = (index: number) => {
    const m = menu;
    if (!m) return;
    setMenu({ ...m, answered: index });
    setTimeout(() => setMenu((cur) => (cur?.id === m.id ? null : cur)), 250);
    void send({ type: "select", id: m.id, index });
  };

  // Stable identity: memoized transcript rows take `cmd` as a prop.
  const cmd = useCallback((name: string) => {
    if (name === "build") {
      void send({ type: "build" });
      return;
    }
    if (name === "replan") {
      const ls = lastSubmit.current;
      if (ls) void send({ type: "submit", text: ls.text, planOnly: ls.planOnly });
      return;
    }
    setSettingsOpen(false);
    if (name === "/settings") {
      setSettingsOpen(true);
      return;
    }
    if (name === "/setup") {
      openSetup();
      return;
    }
    if (name === "/docs" || name === "/changelog" || name === "/help") setDocView({ title: "…", text: "" });
    void send({ type: "command", name });
  }, [openSetup]);

  useEffect(() => {
    if (settingsOpen) {
      void send({ type: "command", name: "/models" });
    }
  }, [settingsOpen]);
  useEffect(() => {
    setModelOpts([]);
    if (ready && !ready.needsSetup) void send({ type: "command", name: "/models" });
  }, [ready?.provider, ready?.needsSetup]);

  const openProject = () => {
    void invoke<string | null>("pick_folder").then((dir) => {
      if (dir) {
        projectSwitchPending.current = true;
        void invoke("restart_sidecar", { cwd: dir });
      }
    });
  };

  const sendCommand = useCallback((name: string) => {
    void send({ type: "command", name });
  }, []);
  const changePermission = useCallback((mode: ComposerMode) => {
    if (mode === "plan") {
      setPlanMode(true);
      return;
    }
    if (planMode) setPlanMode(false);
    void send({ type: "command", name: `/approval ${mode}` });
  }, [planMode]);
  const chooseArtworkFolder = useCallback(() => {
    void invoke<string | null>("pick_folder").then((dir) => {
      if (dir) {
        setArtPiece("");
        setArtDir(dir);
      }
    });
  }, []);
  const selectArtwork = useCallback((id: string) => {
    setArtPiece(id);
    setArtDir("");
  }, []);
  const clearArtwork = useCallback(() => {
    setArtPiece("");
    setArtDir("");
  }, []);
  const openProviderSetup = useCallback(() => {
    setSettingsOpen(false);
    openSetup();
  }, [openSetup]);

  const submitPrompt = () => {
    const p = promptReq;
    if (!p) return;
    setPromptReq(null);
    void send({ type: "prompt_submit", id: p.id, text: promptVal });
  };



  // ⌘K/Ctrl+K toggles the session palette; Esc closes it from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (ready) setPalOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (ready) setRailOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        if (ready) setSettingsOpen((v) => !v);
      } else if (e.key === "Escape" && palOpen) {
        setPalOpen(false);
      } else if (e.key === "Escape" && sessMenu) {
        setSessMenu(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, palOpen, sessMenu]);

  // Boot hand-off: when ready lands, the boot mark fades/scales out over
  // ~300ms while the workspace fades in, then unmounts.
  useEffect(() => {
    if (ready) {
      const t = setTimeout(() => setBootGone(true), 300);
      return () => clearTimeout(t);
    }
    setBootGone(false);
  }, [ready]);

  useEffect(() => {
    if (palOpen) {
      setPalQuery("");
      setPalIdx(0);
    }
  }, [palOpen]);
  // Sessions feed both the ⌘K palette and the rail — refresh on ready, on
  // session change, and when a run settles (a first run assigns the title).
  useEffect(() => {
    if (ready) void send({ type: "sessions" });
  }, [ready, sessionInfo.id, running]);

  const currentRun = useMemo(() => {
    let todos: Todo[] | undefined;
    let verify: VerifyItem | undefined;
    let review: ReviewItem | undefined;
    let doneItem: DoneItem | undefined;
    let latestTool: ToolItem | undefined;
    let latestWorkTool: ToolItem | undefined;
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (!todos && item.k === "todos") todos = item.items;
      if (!verify && item.k === "verify") verify = item;
      if (!review && item.k === "review") review = item;
      if (!doneItem && item.k === "done") doneItem = item;
      if (item.k === "tool") {
        if (!latestTool) latestTool = item;
        if (!latestWorkTool && item.tool !== "todo_write" && item.tool !== "propose_plan") latestWorkTool = item;
      }
      if (item.k === "user") break;
    }
    const total = todos?.length ?? 0;
    const doneCount = doneItem?.status === "completed"
      ? total
      : todos?.filter((todo) => todo.status === "completed").length ?? 0;
    const active = todos?.find((todo) => todo.status === "in_progress");
    const progressText = total ? `${doneCount}/${total}` : undefined;
    const finishedText = doneItem
      ? doneItem.status === "completed"
        ? "Complete"
        : doneItem.status === "cancelled"
          ? "Stopped"
          : doneItem.status === "error"
            ? "Failed"
            : doneItem.status === "incomplete"
              ? "Incomplete"
              : doneItem.status === "max_iterations"
                ? "Stopped at limit"
                : prettyStatus(doneItem.status)
      : undefined;
    const activeText = active ? (active.activeForm ?? active.content) : undefined;
    const primary = verify?.pending
      ? "Verifying"
      : review?.pending
        ? "Reviewing"
        : running
          ? (activeText ?? status ?? "Working")
          : (finishedText ?? "Ready");
    const activeTool = latestWorkTool ?? latestTool;
    const phase = verify?.pending
      ? "verify"
      : review?.pending
        ? "review"
        : running
          ? (activeTool ? toolPhase(activeTool) : "execute")
          : doneItem
            ? "complete"
            : "ready";
    const detail = running || !doneItem
      ? [primary, progressText].filter(Boolean).join(" · ")
      : [primary, doneCount < total ? progressText : undefined].filter(Boolean).join(" · ");
    return { verify, review, doneItem, detail, progressText, primary, phase, progressRatio: total ? doneCount / total : undefined };
  }, [items, running, status]);

  // Group sessions by recency: desc is "<yyyy-mm-dd> · N msg".
  const sessionState = (s: SessionSummary, current: boolean) => {
    const outcome = (s.status ?? "").toLowerCase();
    const failedOutcome = ["error", "failed", "denied", "cancelled", "incomplete", "max_iterations"].some((value) => outcome.includes(value));
    const verifyFailed = s.run?.verifyOk === false;
    const reviewIssues = s.run?.reviewState === "issues";
    const waiting = current && (approvals.some((a) => !a.answered) || diffs.some((d) => !d.decided));
    const kind = waiting
      ? "warn"
      : current && running
        ? "running"
        : verifyFailed || failedOutcome
          ? "bad"
          : s.run?.verifyOk === true || outcome === "completed"
            ? "ok"
            : "none";
    const bits: string[] = [];
    if (waiting) {
      bits.push(diffs.some((d) => !d.decided) ? "Review changes" : "Needs approval");
    } else if (kind === "running") {
      bits.push(currentRun.primary || status || "Running");
      if (currentRun.progressText) bits.push(currentRun.progressText);
    } else if (verifyFailed) {
      bits.push("Verification failed");
    } else if (failedOutcome) {
      bits.push(prettyStatus(s.status ?? "Failed"));
    } else if (reviewIssues) {
      bits.push("Review findings");
    } else if (s.run?.verifyOk === true) {
      bits.push("Verified");
    } else if (outcome === "completed") {
      bits.push("Complete");
    } else if (s.status) {
      bits.push(prettyStatus(s.status));
    }
    if (outcome !== "completed" && s.run?.progressTotal && s.run.progressDone !== undefined && s.run.progressDone < s.run.progressTotal) {
      bits.push(`${s.run.progressDone}/${s.run.progressTotal}`);
    }
    if (s.files && s.files.length > 0 && bits.length < 2) {
      bits.push(`${s.files.length} changed file${s.files.length === 1 ? "" : "s"}`);
    }
    const detail = s.desc.split("·")[1]?.trim();
    if (detail) bits.push(detail);
    return { kind, label: bits.join(" · ") };
  };
  const groupSessions = (query: string) => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? sessions.filter((s) => [s.title, s.task ?? "", s.status ?? "", ...(s.files ?? [])].join("\n").toLowerCase().includes(q))
      : sessions;
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const groups: [string, typeof filtered][] = [];
    for (const s of filtered) {
      const date = s.desc.split("·")[0].trim();
      const label = s.pinned ? "Pinned" : date === today ? "Today" : date === yesterday ? "Yesterday" : "Earlier";
      const last = groups[groups.length - 1];
      if (last && last[0] === label) last[1].push(s);
      else groups.push([label, [s]]);
    }
    return groups;
  };
  const sessionGroups = groupSessions(palQuery);
  const railGroups = groupSessions("");
  // Inbox-style rail items for anything waiting on the user: approvals,
  // diffs, or finished parallel work. The same signal badges the collapsed
  // expand control.
  const pendingApprovals = approvals.filter((a) => !a.answered);
  const pendingDiffs = diffs.filter((d) => !d.decided);
  const doneWorkers = wtasks.filter((w) => w.phase === "done");
  const failedWorkers = wtasks.filter((w) => w.phase === "failed");
  const scrollToReview = (kind: "approval" | "diff") => {
    setSettingsOpen(false);
    requestAnimationFrame(() => {
      const review = document.querySelector<HTMLElement>(`[data-pending-review="${kind}"]`);
      review?.focus({ preventScroll: true });
      review?.scrollIntoView({ block: "end", behavior: "smooth" });
    });
  };
  const scrollRailWorkers = () => document.getElementById("rail-workers")?.scrollIntoView({ block: "nearest" });
  const scrollToQuality = (kind: "verify" | "review") => {
    setSettingsOpen(false);
    requestAnimationFrame(() => {
      const gate = document.querySelector<HTMLElement>(`[data-quality-gate="${kind}"]`);
      gate?.focus({ preventScroll: true });
      gate?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };
  const settledRun = !running && Boolean(currentRun.doneItem);
  const verificationFailed = settledRun && currentRun.verify && !currentRun.verify.pending && currentRun.verify.ok === false;
  const attentionItems = [
    ...(pendingApprovals.length ? [{
      id: "approvals", icon: ListChecks, tone: "warn",
      title: "Approval needed",
      detail: `${pendingApprovals.length} action${pendingApprovals.length === 1 ? "" : "s"} waiting`,
      action: () => scrollToReview("approval"),
    }] : []),
    ...(pendingDiffs.length ? [{
      id: "diffs", icon: Files, tone: "warn",
      title: "Review changes",
      detail: `${pendingDiffs.length} diff${pendingDiffs.length === 1 ? "" : "s"} waiting`,
      action: () => scrollToReview("diff"),
    }] : []),
    ...(verificationFailed ? [{
      id: "verification", icon: FlaskConical, tone: "bad",
      title: "Verification failed",
      detail: currentRun.verify?.command ?? "Quality gate failed",
      action: () => scrollToQuality("verify"),
    }] : []),
    ...(doneWorkers.length ? [{
      id: "workers-done", icon: GitBranch, tone: "warn",
      title: "Parallel task ready",
      detail: `${doneWorkers.length} done — merge or discard`,
      action: scrollRailWorkers,
    }] : []),
    ...(failedWorkers.length ? [{
      id: "workers-failed", icon: GitBranch, tone: "bad",
      title: "Parallel task failed",
      detail: `${failedWorkers.length} failed — review output`,
      action: scrollRailWorkers,
    }] : []),
  ];
  const needsAttention = attentionItems.length > 0;
  const palRows = sessionGroups.flatMap(([, g]) => g);
  // Queued backlog shows above session history — picking one loads it into the
  // composer for editing and drops it from the queue.
  const palQueueRows = queue
    .map((text, i) => ({ text, i }))
    .filter((r) => !palQuery || r.text.toLowerCase().includes(palQuery.trim().toLowerCase()));
  const palPick = (idx: number) => {
    setPalOpen(false);
    if (idx === 0) cmd("/new");
    else if (idx <= palQueueRows.length) {
      const r = palQueueRows[idx - 1];
      if (r) {
        setQueue((q) => q.filter((_, j) => j !== r.i));
        setInput(r.text);
        taRef.current?.focus();
      }
    } else {
      const s = palRows[idx - 1 - palQueueRows.length];
      if (s) void send({ type: "resume", id: s.id });
    }
  };

  const currentSession = sessions.find((session) => session.id === sessionInfo.id);
  const focusSessions = [
    ...(currentSession ? [currentSession] : []),
    ...sessions.filter((session) => session.pinned && session.id !== sessionInfo.id),
  ].slice(0, 3);
  const focusSessionIds = new Set(focusSessions.map((session) => session.id));
  const railDisplayGroups = railGroups
    .map(([label, group]) => [label, group.filter((session) => !focusSessionIds.has(session.id))] as [string, typeof group])
    .filter(([, group]) => group.length > 0);
  const firstPrompt = items.find((item) => item.k === "user")?.text;
  const workspaceTitle = currentSession?.title || firstPrompt || ready?.project.name || "DxxpCode";
  const workspaceState = pendingApprovals.length + pendingDiffs.length > 0
    ? "Waiting for review"
    : running
      ? "Working"
      : currentSession?.files?.length
        ? `${currentSession.files.length} changed file${currentSession.files.length === 1 ? "" : "s"}`
        : "Ready";

  const idle = !items.some((it) => it.k !== "note") && approvals.length === 0 && !setupOpen;
  useLayoutEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    if (idle) {
      composerTop.current = el.getBoundingClientRect().top;
      return;
    }
    const from = composerTop.current;
    composerTop.current = null;
    if (from === null || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dy = from - el.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 340, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
  });

  return (
    <div className={artSrc ? "app has-art" : "app"} data-resizing={railResizing || undefined}>
      {artSrc && <div className="art-bg" style={{ backgroundImage: `url(${artSrc})` }} />}
      {palOpen && ready && (
        <DesktopDialog title="Sessions" navigation returnFocusRef={taRef}
          activeKey={`${palIdx}:${palQuery}`} onClose={() => setPalOpen(false)}>
            <div className="pal-search">
              <Search size={13} />
              <input
                autoFocus
                type="text"
                placeholder="Search sessions…"
                aria-label="Search sessions"
                value={palQuery}
                onChange={(e) => { setPalQuery(e.target.value); setPalIdx(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setPalIdx((i) => Math.min(i + 1, palRows.length + palQueueRows.length)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setPalIdx((i) => Math.max(i - 1, 0)); }
                  else if (e.key === "Enter") { e.preventDefault(); palPick(palIdx); }
                }}
                spellCheck={false}
              />
            </div>
            <ScrollArea className="pal-list">
              <Button
                variant="ghost"
                data-active={palIdx === 0 || undefined}
                className="pal-row"
                onMouseEnter={() => setPalIdx(0)}
                onClick={() => palPick(0)}
              >
                <Plus size={13} />
                <span>New session</span>
              </Button>
              {palQueueRows.length > 0 && (
                <div>
                  <div className="pal-group-label">Queued</div>
                  {palQueueRows.map((r, k) => {
                    const idx = k + 1;
                    return (
                      <Button
                        key={`q-${r.i}`}
                        variant="ghost"
                        data-active={palIdx === idx || undefined}
                        title={r.text}
                        className="pal-row"
                        onMouseEnter={() => setPalIdx(idx)}
                        onClick={() => palPick(idx)}
                      >
                        <ListEnd size={13} />
                        <span className="truncate">{r.text}</span>
                      </Button>
                    );
                  })}
                </div>
              )}
              {sessionGroups.length === 0 && <p className="pal-empty" role="status">{palQuery ? "No matching sessions." : "No sessions in this project yet."}</p>}
              {(() => {
                let row = 0;
                return sessionGroups.map(([label, group]) => (
                  <div key={label}>
                    <div className="pal-group-label">{label}</div>
                    {group.map((s) => {
                      const idx = ++row + palQueueRows.length;
                      return (
                        <Button
                          key={s.id}
                          variant="ghost"
                          data-active={palIdx === idx || undefined}
                          title={s.title}
                          className="pal-row"
                          onMouseEnter={() => setPalIdx(idx)}
                          onClick={() => palPick(idx)}
                        >
                          <span className="truncate">{s.title || "Untitled"}</span>
                          {s.id === sessionInfo.id && <span className="pal-current">current</span>}
                        </Button>
                      );
                    })}
                  </div>
                ));
              })()}
            </ScrollArea>
        </DesktopDialog>
      )}
      {ready && !setupOpen && (
        <aside className={`rail${railOpen ? "" : " rail-collapsed"}`} id="sessions-sidebar" aria-label="Sessions" style={{ width: railOpen ? displayedRailWidth : COLLAPSED_RAIL_WIDTH }}>
          <div className="rail-brand" data-tauri-drag-region>
            {railOpen && (
              <div className="rail-actions">
                <Button variant="ghost" size="icon" className="rail-iconbtn" aria-label="New session" title="New session" onClick={() => cmd("/new")}>
                  <PencilLine size={15} />
                </Button>
                <Button variant="ghost" size="icon" className="rail-iconbtn" aria-label="Settings" title={IS_MAC ? "Settings (⌘,)" : "Settings (Ctrl ,)"} onClick={() => cmd("/settings")}>
                  <Settings size={15} />
                </Button>
                <Button variant="ghost" size="icon" className="rail-iconbtn" aria-label="Search sessions" title={IS_MAC ? "Search sessions (⌘K)" : "Search sessions (Ctrl K)"} onClick={() => setPalOpen(true)}>
                  <Search size={15} />
                </Button>
              </div>
            )}
          </div>
          {!railOpen && (
            <nav className="rail-strip" aria-label="Session actions">
              <Button
                variant="ghost"
                size="icon"
                className={`rail-strip-btn rail-strip-expand${needsAttention ? " attn" : ""}`}
                aria-label="Expand sidebar"
                aria-expanded={false}
                aria-controls="sessions-sidebar"
                title={`${IS_MAC ? "Expand sidebar (⌘B)" : "Expand sidebar (Ctrl B)"}${needsAttention ? " — attention needed" : ""}`}
                onClick={() => setRailOpen(true)}
              >
                <PanelLeft size={15} />
                {needsAttention && <span className="rail-attn" />}
              </Button>
              <Button variant="ghost" size="icon" className="rail-strip-btn" aria-label="New session" title="New session" onClick={() => cmd("/new")}>
                <Plus size={15} />
              </Button>
              <Button variant="ghost" size="icon" className="rail-strip-btn" aria-label="Search sessions" title={IS_MAC ? "Search sessions (⌘K)" : "Search sessions (Ctrl K)"} onClick={() => setPalOpen(true)}>
                <Search size={15} />
              </Button>
            </nav>
          )}
          <ScrollArea className="rail-list" onClick={() => setSessMenu(null)}>
            {attentionItems.length > 0 && (
              <>
                <div className="rail-section-head rail-inbox-head">
                  <span>Needs attention</span>
                  <span className="rail-inbox-count">{attentionItems.length}</span>
                </div>
                <div className="rail-inbox">
                  {attentionItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button key={item.id} variant="ghost" className={`rail-inbox-item ${item.tone}`} onClick={item.action}>
                        <span className="rail-inbox-icon" aria-hidden><Icon size={13} /></span>
                        <span className="rail-inbox-copy">
                          <span className="rail-inbox-title truncate">{item.title}</span>
                          <span className="rail-inbox-detail truncate">{item.detail}</span>
                        </span>
                        <ChevronRight className="rail-inbox-chevron" size={13} aria-hidden />
                      </Button>
                    );
                  })}
                </div>
              </>
            )}
            {focusSessions.length > 0 && (
              <>
                <div className="rail-section-head rail-inbox-head">
                  <span>Current focus</span>
                </div>
                <div className="rail-inbox rail-focus">
                  {focusSessions.map((session) => {
                    const current = session.id === sessionInfo.id;
                    const state = sessionState(session, current);
                    const persistedDetail = state.label;
                    const liveDetail = currentRun.detail === "Ready" ? persistedDetail : currentRun.detail;
                    const waiting = current && pendingApprovals.length + pendingDiffs.length > 0;
                    const focusDetail = current ? (waiting ? workspaceState : liveDetail) : persistedDetail;
                    const focusPhase = current ? (waiting ? "waiting" : currentRun.phase) : undefined;
                    const FocusIcon = !current && session.pinned && state.kind === "none" ? Pin : runIconFor(focusPhase, state.kind);
                    const usePersistedQuality = !current || currentRun.detail === "Ready";
                    const verifyQuality = current && currentRun.verify
                      ? { pending: currentRun.verify.pending, ok: currentRun.verify.ok }
                      : usePersistedQuality && session.run?.verifyOk !== undefined
                        ? { pending: false, ok: session.run.verifyOk }
                        : undefined;
                    const reviewQuality = current && currentRun.review
                      ? { pending: currentRun.review.pending, state: currentRun.review.state }
                      : usePersistedQuality && session.run?.reviewState
                        ? { pending: false, state: session.run.reviewState }
                        : undefined;
                    const qualityBadges = [
                      ...(verifyQuality ? [{
                        key: "verify",
                        icon: FlaskConical,
                        label: verifyQuality.pending ? "Verifying" : verifyQuality.ok ? "Verified" : "Failed",
                        tone: verifyQuality.pending ? "running" : verifyQuality.ok ? "ok" : "bad",
                      }] : []),
                      ...(reviewQuality ? [{
                        key: "review",
                        icon: ShieldCheck,
                        label: reviewQuality.pending
                          ? "Reviewing"
                          : reviewQuality.state === "clean"
                            ? "Clean"
                            : reviewQuality.state === "issues"
                              ? "Findings"
                              : "Skipped",
                        tone: reviewQuality.pending ? "running" : reviewQuality.state === "clean" ? "ok" : reviewQuality.state === "issues" ? "warn" : "none",
                      }] : []),
                    ];
                    const visibleQualityBadges = current ? qualityBadges : [];
                    return (
                      <Button
                        key={session.id}
                        variant="ghost"
                        className="rail-inbox-item rail-focusrow"
                        data-active={current || undefined}
                        data-tone={state.kind}
                        data-phase={focusPhase}
                        onClick={() => { if (!current) void send({ type: "resume", id: session.id }); }}
                      >
                        <span className="rail-focusicon" aria-hidden><FocusIcon size={13} strokeWidth={1.9} /></span>
                        <span className="rail-inbox-copy">
                          <span className="rail-inbox-title truncate">{session.title || "Untitled"}</span>
                          {focusDetail && focusDetail !== "Ready" && <span className="rail-inbox-detail truncate">{focusDetail}</span>}
                          {visibleQualityBadges.length > 0 && (
                            <span className="rail-focusquality" role="group" aria-label="Run quality">
                              {visibleQualityBadges.map((badge) => {
                                const QualityIcon = badge.icon;
                                return (
                                  <span key={badge.key} className={`rail-quality ${badge.tone}`}>
                                    <QualityIcon size={10} strokeWidth={2} aria-hidden />
                                    <span>{badge.label}</span>
                                  </span>
                                );
                              })}
                            </span>
                          )}
                          {current && running && currentRun.progressRatio !== undefined && (
                            <span className="rail-focusprogress" aria-hidden><span style={{ width: `${Math.round(currentRun.progressRatio * 100)}%` }} /></span>
                          )}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              </>
            )}
            {queue.length > 0 && (
              <div>
                <div className="pal-group-label">Queued</div>
                {queue.map((text, i) => (
                  <Button
                    key={`q-${i}`}
                    variant="ghost"
                    title={text}
                    className="pal-row"
                    onClick={() => { setQueue((q) => q.filter((_, j) => j !== i)); setInput(text); taRef.current?.focus(); }}
                  >
                    <ListEnd size={13} />
                    <span className="truncate">{text}</span>
                  </Button>
                ))}
              </div>
            )}
            {wtasks.some((w) => w.phase !== "merged" && w.phase !== "discarded") && (
              <div id="rail-workers">
                <div className="pal-group-label">Parallel tasks</div>
                {wtasks
                  .filter((w) => w.phase !== "merged" && w.phase !== "discarded")
                  .map((w) => (
                    <div className="rail-worker" key={w.id}>
                      <div className="pal-row rail-worker-row" title={w.text} tabIndex={0} role="group" aria-label={`Parallel task: ${w.text}`}>
                        <span className="truncate">{w.text}</span>
                        <span className={`rail-phase ${w.phase}`}>
                          {w.phase === "running" ? "running" : w.phase === "done" ? "done" : "failed"}
                        </span>
                      </div>
                      <div className="rail-menu rail-worker-actions" data-phase={w.phase}>
                        {w.phase === "running" && (
                          <button className="rail-menu-btn" title={w.status} onClick={() => stopWorker(w.id)}>stop + discard</button>
                        )}
                        {w.phase === "done" && (
                          <>
                            <button className="rail-menu-btn" onClick={() => void resolveWorker(w.id, true)}>merge</button>
                            <button className="rail-menu-btn" onClick={() => void resolveWorker(w.id, false)}>discard</button>
                          </>
                        )}
                        {w.phase === "failed" && (
                          <button className="rail-menu-btn" title={w.result} onClick={() => void resolveWorker(w.id, false)}>discard</button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
            <div className="rail-section-head">
              <span>Projects</span>
            </div>
            <div className="rail-workspace">
              <Button variant="ghost" className="rail-workspace-main" aria-expanded={projectExpanded} aria-controls="workspace-sessions" onClick={() => setProjectExpanded((v) => !v)}>
                {projectExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                <span className="rail-workspace-icon"><Folder size={13} /></span>
                <span className="rail-workspace-copy">
                  <span className="rail-workspace-title truncate">{ready.project.name}</span>
                  <span className="rail-workspace-meta truncate">
                    {ready.project.git ? `${ready.project.git.branch}${ready.project.git.dirty ? "*" : ""} · ` : ""}{sessions.length} session{sessions.length === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="rail-count">{sessions.length}</span>
              </Button>
              <Button variant="ghost" size="icon" className="rail-workspace-open" aria-label="Open a project" title="Open a project" onClick={openProject}>
                <ExternalLink size={13} />
              </Button>
            </div>
            <div id="workspace-sessions" className="rail-sessions" hidden={!projectExpanded}>
            {railGroups.length === 0 && (
              <div className="rail-empty">
                <p>No sessions yet</p>
                <Button variant="outline" onClick={() => cmd("/new")}>
                  <Plus size={13} />
                  Start one
                </Button>
              </div>
            )}
            {railDisplayGroups.map(([label, group]) => (
              <div key={label}>
                <div className="pal-group-label">{label}</div>
                {group.map((s) => {
                  const current = s.id === sessionInfo.id;
                  const state = sessionState(s, current);
                  return (
                    <div key={s.id} className="rail-sess">
                      <div
                        className="rail-sessrow"
                        data-active={current || undefined}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSessMenu((m) => (m === s.id ? null : s.id));
                        }}
                      >
                        <Button
                          variant="ghost"
                          className="rail-sesspick"
                          aria-current={current || undefined}
                          title={s.title}
                          onClick={() => { if (!current) void send({ type: "resume", id: s.id }); }}
                        >
                          <span
                            className={`rail-glyph ${state.kind === "running" ? "rail-live" : state.kind}`}
                            data-empty={state.kind === "none" || undefined}
                            title={state.kind === "warn" ? state.label : undefined}
                          />
                          <span className="rail-sessmain">
                            {renamingSess === s.id ? (
                              <input
                                className="rail-rename"
                                defaultValue={s.title}
                                autoFocus
                                aria-label={`Rename ${s.title || "Untitled"}`}
                                onFocus={(e) => e.target.select()}
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => {
                                  e.stopPropagation();
                                  if (e.key === "Enter") {
                                    send({ type: "session_rename", id: s.id, title: e.currentTarget.value });
                                    setRenamingSess(null);
                                  } else if (e.key === "Escape") {
                                    setRenamingSess(null);
                                  }
                                }}
                                onBlur={(e) => {
                                  send({ type: "session_rename", id: s.id, title: e.currentTarget.value });
                                  setRenamingSess(null);
                                }}
                              />
                            ) : (
                              <>
                                <span className="rail-sesstitle truncate">{s.title || "Untitled"}</span>
                                {state.label && <span className={`rail-sessmeta ${state.kind}`}>{state.label}</span>}
                              </>
                            )}
                          </span>
                          <span className="rail-time">{sessionAge(s.when)}</span>
                        </Button>
                        {renamingSess !== s.id && (
                          <>
                            <button
                              className="rail-act rail-pinbtn"
                              data-pinned={s.pinned || undefined}
                              aria-label={s.pinned ? `Unpin ${s.title || "Untitled"}` : `Pin ${s.title || "Untitled"}`}
                              title={s.pinned ? "Unpin" : "Pin"}
                              onClick={(e) => {
                                e.stopPropagation();
                                send({ type: "session_pin", id: s.id, pinned: !s.pinned });
                              }}
                            >
                              <Pin size={12} fill={s.pinned ? "currentColor" : "none"} />
                            </button>
                            <button
                              className="rail-act rail-more"
                              aria-label={`Actions for ${s.title || "Untitled"}`}
                              aria-expanded={sessMenu === s.id}
                              title="Session actions"
                              onClick={(e) => { e.stopPropagation(); setSessMenu((m) => (m === s.id ? null : s.id)); }}
                            >
                              <MoreHorizontal size={14} />
                            </button>
                          </>
                        )}
                      </div>
                      {sessMenu === s.id && (
                        <div className="rail-menu">
                          {state.label && <div className="rail-menu-info">{state.label}</div>}
                          {s.task && (
                            <button className="rail-menu-btn" onClick={() => { setInput(s.task ?? ""); setSessMenu(null); taRef.current?.focus(); }}>
                              <RotateCcw size={13} />
                              Re-run prompt
                            </button>
                          )}
                          <button className="rail-menu-btn" onClick={() => { setRenamingSess(s.id); setSessMenu(null); }}>
                            <Pencil size={13} />
                            Rename
                          </button>
                          {s.files && s.files.length > 0 && (
                            <button
                              className="rail-menu-btn"
                              onClick={() => {
                                setDocView({ title: `Changed files — ${s.title}`, text: `\`\`\`\n${s.files?.join("\n") ?? ""}\n\`\`\`` });
                                setSessMenu(null);
                              }}
                            >
                              <Files size={13} />
                              View changed files
                            </button>
                          )}
                          {s.task && (
                            <button className="rail-menu-btn" onClick={() => { void navigator.clipboard.writeText(s.task ?? ""); setSessMenu(null); }}>
                              <Copy size={13} />
                              Copy task
                            </button>
                          )}
                          {!current && (
                            <>
                              <div className="rail-menu-divider" role="separator" />
                              <button className="rail-menu-btn danger" onClick={() => { send({ type: "session_delete", id: s.id }); setSessMenu(null); }}>
                                <Trash2 size={13} />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
            </div>
          </ScrollArea>
          {!railOpen && (
            <div className="rail-strip-footer">
              <Button variant="ghost" size="icon" className="rail-strip-btn" aria-label="Settings" title={IS_MAC ? "Settings (⌘,)" : "Settings (Ctrl ,)"} onClick={() => cmd("/settings")}>
                <SlidersHorizontal size={15} />
              </Button>
            </div>
          )}
          <div className="rail-footer">
            <Button variant="ghost" className="rail-navrow" onClick={() => setPalOpen(true)}>
              <span>Tasks</span>
            </Button>
          </div>
          <div
            className="rail-resize"
            role="separator"
            aria-label="Sidebar width"
            aria-orientation="vertical"
            aria-controls="sessions-sidebar"
            aria-valuemin={MIN_RAIL_WIDTH}
            aria-valuemax={maxRailWidth}
            aria-valuenow={displayedRailWidth}
            tabIndex={0}
            onDoubleClick={() => setRailWidth(DEFAULT_RAIL_WIDTH)}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.preventDefault();
              e.currentTarget.focus();
              railDrag.current = { x: e.clientX, width: displayedRailWidth };
              e.currentTarget.setPointerCapture(e.pointerId);
              setRailResizing(true);
            }}
            onPointerMove={(e) => {
              const drag = railDrag.current;
              if (drag && e.currentTarget.hasPointerCapture(e.pointerId)) setRailWidth(clampRailWidth(drag.width + e.clientX - drag.x, maxRailWidth));
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
              railDrag.current = null;
              setRailResizing(false);
            }}
            onLostPointerCapture={() => { railDrag.current = null; setRailResizing(false); }}
            onPointerCancel={() => { railDrag.current = null; setRailResizing(false); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                setRailWidth(clampRailWidth(displayedRailWidth + (e.key === "ArrowLeft" ? -10 : 10), maxRailWidth));
              } else if (e.key === "Home" || e.key === "End") {
                e.preventDefault();
                setRailWidth(e.key === "Home" ? MIN_RAIL_WIDTH : maxRailWidth);
              }
            }}
          />
        </aside>
      )}
      <div className={`main${idle ? " idle" : ""}${pendingApprovals.length + pendingDiffs.length > 0 ? " has-review" : ""}${railOpen ? "" : " rail-collapsed-main"}`}>
      <header className={`header${IS_MAC ? " mac" : ""}`} data-tauri-drag-region>
        <div className="hctx workspace-heading" data-tauri-drag-region>
          {!setupOpen && !ready && <Logo className="logo-mark" />}
          {ready && !setupOpen && (
            <>
              <strong className="workspace-title truncate">{workspaceTitle}</strong>
              {ready.project.git && <span className="workspace-branch mono truncate"><GitBranch size={11} aria-hidden="true" />{ready.project.git.branch}{ready.project.git.dirty ? "*" : ""}</span>}
              <span className={`workspace-state${running ? " running" : ""}`}>{workspaceState}</span>
            </>
          )}
        </div>
        <span className="spacer" />
        {ready && (
          <div className="hact header-actions">
            <Button
              variant="ghost"
              size="icon"
              className="header-action"
              aria-label="Review pending changes"
              title="Review pending changes"
              disabled={pendingApprovals.length + pendingDiffs.length === 0}
              onClick={() => scrollToReview(pendingApprovals.length > 0 ? "approval" : "diff")}
            >
              <Files size={14} />
              {pendingApprovals.length + pendingDiffs.length > 0 && <span className="header-badge">{pendingApprovals.length + pendingDiffs.length}</span>}
            </Button>
            <Button variant="ghost" size="icon" className="header-action" aria-label="Open sessions" title={IS_MAC ? "Open sessions (⌘K)" : "Open sessions (Ctrl K)"} onClick={() => setPalOpen(true)}>
              <LayoutGrid size={14} />
            </Button>
            <Button variant="ghost" size="icon" className="header-action" aria-label="Settings" title={IS_MAC ? "Settings (⌘,)" : "Settings (Ctrl ,)"} onClick={() => cmd("/settings")}>
              <Settings size={14} />
            </Button>
          </div>
        )}
      </header>

      {settingsOpen && ready && (
        <DesktopDialog title="Settings" className="settings-window-dialog" chromeless modeless draggable returnFocusRef={taRef}
          onClose={() => setSettingsOpen(false)}>
          <SettingsWindow
            ready={ready}
            modelOptions={modelOpts}
            planMode={planMode}
            theme={theme}
            artworkActive={artSrc != null}
            artPiece={artPiece}
            artDir={artDir}
            artPieces={ART_PIECES}
            customArtworkSrc={!artPiece && artDir ? artSrc : null}
            update={update}
            onClose={() => setSettingsOpen(false)}
            sendCommand={sendCommand}
            onCommand={cmd}
            onPermissionChange={changePermission}
            onThemeChange={setTheme}
            onSelectArtwork={selectArtwork}
            onClearArtwork={clearArtwork}
            onChooseArtworkFolder={chooseArtworkFolder}
            onOpenSetup={openProviderSetup}
            onRelaunch={() => void relaunch()}
          />
        </DesktopDialog>
      )}
      {docView && (
        <DesktopDialog title={docView.title} className="doc-card" returnFocusRef={taRef}
          onClose={() => setDocView(null)}>
          <Md className="doc-body text" text={docView.text} />
        </DesktopDialog>
      )}
      {setupOpen && !docView && (
        <SetupSheet
          ready={ready}
          projectPath={projectPath}
          provider={setupProvider}
          apiKey={setupKey}
          baseUrl={setupBase}
          busy={setupBusy}
          error={setupError}
          connected={setupConnected}
          onProviderChange={(provider) => { setSetupProvider(provider); setSetupError(null); setSetupConnected(false); }}
          onApiKeyChange={(key) => { setSetupKey(key); setSetupError(null); setSetupConnected(false); }}
          onBaseUrlChange={setSetupBase}
          onValidate={submitSetupKey}
          onDemo={() => { setSetupBusy(true); setSetupError(null); void send(setupConnection("mock")); }}
          onChooseProject={openProject}
          onClose={() => setSetupOpen(false)}
          returnFocusRef={taRef}
        />
      )}
      <div className="workspace-body">
        <div className="center-pane">
        <AgentConversation
          ready={ready}
          bootGone={bootGone}
            items={items}
          approvals={approvals}
          diffs={diffs}
          running={running}
          status={status}
          tokRate={tokRate}
          scrollRef={scrollRef}
          onScroll={onTranscriptScroll}
          onCmd={cmd}
        />



      {menu && (
        <div className="menu-card">
          <div className="card-title">{menu.title}</div>
          <div className="menu-opts">
            {menu.options.map((o, i) => (
              <button
                key={i}
                className={`menu-opt${i === menu.current ? " cur" : ""}`}
                disabled={menu.answered !== undefined}
                onClick={() => pickMenu(i)}
              >
                <span className="menu-label">{o.label}</span>
                {o.desc && <span className="menu-desc">{o.desc}</span>}
              </button>
            ))}
          </div>
          <div className="btns">
            <button className="btn deny" onClick={() => pickMenu(-1)}>Cancel</button>
          </div>
        </div>
      )}
      {promptReq && (
        <div className="menu-card">
          <div className="card-title">{promptReq.title}</div>
          <div className="prompt-row">
            <input
              autoFocus
              type={promptReq.secret ? "password" : "text"}
              value={promptVal}
              onChange={(e) => setPromptVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitPrompt();
                else if (e.key === "Escape") {
                  setPromptReq(null);
                  void send({ type: "prompt_submit", id: promptReq.id, text: "" });
                }
              }}
            />
            <button className="btn allow" onClick={submitPrompt}>OK</button>
          </div>
        </div>
      )}
      <AgentComposer
        ready={ready}
        input={input}
        setInput={setInput}
        chatMode={chatMode}
        planMode={planMode}
        setPlanMode={setPlanMode}
        running={running}
        palette={palette}
        files={files}
        cmdSel={cmdSel}
        setCmdSel={setCmdSel}
        submit={submit}
        submitAction={submitAction}
        submitLabel={submitLabel}
        completeMention={completeMention}
        clearSuggestions={() => setFileSugs({ id: -1, items: [] })}
        queue={queue}
        setQueue={setQueue}
        workers={wtasks}
        startParallel={startParallel}
        stopWorker={stopWorker}
        resolveWorker={resolveWorker}
        openProject={openProject}
        cancelRun={() => void send({ type: "cancel" })}
        taRef={taRef}
        composerRef={composerRef}
        suggestionsRef={suggestionsRef}
      />
        </div>
        <ReviewPane
          approvals={approvals}
          diffs={diffs}
          onAnswer={answer}
          onDecideDiff={decideDiff}
        />
      </div>
      </div>
    </div>
  );
}
