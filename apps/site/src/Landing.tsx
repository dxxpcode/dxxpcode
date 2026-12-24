import type { ReactNode } from "react";
import {
  AtSign,
  CheckCircle2,
  Cpu,
  FileDiff,
  GitBranch,
  Hammer,
  ListTodo,
  Lock,
  Monitor,
  Server,
  Terminal,
  Undo2,
} from "lucide-react";
import { DownloadButtons, LicenseGate, LICENSING_ENABLED } from "./components/download";
import { Logo } from "./components/Logo";
import "./landing.css";

function DownloadAction() {
  return LICENSING_ENABLED ? (
    <LicenseGate>
      <DownloadButtons />
    </LicenseGate>
  ) : (
    <DownloadButtons />
  );
}

function ProductShot({
  dark,
  kind,
  alt,
  eager = false,
}: {
  dark: boolean;
  kind: "workspace" | "loop" | "review";
  alt: string;
  eager?: boolean;
}) {
  const theme = dark ? "dark" : "light";
  const base = `/product/${kind}-${theme}`;
  return (
    <div className={`product-shot ${kind}-shot`}>
      <img
        src={`${base}-2560.webp`}
        srcSet={`${base}-1280.webp 1280w, ${base}-2560.webp 2560w, ${base}.webp 3200w`}
        sizes={kind === "review"
          ? "(max-width: 760px) 760px, (max-width: 1240px) calc(100vw - 44px), 1040px"
          : "(max-width: 760px) 760px, (max-width: 1200px) calc(100vw - 44px), 1120px"}
        width="3200"
        height="2000"
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
      />
    </div>
  );
}

const LOOP_STEPS = [
  ["01", "Investigate", "Read files, tests, instructions, and project memory."],
  ["02", "Plan", "Approve, reject, or redirect explicit steps."],
  ["03", "Execute", "Use scoped file, shell, git, browser, and custom tools."],
  ["04", "Verify", "Run the project’s tests or build and repair failures."],
  ["05", "Review", "Inspect the resulting diff before it becomes yours."],
] as const;

const SURFACES = [
  {
    icon: Monitor,
    title: "Desktop app",
    visual: "desktop",
    copy: "The primary macOS workspace for sessions, review, permissions, checkpoints, and parallel work.",
  },
  {
    icon: Terminal,
    title: "Terminal CLI",
    visual: "terminal",
    copy: "The same local agent engine remains available where shell-native work already happens.",
  },
  {
    icon: Server,
    title: "Local automation API",
    visual: "api",
    copy: "A token-protected local HTTP and event-stream API exposes tasks, steering, approvals, projects, and sessions.",
  },
] as const;

const CAPABILITIES = [
  { icon: Cpu, label: "Model and effort control" },
  { icon: Hammer, label: "Custom project tools" },
  { icon: AtSign, label: "File and line mentions" },
  { icon: CheckCircle2, label: "Browser and background processes" },
] as const;

function Hero({ dark }: { dark: boolean }) {
  return (
    <section className="landing-hero">
      <div className="hero-aura hero-aura-one" aria-hidden="true" />
      <div className="hero-aura hero-aura-two" aria-hidden="true" />
      <div className="hero-copy">
        <div className="hero-mark" aria-hidden="true">
          <Logo className="hero-logo" />
        </div>
        <h1>Agentic coding, under your control.</h1>
        <p>
          DxxpCode investigates, plans, verifies, and reviews real code changes in one calm macOS workspace.
        </p>
        <DownloadAction />
      </div>
      <div className="hero-product">
        <ProductShot
          dark={dark}
          kind="workspace"
          eager
          alt="DxxpCode desktop workspace showing an agent-run verification, reviewable file changes, sessions, and composer"
        />
      </div>
    </section>
  );
}

function Story({
  reverse = false,
  title,
  copy,
  children,
  media,
}: {
  reverse?: boolean;
  title: string;
  copy: string;
  children?: ReactNode;
  media: ReactNode;
}) {
  return (
    <article className={`feature-story${reverse ? " reverse" : ""}`}>
      <div className="story-copy">
        <h3>{title}</h3>
        <p>{copy}</p>
        {children}
      </div>
      <div className="story-media">{media}</div>
    </article>
  );
}

function PermissionVisual() {
  return (
    <div className="permission-visual" aria-label="Permission tiers">
      <div className="permission-row">
        <span className="tier safe">Safe</span>
        <div>
          <strong>Reads, searches, tests</strong>
          <span>Project inspection, ordinary file writes, and test or build commands execute directly.</span>
        </div>
      </div>
      <div className="permission-row">
        <span className="tier approval">Approval</span>
        <div>
          <strong>Risky or unknown actions ask first</strong>
          <span>Deletes, renames, installs, commits, pushes, configuration writes, and unknown commands require consent.</span>
        </div>
      </div>
      <div className="permission-row">
        <span className="tier restricted">Restricted</span>
        <div>
          <strong>Secrets stay out of reach</strong>
          <span>Credential stores, SSH keys, environment files, certificates, and paths outside the project are always denied.</span>
        </div>
      </div>
      <div className="permission-footnote">
        <Lock size={13} />
        <span>Project-root boundary · fail-closed commands · protected files</span>
      </div>
    </div>
  );
}



function ParallelVisual() {
  return (
    <div className="parallel-visual" aria-label="Parallel worktree illustration">
      <div className="parallel-header">
        <GitBranch size={14} />
        <span>fix/nested-export-paths</span>
        <strong>3 worktrees</strong>
      </div>
      <div className="worker-card active">
        <span className="worker-status" />
        <div>
          <strong>Repair nested export paths</strong>
          <span>Verification passed · ready to merge</span>
        </div>
        <em>Merge</em>
      </div>
      <div className="worker-card">
        <span className="worker-status running" />
        <div>
          <strong>Add local search indexing</strong>
          <span>Running tests in isolated worktree</span>
        </div>
        <em>Running</em>
      </div>
      <div className="worker-card muted">
        <ListTodo size={14} />
        <div>
          <strong>Review sync conflict handling</strong>
          <span>Queued without losing intent</span>
        </div>
        <em>Queued</em>
      </div>
      <div className="parallel-footnote">
        <Undo2 size={13} />
        <span>Steer active work, merge useful patches, or discard them cleanly.</span>
      </div>
    </div>
  );
}

function FeatureStories({ dark }: { dark: boolean }) {
  return (
    <section className="feature-stories" aria-labelledby="stories-heading">
      <div className="section-intro">
        <h2 id="stories-heading">The best way to direct agentic work.</h2>
        <p>DxxpCode is built around the loop underneath the interface: context, planning, execution, verification, and review.</p>
      </div>

      <Story
        title="Built to verify real engineering work."
        copy="Give the agent a real task. It reads the project, forms an explicit plan, edits with scoped tools, runs verification, and feeds failures back for repair."
        media={(
          <ProductShot
            dark={dark}
            kind="loop"
            alt="DxxpCode workspace showing a planned repair, failing test analysis, verification, checkpoints, and changed files"
          />
        )}
      >
        <ol className="loop-list">
          {LOOP_STEPS.map(([step, title, copy]) => (
            <li key={step}>
              <span>{step}</span>
              <div>
                <strong>{title}</strong>
                <small>{copy}</small>
              </div>
            </li>
          ))}
        </ol>
      </Story>

      <Story
        reverse
        title="Inspect every change before it becomes yours."
        copy="Focused review expands the inspector into a wide, readable surface with a changed-file list, structured hunks, word-level highlights, and one calm decision bar."
        media={(
          <ProductShot
            dark={dark}
            kind="review"
            alt="DxxpCode focused review mode showing changed files, structured Swift diffs, word-level highlights, and approve or discard controls"
          />
        )}
      >
        <div className="story-proof">
          <FileDiff size={15} />
          <span>Approve or discard file by file, with git-aware checkpoints and undo available after agent edits.</span>
        </div>
      </Story>

      <Story
        title="Powerful, but bounded."
        copy="Every capability passes through a permission check. The agent works inside the current project, asks before risky actions, and can never approve restricted paths or secrets itself."
        media={<PermissionVisual />}
      />

      <Story
        reverse
        title="Move several tasks forward at once."
        copy="Queue the next task while one is running, steer active work, and send independent changes into isolated git worktrees. Mentions, sessions, compaction, and durable project memory carry context forward."
        media={<ParallelVisual />}
      />
    </section>
  );
}

function Surfaces() {
  return (
    <section className="surfaces" aria-labelledby="surfaces-heading">
      <div className="section-intro">
        <h2 id="surfaces-heading">The same agent across your workflow.</h2>
        <p>Desktop-first, with the same local engine available to terminal and automation workflows.</p>
      </div>
      <div className="surface-grid">
        {SURFACES.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title}>
              <div className={`surface-art surface-art-${item.visual}`}>
                {item.visual === "desktop" && (
                  <div className="surface-window" aria-hidden="true">
                    <div className="surface-window-sidebar"><i /><i /><i /></div>
                    <div className="surface-window-main"><i /><i /><i /></div>
                  </div>
                )}
                {item.visual === "terminal" && (
                  <div className="surface-terminal" aria-hidden="true">
                    <span>$ dxxpcode</span>
                    <i />
                    <i />
                  </div>
                )}
                {item.visual === "api" && (
                  <div className="surface-api" aria-hidden="true">
                    <span><b>POST</b><i>/tasks</i></span>
                    <span><b>GET</b><i>/events</i></span>
                    <span><b>SSE</b><i>/stream</i></span>
                  </div>
                )}
                <Icon className="surface-icon" size={17} strokeWidth={1.7} />
              </div>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
            </article>
          );
        })}
      </div>
      <div className="capability-strip" aria-label="Advanced capabilities">
        {CAPABILITIES.map((item) => {
          const Icon = item.icon;
          return (
            <span key={item.label}>
              <Icon size={13} />
              {item.label}
            </span>
          );
        })}
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="landing-closing">
      <div className="closing-aura closing-aura-one" aria-hidden="true" />
      <div className="closing-aura closing-aura-two" aria-hidden="true" />
      <div className="closing-copy">
        <h2>Start building with control.</h2>
        <p>Download the desktop app and keep planning, execution, verification, and review in one focused window.</p>
        <DownloadAction />
      </div>
    </section>
  );
}

export function Landing({ dark }: { dark: boolean }) {
  return (
    <main className="landing-page">
      <Hero dark={dark} />
      <FeatureStories dark={dark} />
      <Surfaces />
      <Closing />
    </main>
  );
}
