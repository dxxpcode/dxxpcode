import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Logo } from "./components/Logo";
import Changelog from "./Changelog";
import Devs from "./Devs";
import Docs from "./Docs";
import Landing, { DownloadButtons, LICENSING_ENABLED } from "./Landing";
import Notes from "./Notes";
import Pricing, { PricingSuccess } from "./Pricing";

function FreeDownload() {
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

function Header({ dark, setDark }: { dark: boolean; setDark: (d: boolean) => void }) {
  return (
    <header className="grid h-16 grid-cols-3 items-center px-6">
      <span />
      <a href="/" className="justify-self-center" aria-label="DxxpCode">
        <Logo className="h-[18px] w-auto" />
      </a>
      <nav className="flex items-center gap-5 justify-self-end text-[13px] text-muted-foreground">
        <button
          onClick={() => setDark(!dark)}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          className="-mr-2 p-2 transition-colors hover:text-foreground"
        >
          {dark ? <Sun strokeWidth={1.5} className="h-4 w-4" /> : <Moon strokeWidth={1.5} className="h-4 w-4" />}
        </button>
      </nav>
    </header>
  );
}

export default function App() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  // developers.dxxp.codes is the devs site: root serves the devs page,
  // /notes serves engineering notes. Other paths fall through to /devs-style
  // routing so existing links keep working.
  const path = window.location.pathname;
  const devHost = window.location.hostname === "developers.dxxp.codes";
  // Devs content lives exclusively at developers.dxxp.codes: /devs* on any
  // host forwards there with the prefix stripped.
  if (path.startsWith("/devs")) {
    window.location.replace(`https://developers.dxxp.codes${path.replace(/^\/devs/, "") || "/"}`);
    return null;
  }
  if (devHost && (path === "/notes" || path.startsWith("/notes/"))) return <Notes />;
  if (devHost && !path.startsWith("/docs") && !path.startsWith("/changelog")) return <Devs />;
  if (window.location.pathname.startsWith("/docs")) return <Docs />;
  if (window.location.pathname.startsWith("/changelog")) return <Changelog />;
  if (path === "/pricing" || path === "/pricing/success") {
    return (
      <div className="flex min-h-[100svh] flex-col bg-background">
        <Header dark={dark} setDark={setDark} />
        {path === "/pricing" ? (LICENSING_ENABLED ? <Pricing /> : <FreeDownload />) : <PricingSuccess />}
      </div>
    );
  }

  return <Landing dark={dark} setDark={setDark} />;
}
