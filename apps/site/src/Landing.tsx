import { useState, type ComponentType } from "react";
import {
  AtSign,
  Check,
  ChevronRight,
  CircleDashed,
  FileDiff,
  GitBranch,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  SquareTerminal,
} from "lucide-react";
import { Logo } from "./components/Logo";

const WORKFLOW = [
  { id: "prompt", label: "Prompt" },
  { id: "plan", label: "Plan" },
  { id: "verify", label: "Verify" },
  { id: "review", label: "Review" },
] as const;

type WorkflowId = (typeof WORKFLOW)[number]["id"];

function cx(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(" ");
}

function TrafficLights() {
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
      <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
      <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
    </div>
  );
}

function RailItem({
  active,
  title,
  meta,
  status,
}: {
  active?: boolean;
  title: string;
  meta: string;
  status?: string;
}) {
  return (
    <div
      className={cx(
        "rounded-xl px-3 py-2.5",
        active ? "bg-white/[0.08] text-white" : "text-white/48",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-[12px] font-medium">{title}</p>
        {status && <span className="text-[10px] text-emerald-300">{status}</span>}
      </div>
      <p className="mt-1 truncate font-mono text-[10.5px] text-white/34">{meta}</p>
    </div>
  );
}

function SessionsRail() {
  return (
    <aside className="hidden w-[190px] shrink-0 flex-col border-r border-white/[0.08] bg-white/[0.025] lg:flex">
      <div className="border-b border-white/[0.08] p-3">
        <div className="flex h-8 items-center rounded-lg bg-white/[0.05] px-3 text-[11.5px] text-white/38">
          Search sessions
        </div>
      </div>
      <div className="flex-1 space-y-1 overflow-hidden p-2">
        <RailItem active title="Fix auth expiry" meta="dxxpcode · feat/auth-expiry" status="Working" />
        <RailItem title="Review settings copy" meta="site · main" />
        <RailItem title="Tidy worker retries" meta="agent-rs · worker-retries" />
        <RailItem title="Update release notes" meta="dxxpcode · v0.2.5" />
      </div>
      <div className="border-t border-white/[0.08] p-3 text-[11px] text-white/38">
        <div className="flex items-center justify-between">
          <span>Working</span>
          <span className="font-mono text-white/60">1</span>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span>Settled</span>
          <span className="font-mono text-white/60">18</span>
        </div>
      </div>
    </aside>
  );
}

function ToolLine({
  done,
  children,
  meta,
}: {
  done?: boolean;
  children: React.ReactNode;
  meta?: string;
}) {
  return (
    <div className="flex items-center gap-2.5 text-[12px]">
      {done ? (
        <Check className="h-3.5 w-3.5 text-emerald-300" strokeWidth={2} />
      ) : (
        <CircleDashed className="h-3.5 w-3.5 text-white/34" strokeWidth={1.8} />
      )}
      <span className="text-white/72">{children}</span>
      {meta && <span className="ml-auto font-mono text-[10.5px] text-white/34">{meta}</span>}
    </div>
  );
}

function PromptScene() {
  return (
    <>
      <div className="ml-auto max-w-[430px] rounded-2xl bg-white/[0.11] px-4 py-3 text-[13px] leading-6 text-white/92">
        Fix the failing authentication tests. Keep the change small.
      </div>
      <div className="mt-7 max-w-[470px]">
        <p className="text-[13px] leading-6 text-white/78">
          I’ll inspect the session handling and the failing auth tests, then keep the patch scoped to the expiry path.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full border border-white/[0.09] bg-white/[0.045] px-2.5 py-1 font-mono text-[10.5px] text-white/52">
            @src/auth/session.ts
          </span>
          <span className="rounded-full border border-white/[0.09] bg-white/[0.045] px-2.5 py-1 font-mono text-[10.5px] text-white/52">
            @tests/auth.test.ts
          </span>
        </div>
      </div>
      <div className="mt-auto space-y-2.5 pt-8">
        <ToolLine done meta="48 lines">Read src/auth/session.ts</ToolLine>
        <ToolLine done meta="3 failures">Ran authentication tests</ToolLine>
        <ToolLine meta="now">Comparing expiry paths</ToolLine>
      </div>
    </>
  );
}

function PlanScene() {
  const steps = [
    "Refresh session expiry validation",
    "Cover expired-token behavior with regression tests",
    "Run the authentication suite before finishing",
  ];
  return (
    <>
      <div className="max-w-[500px] rounded-2xl border border-white/[0.09] bg-white/[0.045] p-4">
        <div className="flex items-center justify-between gap-4">
          <p className="text-[13px] font-medium text-white/88">Plan</p>
          <span className="rounded-full bg-amber-300/10 px-2 py-0.5 text-[10.5px] text-amber-200">
            approval required
          </span>
        </div>
        <ol className="mt-4 space-y-3">
          {steps.map((step, index) => (
            <li key={step} className="flex gap-3 text-[12.5px] leading-5 text-white/70">
              <span className="font-mono text-[10.5px] text-white/32">{String(index + 1).padStart(2, "0")}</span>
              {step}
            </li>
          ))}
        </ol>
        <div className="mt-5 flex gap-2 border-t border-white/[0.08] pt-4">
          <span className="rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-black">Allow</span>
          <span className="rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] text-white/70">Always</span>
          <span className="rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] text-white/70">Deny</span>
        </div>
      </div>
      <p className="mt-5 max-w-[440px] text-[12.5px] leading-6 text-white/54">
        Nothing writes until the plan is approved. Restricted paths and secrets stay denied.
      </p>
    </>
  );
}

function VerifyScene() {
  return (
    <>
      <div className="max-w-[520px] space-y-2.5">
        <ToolLine done meta="+31 −4">Edited src/auth/session.ts</ToolLine>
        <ToolLine done meta="+42 −0">Edited tests/auth.test.ts</ToolLine>
        <ToolLine done meta="1.8s">Running npm test -- auth</ToolLine>
      </div>
      <div className="mt-6 overflow-hidden rounded-xl border border-white/[0.08] bg-black/30 font-mono text-[11.5px] leading-6">
        <div className="border-b border-white/[0.08] px-3 py-2 text-white/38">verification</div>
        <div className="space-y-1 px-3 py-3">
          <p className="text-white/48">✓ auth/session.test.ts <span className="text-white/28">18 tests</span></p>
          <p className="text-white/48">✓ auth/expiry.test.ts <span className="text-white/28">11 tests</span></p>
          <p className="text-emerald-300">29 passed · 0 failed</p>
        </div>
      </div>
      <p className="mt-5 max-w-[440px] text-[12.5px] leading-6 text-white/54">
        Failure output returns to the agent, so breakage is repaired before the task is marked done.
      </p>
    </>
  );
}

function ReviewScene() {
  return (
    <>
      <div className="max-w-[520px] rounded-2xl border border-white/[0.09] bg-white/[0.04] p-4">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-white/88">Blind review</p>
          <span className="rounded-full bg-emerald-300/10 px-2 py-0.5 text-[10.5px] text-emerald-200">clean</span>
        </div>
        <p className="mt-3 text-[12.5px] leading-6 text-white/58">
          A fresh model context reviews only the diff and touched files — not the reasoning that produced them.
        </p>
      </div>
      <div className="mt-5 space-y-2.5">
        <ToolLine done meta="2 files">Changed authentication expiry handling</ToolLine>
        <ToolLine done meta="29 passed">Verification already green</ToolLine>
        <ToolLine done meta="/undo">Checkpoint retained</ToolLine>
      </div>
    </>
  );
}

function ReviewPane() {
  const files = [
    ["src/auth/session.ts", "+31", "−4"],
    ["tests/auth.test.ts", "+42", "−0"],
    ["docs/sessions.md", "+6", "−1"],
  ];
  return (
    <aside className="hidden w-[280px] shrink-0 flex-col border-l border-white/[0.08] bg-white/[0.025] xl:flex">
      <div className="border-b border-white/[0.08] px-4 py-3">
        <div className="flex items-center justify-between">
          <p className="text-[12px] font-medium text-white/78">Review</p>
          <span className="font-mono text-[10.5px] text-white/36">vs main</span>
        </div>
        <p className="mt-1 font-mono text-[10.5px] text-white/40">feat/auth-expiry</p>
      </div>
      <div className="flex-1 space-y-1 overflow-hidden p-3">
        {files.map(([file, add, del]) => (
          <div key={file} className="rounded-xl px-3 py-2.5 hover:bg-white/[0.04]">
            <div className="flex items-center gap-2">
              <FileDiff className="h-3.5 w-3.5 text-white/35" strokeWidth={1.7} />
              <p className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-white/66">{file}</p>
            </div>
            <p className="mt-1.5 pl-5 font-mono text-[10px]">
              <span className="text-emerald-300">{add}</span>
              <span className="text-white/24"> · </span>
              <span className="text-red-300">{del}</span>
            </p>
          </div>
        ))}
      </div>
      <div className="border-t border-white/[0.08] p-3">
        <div className="rounded-xl bg-white/[0.05] p-3">
          <div className="flex items-center gap-2 text-[11px] text-white/70">
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
            Checkpoint kept
          </div>
          <p className="mt-1.5 text-[10.5px] leading-4 text-white/38">Restore the last mutation with /undo.</p>
        </div>
      </div>
    </aside>
  );
}

function ProductFrame() {
  const [active, setActive] = useState<WorkflowId>("prompt");

  return (
    <div className="mx-auto mt-12 max-w-6xl">
      <div className="flex justify-center px-4">
        <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-card p-1 shadow-sm">
          {WORKFLOW.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActive(item.id)}
              aria-pressed={active === item.id}
              className={cx(
                "whitespace-nowrap rounded-full px-4 py-2 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground",
                active === item.id
                  ? "bg-foreground font-medium text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-5 px-3 sm:px-6">
        <div className="aura-dots pointer-events-none absolute inset-x-8 -bottom-10 top-16 opacity-70" aria-hidden="true" />
        <div className="relative overflow-hidden rounded-[24px] border border-black/10 bg-[#050505] text-white shadow-[0_30px_90px_rgba(0,0,0,0.18)] dark:border-white/10">
          <div className="flex h-11 items-center gap-3 border-b border-white/[0.08] px-4">
            <TrafficLights />
            <div className="flex items-center gap-2 text-white/72">
              <Logo className="h-3 w-auto" />
              <span className="text-[12px] font-medium">DxxpCode</span>
            </div>
            <div className="ml-auto hidden items-center gap-2 font-mono text-[10.5px] text-white/36 sm:flex">
              <GitBranch className="h-3.5 w-3.5" strokeWidth={1.7} />
              feat/auth-expiry
            </div>
          </div>
          <div className="flex min-h-[520px]">
            <SessionsRail />
            <main className="flex min-w-0 flex-1 flex-col p-5 sm:p-7">
              <div className="mb-5 flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div>
                  <p className="text-[13px] font-medium text-white/86">Fix auth expiry</p>
                  <p className="mt-1 text-[11px] text-white/38">dxxpcode · approval mode: ask</p>
                </div>
                <span className="rounded-full bg-emerald-300/10 px-2.5 py-1 text-[10.5px] text-emerald-200">
                  checkpointed
                </span>
              </div>
              <div key={active} className="animate-scene-in flex min-h-0 flex-1 flex-col">
                {active === "prompt" && <PromptScene />}
                {active === "plan" && <PlanScene />}
                {active === "verify" && <VerifyScene />}
                {active === "review" && <ReviewScene />}
              </div>
              <div className="mt-6 flex h-11 items-center rounded-full border border-white/[0.09] bg-white/[0.045] px-4 text-[12px] text-white/34">
                Ask anything. @ files, / commands
                <span className="ml-auto font-mono text-[10.5px] text-white/38">Sonnet · high</span>
              </div>
            </main>
            <ReviewPane />
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHeading({
  title,
  lead,
  rest,
  center,
}: {
  title: string;
  lead: string;
  rest?: string;
  center?: boolean;
}) {
  return (
    <div className={cx("max-w-2xl", center && "mx-auto text-center")}>
      <h2 className="text-balance text-[36px] font-medium leading-[1.02] tracking-[-0.045em] sm:text-[52px]">
        {title}
      </h2>
      <p className="mt-5 text-[16px] font-medium leading-7 text-foreground">{lead}</p>
      {rest && <p className="mt-1 text-[16px] leading-7 text-muted-foreground">{rest}</p>}
    </div>
  );
}

function ApprovalDemo() {
  return (
    <div className="relative">
      <div className="aura-dots pointer-events-none absolute -inset-8 opacity-50" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[22px] border border-border bg-card shadow-[0_20px_70px_rgba(0,0,0,0.08)]">
        <div className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between">
            <p className="text-[14px] font-medium">Approve before anything changes</p>
            <ShieldCheck className="h-4 w-4 text-muted-foreground" strokeWidth={1.7} />
          </div>
          <p className="mt-1 text-[12.5px] text-muted-foreground">Plan first · project root only</p>
        </div>
        <div className="space-y-4 p-5">
          {[
            "Read authentication flow",
            "Edit session expiry validation",
            "Run auth tests",
          ].map((step, index) => (
            <div key={step} className="flex items-center gap-3 text-[13px]">
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-border font-mono text-[10px] text-muted-foreground">
                {index + 1}
              </span>
              {step}
            </div>
          ))}
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <span className="rounded-full bg-foreground px-3.5 py-1.5 text-[12px] font-medium text-background">Allow</span>
            <span className="rounded-full border border-border px-3.5 py-1.5 text-[12px] text-muted-foreground">Always</span>
            <span className="rounded-full border border-border px-3.5 py-1.5 text-[12px] text-muted-foreground">Deny</span>
          </div>
        </div>
        <div className="border-t border-border bg-muted/50 p-5">
          <div className="rounded-xl border border-border bg-background p-4 font-mono text-[11.5px] leading-6">
            <p className="text-muted-foreground">src/auth/session.ts</p>
            <p className="text-red-600 dark:text-red-400">− expireAfter=infinity</p>
            <p className="text-emerald-600 dark:text-emerald-400">+ expireAfter=session.maxAge</p>
            <p className="mt-2 text-muted-foreground">checkpoint 18 · /undo available</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReliabilityLoop() {
  const items = [
    ["Plan", "approve the approach"],
    ["Execute", "write inside the project"],
    ["Verify", "run project tests"],
    ["Review", "inspect the final diff"],
    ["Done", "keep a checkpoint"],
  ];
  return (
    <div className="mt-14 overflow-hidden rounded-[24px] border border-border bg-card">
      <ol className="grid divide-y divide-border md:grid-cols-5 md:divide-x md:divide-y-0">
        {items.map(([title, body], index) => (
          <li key={title} className="p-5 sm:p-6">
            <p className="font-mono text-[11px] text-muted-foreground">{String(index + 1).padStart(2, "0")}</p>
            <h3 className="mt-5 text-[15px] font-medium">{title}</h3>
            <p className="mt-2 text-[13px] leading-6 text-muted-foreground">{body}</p>
          </li>
        ))}
      </ol>
      <div className="grid border-t border-border md:grid-cols-3">
        {[
          ["Stalls", "watchdogs, timeouts, and retries keep the task moving"],
          ["Failed edits", "closest-region feedback helps the agent correct once"],
          ["Wrong direction", "approval prompts and /undo keep recovery local"],
        ].map(([title, body]) => (
          <div key={title} className="border-border p-5 md:border-l md:first:border-l-0">
            <p className="text-[13px] font-medium">{title}</p>
            <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">{body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function WorkerCard({
  title,
  meta,
  state,
  active,
}: {
  title: string;
  meta: string;
  state: string;
  active?: boolean;
}) {
  return (
    <div className={cx("rounded-2xl border p-4", active ? "border-foreground/25 bg-card" : "border-border bg-card/70")}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13.5px] font-medium">{title}</p>
        <span className={cx("text-[11px]", active ? "text-foreground" : "text-muted-foreground")}>{state}</span>
      </div>
      <p className="mt-2 font-mono text-[11px] text-muted-foreground">{meta}</p>
    </div>
  );
}

function ParallelDemo() {
  return (
    <div className="relative">
      <div className="aura-dots pointer-events-none absolute -inset-8 opacity-50" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[22px] border border-border bg-muted/45 p-4 shadow-[0_20px_70px_rgba(0,0,0,0.07)]">
        <div className="mb-4 flex items-center justify-between px-1">
          <div>
            <p className="text-[14px] font-medium">Three tasks, three worktrees</p>
            <p className="mt-1 text-[12px] text-muted-foreground">merge back only what you approve</p>
          </div>
          <GitBranch className="h-4 w-4 text-muted-foreground" strokeWidth={1.7} />
        </div>
        <div className="space-y-3">
          <WorkerCard active title="Fix auth expiry" meta="worktree/auth-expiry · tests running" state="Working" />
          <WorkerCard title="Review settings copy" meta="worktree/settings-copy · patch ready" state="Review" />
          <WorkerCard title="Update release notes" meta="worktree/release-notes · queued prompt" state="Queued" />
        </div>
        <div className="mt-4 rounded-2xl border border-border bg-background p-4">
          <div className="flex items-center gap-2 text-[12.5px] font-medium">
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.8} />
            Merge patch back to main checkout
          </div>
          <p className="mt-2 text-[12.5px] leading-6 text-muted-foreground">
            Isolated workers keep parallel edits apart; finished patches can be merged or discarded.
          </p>
        </div>
      </div>
    </div>
  );
}

function ContextStrip() {
  const items = [
    {
      icon: AtSign,
      title: "@mentions",
      body: "Attach files, line ranges, and directories inline.",
    },
    {
      icon: SquareTerminal,
      title: "Slash commands",
      body: "Resume, undo, change model, and inspect settings without leaving the composer.",
    },
    {
      icon: LockKeyhole,
      title: "Local state",
      body: "Sessions, checkpoints, and project instructions stay under your control.",
    },
  ];
  return (
    <div className="mx-auto mt-24 grid max-w-5xl gap-px overflow-hidden rounded-[24px] border border-border bg-border md:grid-cols-3">
      {items.map((item) => (
        <div key={item.title} className="bg-card p-6">
          <item.icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.6} />
          <h3 className="mt-5 text-[15px] font-medium">{item.title}</h3>
          <p className="mt-2 text-[13.5px] leading-6 text-muted-foreground">{item.body}</p>
        </div>
      ))}
    </div>
  );
}

function FooterLinks() {
  const links = [
    ["/docs", "Docs"],
    ["/changelog", "Changelog"],
    ["https://github.com/dxxpcode/dxxpcode", "GitHub"],
  ];
  return (
    <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[13px] text-muted-foreground">
      {links.map(([href, label]) => (
        <a key={href} href={href} className="transition-colors hover:text-foreground">
          {label}
        </a>
      ))}
    </nav>
  );
}

export default function Landing({ DownloadButtons }: { DownloadButtons: ComponentType }) {
  return (
    <main className="overflow-hidden bg-background">
      <section className="relative px-6 pb-24 pt-20 text-center sm:pt-24">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-muted/60 to-transparent" />
        <div className="relative mx-auto max-w-5xl">
          <h1 className="text-balance text-[clamp(3.4rem,8vw,7.6rem)] font-medium leading-[0.94] tracking-[-0.065em]">
            The coding agent that shows its work
          </h1>
          <p className="mx-auto mt-7 max-w-2xl text-balance text-[17px] leading-8 text-foreground sm:text-[19px]">
            DxxpCode plans before it writes, verifies what it changes, and keeps checkpoints for undo.
          </p>
          <p className="mx-auto mt-1 max-w-2xl text-balance text-[15px] leading-7 text-muted-foreground sm:text-[16px]">
            One focused desktop app. No terminal setup required.
          </p>
          <div id="download" className="mt-9 scroll-mt-24">
            <DownloadButtons />
          </div>
        </div>
        <ProductFrame />
      </section>

      <section className="border-t border-border px-6 py-24 sm:py-32">
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[0.9fr_1.1fr]">
          <SectionHeading
            title="Every change stays yours"
            lead="DxxpCode asks before writes, commands, and git mutations."
            rest="Checkpoints snapshot each mutation, so /undo can restore the last change when you want to step back."
          />
          <ApprovalDemo />
        </div>
      </section>

      <section className="border-t border-border px-6 py-24 sm:py-32">
        <div className="mx-auto max-w-6xl">
          <SectionHeading
            center
            title="Built to finish the task"
            lead="The agent does not stop at the first edit."
            rest="It runs the project’s checks, feeds failures back into context, and reviews the final diff before reporting done."
          />
          <ReliabilityLoop />
        </div>
      </section>

      <section className="border-t border-border px-6 py-24 sm:py-32">
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="order-2 lg:order-1">
            <ParallelDemo />
          </div>
          <div className="order-1 lg:order-2">
            <SectionHeading
              title="Parallel work, without the chaos"
              lead="Queued prompts can run side-by-side in isolated git worktrees."
              rest="Steer the active task while background workers finish their own patches, then merge or discard each result deliberately."
            />
          </div>
        </div>
        <ContextStrip />
      </section>

      <section className="border-t border-border px-6 pb-10 pt-24 text-center sm:pt-32">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-balance text-[42px] font-medium leading-[1] tracking-[-0.05em] sm:text-[64px]">
            Plan, verify, and undo — on your desktop
          </h2>
          <div className="mt-9">
            <DownloadButtons />
          </div>
        </div>
        <div className="mx-auto mt-24 max-w-6xl">
          <FooterLinks />
          <div className="dot-text mt-12 select-none whitespace-nowrap text-center text-[clamp(4rem,15vw,13rem)] font-semibold leading-none tracking-[-0.08em]" aria-hidden="true">
            DxxpCode
          </div>
        </div>
      </section>
    </main>
  );
}
