import type { ReactNode } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  GitBranch,
  Keyboard,
  LayoutGrid,
  Monitor,
  PanelLeft,
  Plus,
  Search,
  Settings,
  ShieldCheck,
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

function MockTrafficLights() {
  return (
    <span className="mock-lights" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

function MockSidebar() {
  return (
    <aside className="mock-sidebar">
      <div className="mock-sidebar-actions">
        <Plus size={12} />
        <Settings size={12} />
        <Search size={12} />
      </div>
      <p>Current focus</p>
      <span className="mock-row active">Unify export asset paths</span>
      <span className="mock-row">Normalize export asset paths</span>
      <p>Projects</p>
      <span className="mock-project"><ChevronDown size={10} /> starlight-notes</span>
      <span className="mock-subrow">OAuth 2.1 remote MCP gate</span>
      <span className="mock-subrow">Index note backlinks</span>
    </aside>
  );
}

function MockDiffLine({ type, children }: { type?: "add" | "del"; children: ReactNode }) {
  return (
    <div className={`mock-diffline ${type ?? "ctx"}`}>
      <span />
      <code>{children}</code>
    </div>
  );
}

function MockInspector() {
  return (
    <aside className="mock-inspector">
      <div className="mock-panel-title">
        <strong>Review changes</strong>
        <span>3 pending</span>
      </div>
      <div className="mock-filecard">
        <div className="mock-filehead">
          <ChevronDown size={10} />
          <FileCode2 size={11} />
          <span>styles.css</span>
          <i />
        </div>
        <div className="mock-diffhead">Hunk 1 of 2</div>
        <MockDiffLine>.agent-inputbox {"{"}</MockDiffLine>
        <MockDiffLine type="del">  gap: 10px;</MockDiffLine>
        <MockDiffLine type="add">  gap: 12px;</MockDiffLine>
        <MockDiffLine>  width: 100%;</MockDiffLine>
        <MockDiffLine type="del">  padding: 14px 14px 9px;</MockDiffLine>
        <MockDiffLine type="add">  padding: 15px 15px 10px;</MockDiffLine>
      </div>
      <div className="mock-decision">
        <span>Discard</span>
        <strong>Approve</strong>
      </div>
    </aside>
  );
}

function AppWindow() {
  return (
    <div className="mac-window hero-window" role="img" aria-label="DxxpCode desktop workspace with sessions, agent output, composer, and review inspector">
      <div className="mock-titlebar">
        <MockTrafficLights />
        <span className="mock-title">Unify export asset paths</span>
        <span className="mock-branch"><GitBranch size={10} /> wt/export-assets</span>
        <span className="mock-header-icons"><LayoutGrid size={11} /><Settings size={11} /></span>
      </div>
      <div className="mock-window-body">
        <MockSidebar />
        <section className="mock-document">
          <div className="mock-usermsg">Tighten the spacing in the workspace composer</div>
          <div className="mock-tool"><CheckCircle2 size={10} /> Read apps/desktop/src/styles.css</div>
          <div className="mock-tool"><CheckCircle2 size={10} /> Edit apps/desktop/src/styles.css <b>+1 −1</b></div>
          <p>
            I tightened the composer spacing and prepared the stylesheet change for review.
            The diff is ready in the contextual review panel.
          </p>
          <div className="mock-composer">
            <span>Describe a task…</span>
            <i />
          </div>
        </section>
        <MockInspector />
      </div>
    </div>
  );
}

function FocusedReviewWindow() {
  return (
    <div className="mac-window focus-window" role="img" aria-label="Focused review mode with a changed file list and a wide readable diff">
      <div className="mock-titlebar focus-titlebar">
        <MockTrafficLights />
        <span className="mock-title">Review changes</span>
        <span className="focus-label">Focused review</span>
      </div>
      <div className="focus-body">
        <aside className="focus-files">
          <p>Changed files</p>
          <span className="active"><FileCode2 size={10} /> styles.css <b>4</b></span>
          <span><FileCode2 size={10} /> App.tsx <b>6</b></span>
          <span><FileCode2 size={10} /> transcript.tsx <b>2</b></span>
        </aside>
        <section className="focus-diff">
          <div className="focus-filehead">
            <FileCode2 size={14} />
            <div><strong>styles.css</strong><span>apps/desktop/src/styles.css</span></div>
            <em><b>Changes</b><span>Summary</span></em>
          </div>
          <div className="focus-diffcard">
            <div className="focus-hunk"><span>Lines 2128–2136</span><span>1 of 2</span></div>
            <MockDiffLine>.agent-inputbox {"{"}</MockDiffLine>
            <MockDiffLine>  display: flex;</MockDiffLine>
            <MockDiffLine>  flex-direction: column;</MockDiffLine>
            <MockDiffLine type="del">  gap: 10px;</MockDiffLine>
            <MockDiffLine type="add">  gap: 12px;</MockDiffLine>
            <MockDiffLine>  width: 100%;</MockDiffLine>
            <MockDiffLine type="del">  padding: 14px 14px 9px;</MockDiffLine>
            <MockDiffLine type="add">  padding: 15px 15px 10px;</MockDiffLine>
            <MockDiffLine>  border-radius: 22px;</MockDiffLine>
          </div>
          <div className="focus-decision"><span>3 files · 8 additions · 4 deletions</span><b>Discard</b><strong>Approve</strong></div>
        </section>
      </div>
    </div>
  );
}

const ANATOMY = [
  {
    icon: PanelLeft,
    title: "Sessions, organized like a source list",
    copy: "Current focus, projects, and background tasks stay in a compact macOS-style rail instead of a web dashboard.",
    kind: "sidebar",
  },
  {
    icon: FileText,
    title: "Agent output that reads like a document",
    copy: "Thinking, tool activity, and results share one quiet editorial hierarchy with progressive disclosure.",
    kind: "document",
  },
  {
    icon: Keyboard,
    title: "Keyboard-first control without visual noise",
    copy: "Commands, settings, review decisions, and session navigation stay close to the keyboard and out of the composer.",
    kind: "composer",
  },
] as const;

function AnatomyVisual({ kind }: { kind: (typeof ANATOMY)[number]["kind"] }) {
  return (
    <div className={`anatomy-visual ${kind}`} aria-hidden="true">
      {kind === "sidebar" && (
        <>
          <span className="side active" />
          <span className="side" />
          <span className="side short" />
          <span className="side indent" />
          <span className="side indent short" />
        </>
      )}
      {kind === "document" && (
        <>
          <span className="doc bubble" />
          <span className="doc tool" />
          <span className="doc tool" />
          <span className="doc text" />
          <span className="doc text short" />
        </>
      )}
      {kind === "composer" && (
        <>
          <span className="key">⌘K</span>
          <span className="key">⌘,</span>
          <span className="key">⇧⌘A</span>
          <span className="input" />
        </>
      )}
    </div>
  );
}

function Hero() {
  return (
    <section className="landing-hero">
      <div className="landing-copy">
        <p className="landing-eyebrow">Native macOS workspace</p>
        <h1>A command center for agentic coding.</h1>
        <p className="landing-lede">
          DxxpCode brings agent sessions, tool activity, review, and approval into one calm desktop window.
        </p>
        <DownloadAction />
      </div>
      <AppWindow />
    </section>
  );
}

function Anatomy() {
  return (
    <section className="landing-section anatomy-section" aria-labelledby="anatomy-heading">
      <p className="section-eyebrow">App anatomy</p>
      <h2 id="anatomy-heading">Designed like a modern macOS system app.</h2>
      <p className="section-copy">
        Neutral content surfaces, standard typography, hairline separation, continuous corners, and material only where navigation needs it.
      </p>
      <div className="anatomy-grid">
        {ANATOMY.map((item) => {
          const Icon = item.icon;
          return (
            <article className="anatomy-card" key={item.title}>
              <div className="anatomy-icon"><Icon size={15} /></div>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
              <AnatomyVisual kind={item.kind} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

function FocusedReview() {
  return (
    <section className="landing-section review-showcase" aria-labelledby="review-heading">
      <div className="review-copy">
        <p className="section-eyebrow">Focused review</p>
        <h2 id="review-heading">Review complex changes without leaving the flow.</h2>
        <p className="section-copy">
          Expand the inspector into a wide review surface with a changed-file list, structured hunks, word-level highlights, and one calm decision bar.
        </p>
      </div>
      <FocusedReviewWindow />
    </section>
  );
}

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    title: "Review-first",
    copy: "Agent output is useful only when the final decision remains legible, explicit, and yours.",
  },
  {
    icon: Monitor,
    title: "Desktop-native",
    copy: "The interface is shaped by macOS window anatomy rather than web-dashboard conventions.",
  },
  {
    icon: Keyboard,
    title: "Keyboard-first",
    copy: "Navigation, settings, and review actions are designed for speed without adding chrome.",
  },
] as const;

function Principles() {
  return (
    <section className="landing-section principles" aria-labelledby="principles-heading">
      <p className="section-eyebrow">Principles</p>
      <h2 id="principles-heading">Calm where you read. Precise where you act.</h2>
      <div className="principle-grid">
        {PRINCIPLES.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title}>
              <Icon size={17} />
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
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
      <p>Download the desktop app and keep planning, execution, and review in one focused window.</p>
      <DownloadAction />
    </section>
  );
}

export function Landing() {
  return (
    <main className="landing-page">
      <Hero />
      <Anatomy />
      <FocusedReview />
      <Principles />
      <Closing />
    </main>
  );
}
