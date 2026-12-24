import {
  AtSign,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileDiff,
  GitBranch,
  Hammer,
  ListTodo,
  Lock,
  Search,
  Server,
  Undo2,
  Wrench,
} from "lucide-react";
import { DownloadButtons, LicenseGate, LICENSING_ENABLED } from "./components/download";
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
  kind: "workspace" | "review";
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
        sizes={kind === "workspace"
          ? "(max-width: 760px) 760px, (max-width: 1322px) calc(100vw - 42px), 1280px"
          : "(max-width: 760px) 760px, (max-width: 1262px) calc(100vw - 42px), 1220px"}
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

const LOOP_STAGES = [
  {
    icon: Search,
    step: "01",
    title: "Investigate",
    copy: "Reads the relevant files, tests, project instructions, and durable project memory before editing.",
  },
  {
    icon: ClipboardList,
    step: "02",
    title: "Plan",
    copy: "Non-trivial work starts as an explicit plan you can approve, reject, or redirect.",
  },
  {
    icon: Wrench,
    step: "03",
    title: "Execute",
    copy: "Uses project-scoped file, shell, git, search, browser, and custom tools with permission checks.",
  },
  {
    icon: CheckCircle2,
    step: "04",
    title: "Verify",
    copy: "Runs the project’s own test or build command and feeds failures back for repair.",
  },
  {
    icon: FileDiff,
    step: "05",
    title: "Review",
    copy: "When files change, a fresh review pass inspects the resulting diff before the final decision returns to you.",
  },
] as const;

const WORKFLOW = [
  {
    icon: ListTodo,
    title: "Queue without losing intent",
    copy: "Type the next task while the agent is still working, steer an active run, or interrupt it cleanly.",
  },
  {
    icon: GitBranch,
    title: "Run worktrees in parallel",
    copy: "In git projects, send independent tasks into isolated worktrees, then merge or discard their patches when they finish.",
  },
  {
    icon: AtSign,
    title: "Carry context forward",
    copy: "Use precise file and line mentions, resume sessions, compact long context, and keep durable project memory.",
  },
] as const;

const ADVANCED = [
  {
    icon: Cpu,
    title: "Model and effort control",
    copy: "Switch providers and model presets, choose reasoning effort, or use smart effort routing.",
  },
  {
    icon: Hammer,
    title: "Extensible tools",
    copy: "Add shell-backed project tools, use browser automation, and manage long-running background processes.",
  },
  {
    icon: Server,
    title: "Local automation API",
    copy: "A token-protected local HTTP and event-stream API exposes tasks, steering, approvals, projects, and sessions.",
  },
] as const;

function Hero({ dark }: { dark: boolean }) {
  return (
    <section className="landing-hero">
      <div className="landing-copy">
        <p className="landing-eyebrow">Native macOS workspace</p>
        <h1>Agentic coding, under your control.</h1>
        <p className="landing-lede">
          DxxpCode investigates, plans, edits, tests, and reviews real code changes in one calm desktop window—while permissions, checkpoints, and review keep the final decision with you.
        </p>
        <DownloadAction />
      </div>
      <ProductShot
        dark={dark}
        kind="workspace"
        eager
        alt="DxxpCode desktop workspace showing an agent-run verification, reviewable file changes, sessions, and composer"
      />
    </section>
  );
}

function AgentLoop() {
  return (
    <section className="landing-section agent-loop" aria-labelledby="loop-heading">
      <p className="section-eyebrow">Agent loop</p>
      <h2 id="loop-heading">Not just output. Verified work.</h2>
      <p className="section-copy">
        The product is the loop underneath the interface: context gathering, explicit planning, permissioned execution, verification, and review.
      </p>
      <div className="loop-strip">
        {LOOP_STAGES.map((item) => {
          const Icon = item.icon;
          return (
            <article className="loop-stage" key={item.title}>
              <div className="loop-topline">
                <span className="loop-index">{item.step}</span>
                <Icon size={16} />
              </div>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ReviewShowcase({ dark }: { dark: boolean }) {
  return (
    <section className="landing-section review-showcase" aria-labelledby="review-heading">
      <div className="review-copy">
        <p className="section-eyebrow">Focused review</p>
        <h2 id="review-heading">Inspect every change before it becomes yours.</h2>
        <p className="section-copy">
          Expand the inspector into a wide review surface with a changed-file list, structured hunks, word-level highlights, and one calm decision bar.
        </p>
      </div>
      <ProductShot
        dark={dark}
        kind="review"
        alt="DxxpCode focused review mode showing changed files, structured Swift diffs, word-level highlights, and approve or discard controls"
      />
    </section>
  );
}

function Control() {
  return (
    <section className="landing-section control-section" aria-labelledby="control-heading">
      <p className="section-eyebrow">Control</p>
      <h2 id="control-heading">Powerful, but bounded.</h2>
      <p className="section-copy">
        Every capability passes through a permission check. The agent works inside the current project, asks before risky actions, and can never approve restricted paths or secrets itself.
      </p>
      <div className="control-layout">
        <div className="permission-table" aria-label="Permission tiers">
          <div className="permission-row">
            <span className="tier safe">Safe</span>
            <div>
              <h3>Reads, searches, tests</h3>
              <p>Project inspection, ordinary file writes, status commands, and test or build commands execute directly.</p>
            </div>
          </div>
          <div className="permission-row">
            <span className="tier approval">Approval</span>
            <div>
              <h3>Risky or unknown actions ask first</h3>
              <p>Deletes, renames, package installs, commits, pushes, configuration writes, and unknown commands require consent.</p>
            </div>
          </div>
          <div className="permission-row">
            <span className="tier restricted">Restricted</span>
            <div>
              <h3>Secrets stay out of reach</h3>
              <p>Credential stores, SSH keys, environment files, certificates, and paths outside the project are always denied.</p>
            </div>
          </div>
        </div>
        <div className="control-card">
          <Lock size={17} />
          <h3>Local execution boundary</h3>
          <p>Filesystem tools resolve inside the project root. Commands run with a working-directory boundary, timeouts, captured output, and fail-closed classification.</p>
          <div className="control-facts" aria-label="Execution boundary details">
            <div><span>Filesystem access</span><strong>Project root</strong></div>
            <div><span>Unknown commands</span><strong>Approval required</strong></div>
            <div><span>Restricted paths</span><strong>Always denied</strong></div>
          </div>
          <div className="control-note">
            <Undo2 size={13} />
            <span>Git-aware checkpoints and undo give you a way back after agent file edits.</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function Workflow() {
  return (
    <section className="landing-section workflow-section" aria-labelledby="workflow-heading">
      <p className="section-eyebrow">Workflow</p>
      <h2 id="workflow-heading">Built for real development work.</h2>
      <div className="workflow-grid">
        {WORKFLOW.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title}>
              <div className="feature-icon"><Icon size={15} /></div>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
            </article>
          );
        })}
      </div>
      <div className="advanced-panel" aria-label="Advanced capabilities">
        {ADVANCED.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title}>
              <Icon size={16} />
              <div>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="landing-closing">
      <p className="landing-eyebrow">DxxpCode for macOS</p>
      <h2>A quieter way to direct agentic work.</h2>
      <p>Download the desktop app and keep planning, execution, verification, and review in one focused window.</p>
      <DownloadAction />
    </section>
  );
}

export function Landing({ dark }: { dark: boolean }) {
  return (
    <main className="landing-page">
      <Hero dark={dark} />
      <AgentLoop />
      <ReviewShowcase dark={dark} />
      <Control />
      <Workflow />
      <Closing />
    </main>
  );
}
