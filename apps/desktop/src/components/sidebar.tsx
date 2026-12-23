import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown, ChevronRight, Copy, ExternalLink, Files, Folder, History, ListEnd, MoreHorizontal, PanelLeft, Pencil, Pin, Plus, RotateCcw, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { ScrollArea } from "./ui/scroll-area";
import { Logo } from "../transcript";
import type { ReadyInfo } from "../types";
import { clampRailWidth, COLLAPSED_RAIL_WIDTH, DEFAULT_RAIL_WIDTH, MIN_RAIL_WIDTH, sessionAge } from "../lib/sidebar-layout";

const IS_MAC = navigator.userAgent.includes("Macintosh");

export interface SidebarSession {
  id: string;
  title: string;
  desc: string;
  task?: string;
  files?: string[];
  status?: string;
  when?: string;
  pinned?: boolean;
}

export interface SidebarAttentionItem {
  id: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  detail: string;
  action: () => void;
}

export interface SidebarWorker {
  id: number;
  text: string;
  phase: "running" | "done" | "failed" | "merged" | "discarded";
  status: string;
  result?: string;
}

export interface SidebarSessionState {
  kind: string;
  label: string;
}

interface WorkspaceSidebarProps {
  ready: ReadyInfo;
  railOpen: boolean;
  displayedRailWidth: number;
  maxRailWidth: number;
  railDrag: MutableRefObject<{ x: number; width: number } | null>;
  setRailOpen: Dispatch<SetStateAction<boolean>>;
  setRailWidth: Dispatch<SetStateAction<number>>;
  setRailResizing: Dispatch<SetStateAction<boolean>>;
  setPalOpen: Dispatch<SetStateAction<boolean>>;
  projectExpanded: boolean;
  setProjectExpanded: Dispatch<SetStateAction<boolean>>;
  openProject: () => void;
  attentionItems: SidebarAttentionItem[];
  queue: string[];
  setQueue: Dispatch<SetStateAction<string[]>>;
  setInput: Dispatch<SetStateAction<string>>;
  taRef: RefObject<HTMLTextAreaElement | null>;
  wtasks: SidebarWorker[];
  stopWorker: (id: number) => void;
  resolveWorker: (id: number, merge: boolean) => void;
  railGroups: [string, SidebarSession[]][];
  sessions: SidebarSession[];
  sessionInfo: { id: string | null };
  sessionState: (session: SidebarSession, current: boolean) => SidebarSessionState;
  sessMenu: string | null;
  setSessMenu: Dispatch<SetStateAction<string | null>>;
  renamingSess: string | null;
  setRenamingSess: Dispatch<SetStateAction<string | null>>;
  setDocView: Dispatch<SetStateAction<{ title: string; text: string } | null>>;
  send: (command: object) => unknown;
  cmd: (name: string) => void;
  needsAttention: boolean;
}

export function WorkspaceSidebar(props: WorkspaceSidebarProps) {
  const {
    ready, railOpen, displayedRailWidth, maxRailWidth, railDrag, setRailOpen, setRailWidth,
    setRailResizing, setPalOpen, projectExpanded, setProjectExpanded, openProject,
    attentionItems, queue, setQueue, setInput, taRef, wtasks, stopWorker, resolveWorker,
    railGroups, sessions, sessionInfo, sessionState, sessMenu, setSessMenu, renamingSess,
    setRenamingSess, setDocView, send, cmd, needsAttention,
  } = props;

  return (
        <aside className={`rail${railOpen ? "" : " rail-collapsed"}`} id="sessions-sidebar" aria-label="Sessions" style={{ width: railOpen ? displayedRailWidth : COLLAPSED_RAIL_WIDTH }}>
          <div className="rail-brand" data-tauri-drag-region>
            <Logo className="logo-mark" />
            {railOpen && (
              <Button variant="ghost" size="icon" className="rail-toggle" aria-label="Collapse sidebar" title={IS_MAC ? "Collapse sidebar (⌘B)" : "Collapse sidebar (Ctrl B)"} onClick={() => setRailOpen(false)}>
                <PanelLeft size={15} />
              </Button>
            )}
          </div>
          <nav className="rail-head" aria-label="Session actions">
            <Button variant="ghost" className="rail-navrow rail-new" onClick={() => cmd("/new")}>
              <Plus size={15} />
              <span>New session</span>
            </Button>
            <Button variant="ghost" className="rail-search" onClick={() => setPalOpen(true)}>
              <Search size={14} />
              <span>Search</span>
              <kbd className="rail-shortcut">{IS_MAC ? "⌘K" : "Ctrl K"}</kbd>
            </Button>
          </nav>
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
            <div className="rail-workspace">
              <Button variant="ghost" className="rail-workspace-main" aria-expanded={projectExpanded} aria-controls="workspace-sessions" onClick={() => setProjectExpanded((v) => !v)}>
                <span className="rail-workspace-icon"><Folder size={15} /></span>
                <span className="rail-workspace-copy">
                  <span className="rail-workspace-title truncate">{ready.project.name}</span>
                  <span className="rail-workspace-meta truncate">
                    {ready.project.git ? `${ready.project.git.branch}${ready.project.git.dirty ? "*" : ""} · ` : ""}{sessions.length} session{sessions.length === 1 ? "" : "s"} · {ready.model}
                  </span>
                </span>
                {projectExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </Button>
              <Button variant="ghost" size="icon" className="rail-workspace-open" aria-label="Open a project" title="Open a project" onClick={openProject}>
                <ExternalLink size={13} />
              </Button>
            </div>
            {attentionItems.length > 0 && (
              <>
                <div className="rail-section-head rail-inbox-head">
                  <span>Attention</span>
                  <span className="rail-inbox-count">{attentionItems.length}</span>
                </div>
                <div className="rail-inbox">
                  {attentionItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button key={item.id} variant="ghost" className={`rail-inbox-item ${item.tone}`} onClick={item.action}>
                        <span className="rail-inbox-icon"><Icon size={14} /></span>
                        <span className="rail-inbox-copy">
                          <span className="rail-inbox-title">{item.title}</span>
                          <span className="rail-inbox-detail">{item.detail}</span>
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
                      <div className="pal-row rail-worker-row" title={w.text}>
                        <span className="truncate">{w.text}</span>
                        <span className={`rail-phase ${w.phase}`}>
                          {w.phase === "running" ? "running" : w.phase === "done" ? "done" : "failed"}
                        </span>
                      </div>
                      <div className="rail-menu">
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
            {railGroups.map(([label, group]) => (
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
            <Button variant="ghost" className="rail-navrow" onClick={() => cmd("/settings")}>
              <SlidersHorizontal size={15} />
              <span>Settings</span>
              <kbd className="rail-shortcut">{IS_MAC ? "⌘," : "Ctrl ,"}</kbd>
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
  );
}
