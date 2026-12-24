import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { DownloadCount } from "./DownloadCount";
import { GitHubStars } from "./GitHubStars";
import { PlatformIcon, type Platform } from "./PlatformIcon";

const VERSION = "0.2.5";
const RELEASE = `https://github.com/dxxpcode/DxxpCode-Terminal/releases/download/desktop-v${VERSION}`;
const DOWNLOADS: { os: Platform; url: string; build: string }[] = [
  { os: "macOS", url: `${RELEASE}/dxxpcode-desktop_${VERSION}_aarch64.dmg`, build: "Apple Silicon · .dmg" },
];

function detect(): Platform | null {
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobi/i.test(ua)) return null;
  return "macOS";
}

const quiet = "text-muted-foreground transition-colors hover:text-foreground";

// Downloads are free by default. Set VITE_LICENSING_ENABLED=1 to restore the
// paid lifetime-license flow without deleting any of it.
export const LICENSING_ENABLED = ["1", "true"].includes(import.meta.env.VITE_LICENSING_ENABLED ?? "");

export function DownloadButtons() {
  const [os] = useState(detect);
  const primary = DOWNLOADS.find((d) => d.os === os);

  if (!primary) {
    return (
      <div className="flex flex-col items-center gap-6">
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
    <div className="download-actions flex flex-col items-center">
      <div className="flex flex-wrap items-start justify-center gap-3">
        <div className="flex flex-col items-center">
          <a
            href={primary.url}
            className="download-primary inline-flex h-11 items-center gap-2.5 rounded-full bg-foreground pl-5 pr-4 text-[14px] font-medium text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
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
      <p className="mt-6 animate-gate-in-late text-[13px] text-muted-foreground">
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
export function LicenseGate({ children }: { children: ReactNode }) {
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
    <div className="flex flex-col items-center gap-3">
      <div className="flex h-11 w-[340px] max-w-full items-center rounded-full border border-border transition-colors focus-within:border-foreground/40">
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
          className="mr-1 flex h-9 items-center rounded-full bg-foreground px-4 text-[13px] font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-40"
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

export function FreeDownload() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 pb-16 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
        Free download
      </p>
      <h1 className="mt-4 text-[28px] font-medium tracking-[-0.02em]">
        DxxpCode is free
      </h1>
      <p className="mt-3 text-[13px] text-muted-foreground">
        No license key required.
      </p>
      <div className="mt-7">
        <DownloadButtons />
      </div>
    </main>
  );
}
