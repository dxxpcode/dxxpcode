import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ClipboardCheck,
  Eye,
  FileDiff,
  ListChecks,
  Moon,
  Sun,
  Terminal,
} from "lucide-react";
import { DownloadCount } from "./components/DownloadCount";
import { GitHubStars, REPO_URL } from "./components/GitHubStars";
import { Logo } from "./components/Logo";
import { PlatformIcon, type Platform } from "./components/PlatformIcon";
import { POSTS } from "./posts";

const VERSION = "0.2.5";
const RELEASE = `https://github.com/dxxpcode/DxxpCode-Terminal/releases/download/desktop-v${VERSION}`;
const DOWNLOADS: { os: Platform; url: string; build: string }[] = [
  { os: "macOS", url: `${RELEASE}/dxxpcode-desktop_${VERSION}_aarch64.dmg`, build: "Apple Silicon · .dmg" },
];

// Downloads are free by default. Set VITE_LICENSING_ENABLED=1 to restore the
// paid lifetime-license flow without deleting any of it.
export const LICENSING_ENABLED = ["1", "true"].includes(import.meta.env.VITE_LICENSING_ENABLED ?? "");

const quiet = "text-muted-foreground transition-colors hover:text-foreground";

function detect(): Platform | null {
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobi/i.test(ua)) return null;
  return "macOS";
}

export function DownloadButtons({ align = "center" }: { align?: "center" | "left" }) {
  const [os] = useState(detect);
  const primary = DOWNLOADS.find((d) => d.os === os);
  const alignment = align === "center" ? "items-center text-center" : "items-start text-left";
  const rowAlignment = align === "center" ? "justify-center" : "justify-start";

  if (!primary) {
    return (
      <div className={`flex flex-col gap-6 ${alignment}`}>
        <p className="text-[13px] text-muted-foreground">
          Available for{" "}
          {DOWNLOADS.map((d, i) => (
            <span key={d.os}>
              {i > 0 && (i === DOWNLOADS.length - 1 ? " and " : ", ")}
              <a href={d.url} className="text-foreground underline-offset-4 hover:underline">
                {d.os}
              </a>
            </span>
          ))}
        </p>
        <GitHubStars />
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${alignment}`}>
      <div className={`flex flex-wrap items-start gap-3 ${rowAlignment}`}>
        <div className="flex flex-col items-start">
          <a
            href={primary.url}
            className="inline-flex h-11 items-center gap-2.5 rounded-[2px] bg-foreground pl-5 pr-4 text-[14px] font-medium text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <PlatformIcon os={primary.os} className="h-4 w-4" />
            Download for {primary.os}
            <ArrowDown strokeWidth={1.5} className="h-4 w-4 opacity-60" />
          </a>
          <p className="mt-3 font-mono text-[11px] text-muted-foreground">
            {primary.build}
          </p>
        </div>
        <GitHubStars />
        <DownloadCount />
      </div>
      <p className="mt-6 text-[13px] text-muted-foreground">
        Available for macOS{" · "}
        {LICENSING_ENABLED && (
          <>
            <a href="/pricing" className={quiet}>
              Pricing →
            </a>
            {" · "}
          </>
        )}
        <a href="https://developers.dxxp.codes" className={quiet}>
          Developer API →
        </a>
      </p>
    </div>
  );
}

// Soft download gate: a valid dxxp-live-… key reveals the download buttons.
// Client-side only by design — it filters the honest, not the motivated.
function LicenseGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(
    () => sessionStorage.getItem("dxxp_download_unlocked") === "1",
  );
  const [key, setKey] = useState("");
  const [state, setState] = useState<"idle" | "checking" | "valid" | "invalid">("idle");
  const [price, setPrice] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    fetch("/api/pricing", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (typeof d?.active?.price_cents === "number") setPrice(d.active.price_cents);
        else if (d?.ended) setEnded(true);
      })
      .catch(() => {});
  }, []);

  if (unlocked) return <div className="animate-gate-in">{children}</div>;

  const submit = async () => {
    setState("checking");
    try {
      const res = await fetch(`/api/license?key=${encodeURIComponent(key.trim())}`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as { valid?: boolean } | null;
      if (res.ok && data?.valid) {
        setState("valid");
        sessionStorage.setItem("dxxp_download_unlocked", "1");
        setTimeout(() => setUnlocked(true), 350);
        return;
      }
    } catch {
      // fall through to invalid
    }
    setState("invalid");
  };

  const ready = key.trim().startsWith("dxxp-live-") && state !== "checking";
  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex h-11 w-[340px] max-w-full items-center rounded-[2px] border border-border transition-colors focus-within:border-foreground/40">
        <input
          value={key}
          onChange={(e) => {
            setKey(e.target.value);
            setState("idle");
          }}
          onKeyDown={(e) => e.key === "Enter" && ready && submit()}
          placeholder="dxxp-live-…"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent pl-4 font-mono text-[13px] placeholder:text-muted-foreground/50 focus:outline-none"
        />
        <span
          aria-live="polite"
          className="mx-2 flex h-4 w-4 shrink-0 items-center justify-center font-mono text-[13px]"
        >
          {state === "checking" ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border border-muted-foreground/50 border-t-foreground" />
          ) : state === "valid" ? (
            <span className="text-green-600 dark:text-green-500">✓</span>
          ) : state === "invalid" ? (
            <span className="text-destructive">×</span>
          ) : (
            <span className="text-muted-foreground/40">·</span>
          )}
        </span>
        <button
          onClick={submit}
          disabled={!ready}
          className="mr-1 flex h-9 items-center rounded-[2px] bg-foreground px-4 text-[13px] font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          Unlock
        </button>
      </div>
      <p className="font-mono text-[11.5px] text-muted-foreground/70">
        {state === "invalid" ? (
          <>
            not a key —{" "}
            <a href="/pricing" className={quiet}>
              get one →
            </a>
          </>
        ) : (
          <>
            {ended ? (
              <>sold out</>
            ) : (
              <>
                no key yet?{" "}
                <a href="/pricing" className={quiet}>
                  {price === null ? "lifetime →" : `$${price / 100} lifetime →`}
                </a>
              </>
            )}
          </>
        )}
      </p>
    </div>
  );
}

function LandingHeader({ dark, setDark }: { dark: boolean; setDark: (d: boolean | ((v: boolean) => boolean)) => void }) {
  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/88 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <a href="/" aria-label="DxxpCode" className="flex items-center">
          <Logo className="h-[17px] w-auto" />
        </a>
        <nav className="hidden items-center gap-7 text-[13px] text-muted-foreground md:flex">
          <a href="/docs" className="transition-colors hover:text-foreground">Docs</a>
          <a href="/changelog" className="transition-colors hover:text-foreground">Changelog</a>
          <a href="https://developers.dxxp.codes" className="transition-colors hover:text-foreground">Developers</a>
          <a href={REPO_URL} className="transition-colors hover:text-foreground">GitHub</a>
        </nav>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDark((d) => !d)}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {dark ? <Sun strokeWidth={1.5} className="h-4 w-4" /> : <Moon strokeWidth={1.5} className="h-4 w-4" />}
          </button>
          <a
            href={DOWNLOADS[0].url}
            className="hidden h-9 items-center rounded-[2px] bg-foreground px-4 text-[13px] font-medium text-background transition-opacity hover:opacity-85 sm:inline-flex"
          >
            Download
          </a>
        </div>
      </div>
    </header>
  );
}

function DotField({ className = "" }: { className?: string }) {
  const dots = useMemo(() => {
    const out: { x: number; y: number; r: number; o: number }[] = [];
    for (let row = 0; row < 34; row += 1) {
      for (let col = 0; col < 82; col += 1) {
        const t = col / 81;
        const u = row / 33;
        const noise = Math.sin(row * 12.9898 + col * 78.233) * 43758.5453;
        if (noise - Math.floor(noise) < 0.08) continue;
        const spread = 18 + t * 178;
        const curl = Math.sin(t * 4.6 + u * 2.1) * (7 + t * 14);
        const shear = (u - 0.5) * (150 + t * 250) + Math.sin(u * 5.4 + t * 2.2) * 24;
        const x = t * 1440 + shear;
        const y = 438 - t * 238 + Math.sin(t * 2.8) * 38 + (u - 0.5) * spread + curl;
        const centerFade = 1 - Math.min(1, Math.abs(u - 0.5) * 1.55);
        out.push({
          x: Number(x.toFixed(1)),
          y: Number(y.toFixed(1)),
          r: Number((0.72 + t * 0.56).toFixed(2)),
          o: Number((0.08 + centerFade * (0.08 + t * 0.2)).toFixed(3)),
        });
      }
    }
    return out;
  }, []);

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 560"
      preserveAspectRatio="xMidYMid slice"
      className={className}
    >
      {dots.map((dot, index) => (
        <circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
          fill="currentColor"
          opacity={dot.o}
        />
      ))}
    </svg>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
      <span className="h-2 w-2 bg-foreground" aria-hidden="true" />
      {children}
    </p>
  );
}

function PreviewSidebarRow({ title, meta, active = false }: { title: string; meta: string; active?: boolean }) {
  return (
    <div className={`rounded-[3px] px-2 py-1.5 ${active ? "bg-foreground/10" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 border border-current opacity-45" />
        <span className="truncate text-[11px] font-medium">{title}</span>
      </div>
      <p className="ml-4 truncate text-[9.5px] text-muted-foreground">{meta}</p>
    </div>
  );
}

function ProductPreview() {
  return (
    <div className="relative mx-auto mt-16 w-full max-w-6xl">
      <p className="mb-3 font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">
        Product preview
      </p>
      <div className="overflow-hidden rounded-[6px] border border-foreground/10 bg-background text-left shadow-[0_28px_80px_rgb(0_0_0/0.12)] dark:border-white/10 dark:shadow-[0_28px_80px_rgb(0_0_0/0.42)]">
        <div className="flex h-10 items-center border-b border-border/80 px-4">
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-foreground/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-foreground/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-foreground/25" />
          </div>
          <p className="mx-auto truncate text-[11px] font-medium text-muted-foreground">
            Repair nested export paths <span className="mx-2 opacity-40">·</span> Waiting for review
          </p>
        </div>
        <div className="grid min-h-[430px] grid-cols-1 md:grid-cols-[210px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)_270px]">
          <aside className="hidden border-r border-border/80 bg-muted/35 p-3 md:block">
            <div className="mb-4 h-7 rounded-[3px] bg-foreground/8 px-2 text-[10px] leading-7 text-muted-foreground">
              Search
            </div>
            <p className="mb-2 text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">Workspace</p>
            <PreviewSidebarRow title="starlight-notes" meta="fix/nested-export-paths" />
            <p className="mb-2 mt-5 text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">Today</p>
            <PreviewSidebarRow active title="Repair nested export paths" meta="Running verification" />
            <PreviewSidebarRow title="Add local search indexing" meta="1 file" />
            <PreviewSidebarRow title="Review sync conflict handling" meta="Error" />
          </aside>
          <div className="min-w-0 p-4 sm:p-6">
            <div className="ml-auto mb-5 w-fit rounded-full bg-foreground/8 px-4 py-2 text-[11px]">
              Fix the nested export case
            </div>
            <div className="max-w-xl rounded-[4px] border border-border/80 bg-muted/30">
              <div className="flex items-center justify-between border-b border-border/70 px-3 py-2.5">
                <span className="text-[11px] font-medium">Step 2 of 3 · Repairing path normalization</span>
                <span className="h-0.5 w-14 bg-foreground/35" />
              </div>
              <div className="space-y-2 px-3 py-3 text-[10.5px] text-muted-foreground">
                <p><span className="mr-2 text-foreground">✓</span>Inspect exporter paths</p>
                <p><span className="mr-2">●</span>Repairing path normalization</p>
                <p><span className="mr-2 opacity-40">●</span>Run verification</p>
              </div>
              <div className="flex items-center justify-between border-t border-border/70 px-3 py-2.5">
                <span className="text-[11px] font-medium">Verification <span className="font-mono text-[10px] text-muted-foreground">npm test</span></span>
                <span className="text-[10px] text-muted-foreground">Running</span>
              </div>
              <div className="flex items-center justify-between border-t border-border/70 px-3 py-2.5">
                <span className="text-[11px] font-medium">Blind review <span className="text-[10px] text-muted-foreground">fresh context · diff only</span></span>
                <span className="text-[10px] text-muted-foreground">Queued</span>
              </div>
            </div>
            <p className="mt-8 max-w-md text-[13px] leading-6 text-muted-foreground">
              The run ledger keeps execution, verification, review, and completion in one continuous document.
            </p>
          </div>
          <aside className="hidden border-l border-border/80 bg-muted/25 p-3 lg:block">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[11px] font-medium">Review changes</p>
              <span className="rounded-full bg-foreground/8 px-2 py-0.5 text-[9px] text-muted-foreground">1 pending</span>
            </div>
            <div className="rounded-[4px] border border-border/80 bg-background">
              <div className="border-b border-border/70 px-3 py-2.5">
                <p className="text-[11px] font-medium">AssetExporter.swift</p>
                <p className="text-[9.5px] text-muted-foreground">Sources</p>
              </div>
              <div className="space-y-1 px-3 py-3 font-mono text-[9.5px] leading-4">
                <p className="text-muted-foreground">@@ -184,7 +184,9 @@</p>
                <p className="bg-red-500/10 px-1 text-red-700 dark:text-red-300">- return exportRoot.appending(components)</p>
                <p className="bg-green-500/10 px-1 text-green-700 dark:text-green-300">+ return exportRoot</p>
                <p className="bg-green-500/10 px-1 text-green-700 dark:text-green-300">+   .appendingPathComponent(asset.filename)</p>
              </div>
              <div className="flex justify-end gap-2 border-t border-border/70 px-3 py-2.5">
                <span className="rounded-[2px] border border-border px-2 py-1 text-[9.5px]">Discard</span>
                <span className="rounded-[2px] bg-foreground px-2 py-1 text-[9.5px] text-background">Approve</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

const MECHANISMS = [
  {
    icon: ListChecks,
    title: "Plan",
    copy: "The agent turns ambiguous work into visible checkpoints before it edits, so you can steer the run instead of reading a transcript afterward.",
  },
  {
    icon: Terminal,
    title: "Execute",
    copy: "Filesystem, search, shell, and git tools operate in your project with approval boundaries and persistent session context.",
  },
  {
    icon: ClipboardCheck,
    title: "Verify",
    copy: "Tests and builds are first-class gates. A later mutation marks the prior pass stale instead of letting completion inherit old evidence.",
  },
  {
    icon: Eye,
    title: "Review",
    copy: "A fresh-context blind review audits only the final diff, then the inspector keeps the approval decision in your hands.",
  },
];

function Mechanisms() {
  return (
    <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
      <SectionLabel>Product mechanics</SectionLabel>
      <div className="mt-5 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <h2 className="max-w-3xl text-balance text-[34px] font-medium leading-[1.02] tracking-[-0.045em] sm:text-[52px]">
          One visible run loop. No mystery output.
        </h2>
        <p className="max-w-md text-[14px] leading-6 text-muted-foreground">
          DxxpCode is built around the work trace: what it plans, what it changes, what it proves, and what still needs your judgment.
        </p>
      </div>
      <div className="mt-12 grid border border-border/80 md:grid-cols-2 lg:grid-cols-4">
        {MECHANISMS.map((item, index) => {
          const Icon = item.icon;
          return (
            <article key={item.title} className={`min-h-[220px] p-6 ${index > 0 ? "border-t border-border/80 md:border-t-0 md:border-l" : ""} ${index === 2 ? "md:border-t lg:border-t-0" : ""} ${index === 3 ? "md:border-t lg:border-t-0" : ""}`}>
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center bg-foreground text-background">
                  <Icon strokeWidth={1.5} className="h-4 w-4" />
                </span>
                <h3 className="text-[15px] font-medium tracking-[-0.01em]">{item.title}</h3>
              </div>
              <p className="mt-6 text-[13px] leading-6 text-muted-foreground">{item.copy}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function RunLoop() {
  const steps = [
    ["01", "Plan", "Break the task into explicit checkpoints."],
    ["02", "Approve", "Keep consequential actions behind a visible boundary."],
    ["03", "Execute", "Edit, search, run, and inspect in the project."],
    ["04", "Verify", "Run tests or builds against the current file state."],
    ["05", "Review", "Audit the final diff before you accept it."],
  ];
  return (
    <section className="border-y border-border/80 bg-muted/35">
      <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <SectionLabel>The run loop</SectionLabel>
        <div className="mt-5 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <h2 className="max-w-3xl text-balance text-[34px] font-medium leading-[1.02] tracking-[-0.045em] sm:text-[52px]">
            Five gates between prompt and merge.
          </h2>
          <p className="max-w-md text-[14px] leading-6 text-muted-foreground">
            Not a chat transcript with side effects — a run ledger whose state can be checked, restored, and reviewed.
          </p>
        </div>
        <div className="mt-12 grid border-y border-border/80 md:grid-cols-5 md:divide-x md:divide-border/80">
          {steps.map(([number, title, copy]) => (
            <div key={number} className="border-b border-border/80 py-6 last:border-b-0 md:border-b-0 md:px-5 md:first:pl-0 md:last:pr-0">
              <p className="font-mono text-[11px] text-muted-foreground">{number}</p>
              <h3 className="mt-5 text-[15px] font-medium">{title}</h3>
              <p className="mt-2 text-[12.5px] leading-5 text-muted-foreground">{copy}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function NotesSection() {
  const posts = POSTS.slice(0, 4);
  return (
    <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
      <div className="flex items-end justify-between gap-6">
        <div>
          <SectionLabel>Engineering notes</SectionLabel>
          <h2 className="mt-5 max-w-2xl text-balance text-[34px] font-medium leading-[1.02] tracking-[-0.045em] sm:text-[52px]">
            How the agent actually works.
          </h2>
        </div>
        <a href="https://developers.dxxp.codes/notes" className="hidden rounded-[2px] border border-border px-3 py-2 text-[12px] transition-colors hover:bg-muted sm:inline-flex">
          All notes <ArrowUpRight strokeWidth={1.5} className="ml-1 h-3.5 w-3.5" />
        </a>
      </div>
      <div className="mt-12 grid gap-px border border-border/80 bg-border/80 lg:grid-cols-3">
        {posts.map((post, index) => {
          const featured = index === 0;
          return (
            <a
              key={post.slug}
              href={`https://developers.dxxp.codes/notes/${post.slug}`}
              className={`group relative overflow-hidden p-6 transition-colors ${
                featured
                  ? "min-h-[280px] bg-neutral-950 text-white dark:bg-neutral-900 lg:col-span-3"
                  : "min-h-[230px] bg-background hover:bg-muted/45"
              }`}
            >
              {featured && (
                <DotField className="pointer-events-none absolute inset-x-0 bottom-[-210px] h-[380px] opacity-25" />
              )}
              <div className="relative">
                <p className={`font-mono text-[10.5px] uppercase tracking-[0.14em] ${featured ? "text-white/55" : "text-muted-foreground"}`}>
                  {post.tag} · {post.date}
                </p>
                <h3 className={`mt-8 max-w-xl text-balance font-medium leading-tight tracking-[-0.025em] ${featured ? "text-[28px] sm:text-[34px]" : "text-[22px] sm:text-[28px]"}`}>
                  {post.title}
                </h3>
                <p className={`mt-4 max-w-xl text-[13px] leading-6 ${featured ? "text-white/62" : "text-muted-foreground"}`}>
                  {post.dek}
                </p>
                <span className={`mt-8 inline-flex items-center rounded-[2px] px-3 py-2 text-[12px] font-medium ${featured ? "bg-white text-black" : "bg-foreground text-background"}`}>
                  Read note <ArrowUpRight strokeWidth={1.5} className="ml-1.5 h-3.5 w-3.5" />
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}

function StartSection() {
  return (
    <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
      <SectionLabel>Get started</SectionLabel>
      <h2 className="mt-5 max-w-3xl text-balance text-[34px] font-medium leading-[1.02] tracking-[-0.045em] sm:text-[52px]">
        Choose how to begin.
      </h2>
      <div className="mt-12 border-t border-border/80">
        <div className="grid gap-8 border-b border-border/80 py-10 lg:grid-cols-2">
          <div>
            <h3 className="text-[22px] font-medium tracking-[-0.025em]">Download the desktop app.</h3>
            <div className="mt-6">
              {LICENSING_ENABLED ? (
                <LicenseGate>
                  <DownloadButtons align="left" />
                </LicenseGate>
              ) : (
                <DownloadButtons align="left" />
              )}
            </div>
          </div>
          <ul className="space-y-4 text-[14px] leading-6 text-muted-foreground lg:pt-2">
            {[
              "Native macOS workspace with sessions, review, and project context",
              "Visible run ledger with verification and blind-review gates",
              "Free download for Apple Silicon",
            ].map((item) => (
              <li key={item} className="flex gap-3">
                <Check strokeWidth={1.5} className="mt-1 h-4 w-4 shrink-0 text-foreground" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-8 border-b border-border/80 py-10 lg:grid-cols-2">
          <div>
            <h3 className="text-[22px] font-medium tracking-[-0.025em]">Build against the local agent.</h3>
            <a
              href="https://developers.dxxp.codes"
              className="mt-6 inline-flex h-11 items-center rounded-[2px] border border-border px-5 text-[14px] font-medium transition-colors hover:bg-muted"
            >
              Explore developers <ArrowUpRight strokeWidth={1.5} className="ml-2 h-4 w-4" />
            </a>
          </div>
          <ul className="space-y-4 text-[14px] leading-6 text-muted-foreground lg:pt-2">
            {[
              "HTTP access to the same plan → approve → execute machinery",
              "Local sessions and project memory stay on your machine",
              "API schema is in development and documented as it stabilizes",
            ].map((item) => (
              <li key={item} className="flex gap-3">
                <Check strokeWidth={1.5} className="mt-1 h-4 w-4 shrink-0 text-foreground" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function LandingFooter() {
  const columns = [
    {
      title: "Product",
      links: [
        ["Download", DOWNLOADS[0].url],
        ["Docs", "/docs"],
        ["Changelog", "/changelog"],
      ],
    },
    {
      title: "Developers",
      links: [
        ["API", "https://developers.dxxp.codes"],
        ["Notes", "https://developers.dxxp.codes/notes"],
        ["GitHub", REPO_URL],
      ],
    },
    {
      title: "Project",
      links: [
        ["Issues", "https://github.com/dxxpcode/DxxpCode-Terminal/issues"],
        ["Releases", "https://github.com/dxxpcode/DxxpCode-Terminal/releases"],
      ],
    },
  ];
  return (
    <footer className="border-t border-border/80">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_2fr]">
          <div>
            <Logo className="h-[22px] w-auto" />
            <p className="mt-5 max-w-xs text-[14px] leading-6 text-muted-foreground">
              The AI coding agent on your desktop.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((column) => (
              <div key={column.title}>
                <h3 className="text-[13px] font-medium">{column.title}</h3>
                <ul className="mt-4 space-y-2.5 text-[13px] text-muted-foreground">
                  {column.links.map(([label, href]) => (
                    <li key={label}>
                      <a href={href} className="transition-colors hover:text-foreground">{label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-16 flex flex-col justify-between gap-4 border-t border-border/80 pt-6 text-[12px] text-muted-foreground sm:flex-row">
          <span>© 2026 DxxpCode</span>
          <span>macOS · Bring your own key</span>
        </div>
      </div>
    </footer>
  );
}

export default function Landing({ dark, setDark }: { dark: boolean; setDark: (d: boolean | ((v: boolean) => boolean)) => void }) {
  return (
    <div className="min-h-[100svh] bg-background text-foreground">
      <LandingHeader dark={dark} setDark={setDark} />
      <main>
        <section className="relative overflow-hidden border-b border-border/80 bg-[linear-gradient(180deg,hsl(var(--background)),hsl(var(--muted)/0.38))]">
          <DotField className="pointer-events-none absolute inset-x-[-10%] top-[132px] h-[620px] w-[120%] text-foreground" />
          <div className="relative mx-auto max-w-7xl px-5 pt-20 sm:px-8 sm:pt-28">
            <SectionLabel>Desktop agent</SectionLabel>
            <h1 className="mt-6 max-w-5xl text-balance text-[48px] font-medium leading-[0.96] tracking-[-0.058em] sm:text-[72px] lg:text-[88px]">
              The AI coding agent for work that has to finish.
            </h1>
            <p className="mt-7 max-w-2xl text-pretty text-[16px] leading-7 text-muted-foreground sm:text-[18px] sm:leading-8">
              DxxpCode plans, executes, verifies, and reviews code changes in a native macOS workspace — with every step visible before you hand it back.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              {LICENSING_ENABLED ? (
                <LicenseGate>
                  <DownloadButtons align="left" />
                </LicenseGate>
              ) : (
                <DownloadButtons align="left" />
              )}
            </div>
            <ProductPreview />
          </div>
        </section>
        <Mechanisms />
        <RunLoop />
        <NotesSection />
        <StartSection />
      </main>
      <LandingFooter />
    </div>
  );
}
