import { useMemo, useState, type RefObject } from "react";
import { ArrowRight, Check, ChevronDown, ExternalLink, Folder, Sparkles } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { ReadyInfo } from "../types";
import { SETUP_PROVIDERS } from "../lib/setup";
import { DesktopDialog } from "./desktop-dialog";
import { ProviderIcon, providerIconKey } from "./provider-icons";
import { Button } from "./ui/button";

const MAIN_PROVIDERS = ["anthropic", "openai"];

export function SetupSheet({
  ready,
  projectPath,
  provider,
  apiKey,
  baseUrl,
  busy,
  error,
  connected,
  onProviderChange,
  onApiKeyChange,
  onBaseUrlChange,
  onValidate,
  onDemo,
  onChooseProject,
  onClose,
  returnFocusRef,
}: {
  ready: ReadyInfo | null;
  projectPath: string;
  provider: string;
  apiKey: string;
  baseUrl: string;
  busy: boolean;
  error: string | null;
  connected: boolean;
  onProviderChange: (provider: string) => void;
  onApiKeyChange: (key: string) => void;
  onBaseUrlChange: (url: string) => void;
  onValidate: () => void;
  onDemo: () => void;
  onChooseProject: () => void;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  const [more, setMore] = useState(false);
  const [helpError, setHelpError] = useState<string | null>(null);
  const selected = useMemo(
    () => SETUP_PROVIDERS.find((p) => p.id === provider) ?? SETUP_PROVIDERS[0],
    [provider],
  );
  const providers = SETUP_PROVIDERS.filter((p) => MAIN_PROVIDERS.includes(p.id));
  const otherProviders = SETUP_PROVIDERS.filter((p) => !MAIN_PROVIDERS.includes(p.id));
  const canValidate = apiKey.trim().length > 0 && !busy;

  const providerButton = (p: (typeof SETUP_PROVIDERS)[number]) => (
    <button
      type="button"
      key={p.id}
      className="setup-provider"
      data-selected={p.id === provider || undefined}
      disabled={busy}
      onClick={() => onProviderChange(p.id)}
    >
      <span className="setup-provider-icon"><ProviderIcon icon={providerIconKey(p.id)} size={16} /></span>
      <span className="setup-provider-copy">
        <span className="setup-provider-name">{p.name}</span>
        <span className="setup-provider-desc">{p.desc}</span>
      </span>
      {p.id === provider && <Check size={15} aria-hidden="true" />}
    </button>
  );

  return (
    <DesktopDialog
      title="Set up DxxpCode"
      className="setup-dialog"
      onClose={onClose}
      returnFocusRef={returnFocusRef}
    >
      <div className="setup-body">
        <p className="setup-intro">
          Connect a provider and choose where to work. You can skip this and finish it later in Settings.
        </p>

        <section className="setup-section" aria-labelledby="setup-provider-label">
          <div className="setup-label" id="setup-provider-label">Provider</div>
          <div className="setup-providers">{providers.map(providerButton)}</div>
          <button type="button" className="setup-disclosure" aria-expanded={more} aria-controls="setup-more-providers" onClick={() => setMore((v) => !v)}>
            {more ? "Fewer providers" : "More providers"}
            <ChevronDown size={14} className={more ? "up" : ""} aria-hidden="true" />
          </button>
          {more && <div className="setup-providers setup-more" id="setup-more-providers">{otherProviders.map(providerButton)}</div>}
        </section>

        <form
          className="setup-section"
          aria-busy={busy}
          onSubmit={(event) => {
            event.preventDefault();
            if (connected) onClose();
            else onValidate();
          }}
        >
          <div className="setup-field-head">
            <label className="setup-label" htmlFor="setup-key">{selected.name} API key</label>
            {selected.keyUrl && (
              <a
                className="setup-link"
                href={selected.keyUrl}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => {
                  event.preventDefault();
                  setHelpError(null);
                  void openUrl(selected.keyUrl!).catch(() => setHelpError(`Open your browser and visit ${selected.keyUrl}`));
                }}
              >
                Get an API key<ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
          </div>
          <input
            id="setup-key"
            className="setup-input mono"
            type="password"
            autoComplete="off"
            spellCheck={false}
            disabled={busy || connected}
            aria-invalid={Boolean(error)}
            placeholder={{ anthropic: "sk-ant-…", openrouter: "sk-or-…", groq: "gsk_…", xai: "xai-…" }[provider] ?? "Paste your API key"}
            value={apiKey}
            onChange={(event) => onApiKeyChange(event.target.value.trim())}
          />
          <p className="setup-note">Stored on this machine and validated before it is saved.</p>
          {provider === "custom" && (
            <>
              <label className="setup-label setup-secondary-label" htmlFor="setup-base">Base URL</label>
              <input
                id="setup-base"
                className="setup-input mono"
                type="url"
                autoComplete="off"
                spellCheck={false}
                disabled={busy || connected}
                placeholder="https://api.openai.com/v1"
                value={baseUrl}
                onChange={(event) => onBaseUrlChange(event.target.value)}
              />
              <p className="setup-note">Use any OpenAI-compatible endpoint. Leave blank for api.openai.com.</p>
            </>
          )}
          {busy && <p className="setup-status" role="status">Validating your API key…</p>}
          {connected && <p className="setup-status ok" role="status"><Check size={13} aria-hidden="true" />Connected</p>}
          {(error || helpError) && <p className="setup-error" role="alert">{error ?? helpError}</p>}
        </form>

        <section className="setup-section" aria-labelledby="setup-project-label">
          <div className="setup-label" id="setup-project-label">Project</div>
          <div className="setup-project">
            <span className="setup-project-icon"><Folder size={16} aria-hidden="true" /></span>
            <span className="setup-project-copy">
              <span className="setup-project-name">{ready?.project.name ?? "Current project"}</span>
              <span className="setup-project-path mono">{projectPath || "Loading project path…"}</span>
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={onChooseProject}>Change</Button>
          </div>
        </section>

        <button type="button" className="setup-demo" disabled={busy} onClick={onDemo}>
          <Sparkles size={14} aria-hidden="true" />
          Explore demo mode
          <span>No API key required</span>
        </button>
      </div>

      <footer className="setup-actions">
        <Button type="button" variant="ghost" onClick={onClose}>Skip for now</Button>
        <Button type="button" disabled={!connected && !canValidate} onClick={() => (connected ? onClose() : onValidate())}>
          {busy ? "Validating…" : connected ? "Start working" : "Validate key"}
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      </footer>
    </DesktopDialog>
  );
}
