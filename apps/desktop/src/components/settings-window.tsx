import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Folder,
  Info,
  Palette,
  RotateCw,
  Search,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { ScrollArea } from "./ui/scroll-area";
import type { ReadyInfo } from "../types";
import { displayModel, displayProvider, effortOption, EFFORT_LEVELS } from "../lib/composer-selector";
import { composerMode, MODE_OPTIONS, type ComposerMode } from "../lib/permission-mode";
import appIcon from "../../src-tauri/icons/icon.png";

type ThemeMode = "light" | "dark" | "system";
type PaneId = "model" | "permissions" | "appearance" | "companion" | "about";

export type ArtworkPiece = { id: string; title: string; artist: string; src: string };
export type CompanionStatus = { running: boolean; url?: string | null; pairUrl?: string | null } | null;
export type UpdateState = { version: string; status: "downloading" | "ready" } | null;

type SettingsWindowProps = {
  ready: ReadyInfo;
  modelOptions: string[];
  planMode: boolean;
  theme: ThemeMode;
  artworkActive: boolean;
  artPiece: string;
  artDir: string;
  artPieces: ArtworkPiece[];
  customArtworkSrc: string | null;
  companion: CompanionStatus;
  update: UpdateState;
  onClose: () => void;
  sendCommand: (name: string) => void;
  onCommand: (name: string) => void;
  onPermissionChange: (mode: ComposerMode) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onSelectArtwork: (id: string) => void;
  onClearArtwork: () => void;
  onChooseArtworkFolder: () => void;
  onCompanionToggle: (on: boolean) => void;
  onShowPairing: () => void;
  onOpenSetup: () => void;
  onRelaunch: () => void;
};

const PANES: { id: PaneId; label: string; subtitle: string; icon: typeof Cpu; keywords: string }[] = [
  { id: "model", label: "Model", subtitle: "Provider, model, and reasoning", icon: Cpu, keywords: "provider model variant effort reasoning api connection setup" },
  { id: "permissions", label: "Permissions", subtitle: "Control how actions are approved", icon: ShieldCheck, keywords: "permissions approval plan access execution mode" },
  { id: "appearance", label: "Appearance", subtitle: "Theme and workspace artwork", icon: Palette, keywords: "appearance theme light dark system artwork wallpaper" },
  { id: "companion", label: "Companion", subtitle: "Control DxxpCode from your iPhone", icon: Smartphone, keywords: "companion iphone pairing mobile remote" },
  { id: "about", label: "About", subtitle: "Version, updates, and resources", icon: Info, keywords: "about version update documentation changelog" },
];

function titleCase(value: string) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function SettingsGroup({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  return (
    <section className="settings-group">
      {title && <h3>{title}</h3>}
      <div className="settings-card">{children}</div>
      {footer && <p>{footer}</p>}
    </section>
  );
}

function SettingsRow({ label, hint, control, children, settingId }: { label: string; hint?: string; control?: ReactNode; children?: ReactNode; settingId?: string }) {
  return (
    <div className="settings-row" data-setting-id={settingId}>
      <div className="settings-row-copy">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      {control && <div className="settings-control">{control}</div>}
      {children}
    </div>
  );
}

function SettingsSelect({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <span className="settings-select-shell">
      <select className="settings-select" aria-label={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <ChevronDown size={12} aria-hidden="true" />
    </span>
  );
}

function SegmentedControl({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  return (
    <div
      className="settings-segmented"
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={(event) => {
        if (disabled || (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End")) return;
        event.preventDefault();
        const container = event.currentTarget;
        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
        const focusedIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const startIndex = focusedIndex >= 0 ? focusedIndex : selectedIndex;
        const nextIndex = event.key === "Home"
          ? 0
          : event.key === "End"
            ? options.length - 1
            : (startIndex + (event.key === "ArrowRight" ? 1 : -1) + options.length) % options.length;
        onChange(options[nextIndex].value);
        requestAnimationFrame(() => {
          buttons[nextIndex]?.focus();
        });
      }}
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          data-active={option.value === value || undefined}
          disabled={disabled}
          tabIndex={!disabled && index === selectedIndex ? 0 : -1}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsWindow({
  ready,
  modelOptions,
  planMode,
  theme,
  artworkActive,
  artPiece,
  artDir,
  artPieces,
  customArtworkSrc,
  companion,
  update,
  onClose,
  sendCommand,
  onCommand,
  onPermissionChange,
  onThemeChange,
  onSelectArtwork,
  onClearArtwork,
  onChooseArtworkFolder,
  onCompanionToggle,
  onShowPairing,
  onOpenSetup,
  onRelaunch,
}: SettingsWindowProps) {
  const [pane, setPaneState] = useState<PaneId>(() => {
    const saved = localStorage.getItem("settingsPane");
    return PANES.some((item) => item.id === saved) ? saved as PaneId : "model";
  });
  const [query, setQuery] = useState("");
  const [navIndex, setNavIndex] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  const setPane = (id: PaneId) => {
    setPaneState(id);
    localStorage.setItem("settingsPane", id);
  };

  const providerValue = ready.provider;
  const providers = useMemo(() => Array.from(new Set([providerValue, ...(ready.providers ?? [])])).filter(Boolean), [providerValue, ready.providers]);
  const models = useMemo(() => Array.from(new Set([ready.model, ...modelOptions])).filter(Boolean), [ready.model, modelOptions]);
  const variants = useMemo(() => Array.from(new Set(["default", ready.variant, ...(ready.variants ?? [])])).filter((variant): variant is string => Boolean(variant)), [ready.variant, ready.variants]);
  const permissionValue = composerMode(ready.mode, planMode);
  const permissionIndex = Math.max(0, MODE_OPTIONS.findIndex((option) => option.value === permissionValue));
  const artworkDetail = artPiece
    ? artPieces.find((piece) => piece.id === artPiece)?.title ?? artPiece
    : artDir
      ? artDir.split("/").filter(Boolean).pop() ?? "Custom folder"
      : "None";

  const searchItems = useMemo(() => [
    { id: "provider", pane: "model" as PaneId, label: "Provider", detail: displayProvider(providerValue), keywords: "provider connection api setup" },
    { id: "model", pane: "model" as PaneId, label: "Model", detail: displayModel(ready.model), keywords: "model intelligence" },
    { id: "variant", pane: "model" as PaneId, label: "Model variant", detail: titleCase(ready.variant ?? "default"), keywords: "variant version snapshot" },
    { id: "effort", pane: "model" as PaneId, label: "Reasoning effort", detail: effortOption(ready.effort ?? "default").label, keywords: "effort reasoning thinking budget" },
    { id: "permissions", pane: "permissions" as PaneId, label: "Execution mode", detail: MODE_OPTIONS.find((option) => option.value === permissionValue)?.label ?? permissionValue, keywords: "permissions approval plan access execution" },
    { id: "theme", pane: "appearance" as PaneId, label: "Theme", detail: artworkActive ? "Set by artwork" : titleCase(theme), keywords: "theme light dark system appearance" },
    { id: "artwork", pane: "appearance" as PaneId, label: "Artwork", detail: artworkDetail, keywords: "artwork wallpaper background" },
    { id: "companion", pane: "companion" as PaneId, label: "iPhone companion", detail: companion?.running ? "On" : "Off", keywords: "iphone companion pairing mobile remote" },
    { id: "updates", pane: "about" as PaneId, label: "Updates", detail: update ? `Version ${update.version}` : "Automatic", keywords: "update version release" },
    { id: "documentation", pane: "about" as PaneId, label: "Documentation", detail: "Guides and reference", keywords: "docs documentation help" },
    { id: "changelog", pane: "about" as PaneId, label: "Changelog", detail: "Release notes", keywords: "changelog release notes" },
    { id: "version", pane: "about" as PaneId, label: "Version", detail: ready.version, keywords: "version about" },
  ], [providerValue, ready.model, ready.variant, ready.effort, ready.version, permissionValue, artworkActive, theme, artworkDetail, companion?.running, update]);

  const normalizedQuery = query.trim().toLowerCase();
  const results = normalizedQuery
    ? searchItems.filter((item) => [item.label, item.detail, item.keywords, PANES.find((p) => p.id === item.pane)?.label ?? ""].join(" ").toLowerCase().includes(normalizedQuery))
    : [];
  const navItems = normalizedQuery ? results : PANES;
  const activeNavIndex = Math.min(navIndex, Math.max(0, navItems.length - 1));

  const revealSetting = (id: string) => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const target = rootRef.current?.querySelector<HTMLElement>(`[data-setting-id="${id}"]`);
      if (!target) return;
      target.scrollIntoView({ block: "center" });
      target.classList.add("settings-search-hit");
      window.setTimeout(() => target.classList.remove("settings-search-hit"), 1300);
    }));
  };

  const chooseNav = (index: number) => {
    const item = navItems[index];
    if (!item) return;
    const isResult = "pane" in item;
    setPane(isResult ? item.pane : item.id);
    if (isResult) {
      revealSetting(item.id);
      setAnnouncement(`${item.label}, ${PANES.find((entry) => entry.id === item.pane)?.label ?? "settings"} settings`);
      window.setTimeout(() => setAnnouncement(""), 1200);
    }
    if (normalizedQuery) {
      setQuery("");
      setNavIndex(0);
    }
  };

  const modelPane = (
    <>
      <SettingsGroup title="Connection" footer="Choose the intelligence provider used by new tasks. Connect a provider to update credentials or endpoint settings.">
        <SettingsRow
          settingId="provider"
          label="Provider"
          hint="Current intelligence provider"
          control={(
            <SettingsSelect
              label="Provider"
              value={providerValue}
              options={[
                ...providers.map((provider) => ({ value: provider, label: displayProvider(provider) })),
              ]}
              onChange={(value) => {
                if (value !== providerValue) sendCommand(`/provider ${value}`);
              }}
            />
          )}
        />
        <div className="settings-row settings-action-row">
          <div className="settings-row-copy">
            <span>Provider setup</span>
            <small>Credentials, endpoint, and connection validation</small>
          </div>
          <button type="button" className="settings-inline-action" onClick={onOpenSetup}>Open setup…</button>
        </div>
      </SettingsGroup>

      <SettingsGroup title="Model" footer="Reasoning effort controls how much deliberation the model uses before acting. Higher levels can improve complex work and take longer.">
        <SettingsRow
          settingId="model"
          label="Model"
          hint="Model used for new tasks"
          control={(
            <SettingsSelect
              label="Model"
              value={ready.model}
              options={[
                ...models.map((model) => ({ value: model, label: displayModel(model) })),
                { value: "__custom", label: "Custom model…" },
              ]}
              onChange={(value) => {
                if (value === "__custom") onCommand("/model");
                else if (value !== ready.model) sendCommand(`/model ${value}`);
              }}
            />
          )}
        />
        <SettingsRow
          settingId="variant"
          label="Variant"
          hint="Provider-specific model snapshot"
          control={(
            <SettingsSelect
              label="Model variant"
              value={ready.variant ?? "default"}
              options={variants.map((variant) => ({ value: variant, label: titleCase(variant) }))}
              onChange={(value) => {
                if (value !== (ready.variant ?? "default")) sendCommand(`/variant ${value}`);
              }}
            />
          )}
        />
        <SettingsRow
          settingId="effort"
          label="Reasoning effort"
          hint={effortOption(ready.effort ?? "default").description}
          control={(
            <SettingsSelect
              label="Reasoning effort"
              value={ready.effort ?? "default"}
              options={EFFORT_LEVELS.map((effort) => ({ value: effort, label: effortOption(effort).label }))}
              onChange={(value) => {
                if (value !== (ready.effort ?? "default")) sendCommand(`/effort ${value}`);
              }}
            />
          )}
        />
      </SettingsGroup>
    </>
  );

  const permissionsPane = (
    <SettingsGroup title="Execution mode" footer="These modes apply to new work in the current project. Reviewing diffs before they land remains available regardless of the mode you choose.">
      <div
        className="settings-radio-grid"
        role="radiogroup"
        aria-label="Execution mode"
        data-setting-id="permissions"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
          event.preventDefault();
          const container = event.currentTarget;
          const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
          const focusedIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const startIndex = focusedIndex >= 0 ? focusedIndex : permissionIndex;
          const nextIndex = event.key === "Home"
            ? 0
            : event.key === "End"
              ? MODE_OPTIONS.length - 1
              : (startIndex + (event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1) + MODE_OPTIONS.length) % MODE_OPTIONS.length;
          onPermissionChange(MODE_OPTIONS[nextIndex].value);
          requestAnimationFrame(() => {
            buttons[nextIndex]?.focus();
          });
        }}
      >
        {MODE_OPTIONS.map((option, index) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={permissionValue === option.value}
            data-active={permissionValue === option.value || undefined}
            tabIndex={index === permissionIndex ? 0 : -1}
            className="settings-radio-card"
            onClick={() => onPermissionChange(option.value)}
          >
            <span className="settings-radio-check"><Check size={12} aria-hidden="true" /></span>
            <span className="settings-radio-copy">
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </span>
          </button>
        ))}
      </div>
    </SettingsGroup>
  );

  const customFolderName = artDir.split("/").filter(Boolean).pop() ?? "";
  const appearancePane = (
    <>
      <SettingsGroup title="Theme" footer={artworkActive ? "Artwork uses a dark treatment for legibility, so theme selection is unavailable while artwork is active." : "System follows the appearance of your Mac."}>
        <SettingsRow
          settingId="theme"
          label="Appearance"
          hint={artworkActive ? "Set by artwork" : "Choose the workspace appearance"}
          control={(
            <SegmentedControl
              label="Appearance"
              value={theme}
              disabled={artworkActive}
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
              onChange={(value) => onThemeChange(value as ThemeMode)}
            />
          )}
        />
      </SettingsGroup>

      <SettingsGroup title="Artwork" footer="Artwork sits behind the workspace and uses a darker treatment to keep the conversation readable. Choose None to return to the standard system appearance.">
        <div className="settings-art-grid" data-setting-id="artwork">
          <button type="button" className="settings-art-card" data-active={!artPiece && !artDir || undefined} onClick={onClearArtwork}>
            <span className="settings-art-none" aria-hidden="true" />
            <span>None</span>
          </button>
          {artPieces.map((piece) => (
            <button key={piece.id} type="button" className="settings-art-card" data-active={artPiece === piece.id || undefined} onClick={() => onSelectArtwork(piece.id)}>
              <img src={piece.src} alt="" />
              <span>{piece.title}</span>
            </button>
          ))}
          <button type="button" className="settings-art-card" data-active={Boolean(artDir && !artPiece) || undefined} onClick={onChooseArtworkFolder}>
            {customArtworkSrc ? <img src={customArtworkSrc} alt="" /> : <span className="settings-art-folder"><Folder size={22} aria-hidden="true" /></span>}
            <span>{artDir && !artPiece ? customFolderName || "Custom folder" : "Custom folder…"}</span>
          </button>
        </div>
      </SettingsGroup>
    </>
  );

  const companionPane = (
    <>
      <SettingsGroup title="iPhone" footer="The companion server runs only on this Mac and is intended for devices on the same local network. Pairing uses a QR code.">
        <SettingsRow
          settingId="companion"
          label="iPhone companion"
          hint={companion?.running ? "On — available on your local network" : "Off"}
          control={(
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(companion?.running)}
              aria-label="iPhone companion"
              className="settings-switch"
              data-on={companion?.running || undefined}
              onClick={() => onCompanionToggle(!companion?.running)}
            >
              <span />
            </button>
          )}
        />
        {companion?.running && (
          <>
            <SettingsRow
              label="Local address"
              hint={companion.url ?? "Available after pairing service starts"}
              control={<span className="settings-status-dot" aria-label="Running" />}
            />
            <div className="settings-row settings-action-row">
              <div className="settings-row-copy">
                <span>Pair a device</span>
                <small>Show a QR code for the DxxpCode iPhone app</small>
              </div>
              <button type="button" className="settings-inline-action" onClick={onShowPairing}>Show code…</button>
            </div>
          </>
        )}
      </SettingsGroup>
    </>
  );

  const aboutPane = (
    <>
      <div className="settings-about-hero">
        <span className="settings-app-icon"><img src={appIcon} alt="" /></span>
        <div>
          <strong>DxxpCode</strong>
          <span>Local-first agentic coding workspace</span>
        </div>
      </div>
      <SettingsGroup title="Version">
        <SettingsRow settingId="version" label="Version" control={<span className="settings-static-value">v{ready.version}</span>} />
        <SettingsRow settingId="updates" label="Updates" hint="DxxpCode downloads updates automatically in the background." control={<span className="settings-static-value">Automatic</span>} />
        {update?.status === "downloading" && (
          <SettingsRow label="Update" hint={`Downloading version ${update.version}…`} control={<RotateCw className="settings-update-icon" size={14} aria-hidden="true" />} />
        )}
        {update?.status === "ready" && (
          <div className="settings-row settings-action-row">
            <div className="settings-row-copy">
              <span>Update ready</span>
              <small>Version {update.version} will be installed when DxxpCode restarts</small>
            </div>
            <button type="button" className="settings-inline-action primary" onClick={onRelaunch}>Restart now</button>
          </div>
        )}
      </SettingsGroup>
      <SettingsGroup title="Resources">
        <button type="button" className="settings-link-row" data-setting-id="documentation" onClick={() => onCommand("/docs")}>
          <span>Documentation</span>
          <ChevronRight size={12} aria-hidden="true" />
        </button>
        <button type="button" className="settings-link-row" data-setting-id="changelog" onClick={() => onCommand("/changelog")}>
          <span>Changelog</span>
          <ChevronRight size={12} aria-hidden="true" />
        </button>
      </SettingsGroup>
    </>
  );

  const paneContent: Record<PaneId, ReactNode> = {
    model: modelPane,
    permissions: permissionsPane,
    appearance: appearancePane,
    companion: companionPane,
    about: aboutPane,
  };
  const activePane = PANES.find((item) => item.id === pane) ?? PANES[0];

  return (
    <div className="settings-window" ref={rootRef}>
      <span className="settings-sr-only" role="status" aria-live="polite">{announcement}</span>
      <aside className="settings-sidebar" aria-label="Settings navigation">
        <div className="settings-sidebar-top" data-dialog-drag-handle>
          <button type="button" className="settings-close" aria-label="Close Settings" onClick={onClose}>
            <X size={12} aria-hidden="true" />
          </button>
          <label className="settings-search">
            <Search size={13} aria-hidden="true" />
            <input
              autoFocus
              type="search"
              value={query}
              placeholder="Search"
              aria-label="Search settings"
              onChange={(event) => { setQuery(event.target.value); setNavIndex(0); }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setNavIndex((index) => Math.min(index + 1, navItems.length - 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setNavIndex((index) => Math.max(index - 1, 0));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  chooseNav(activeNavIndex);
                }
              }}
            />
          </label>
        </div>
        <nav
          className="settings-nav"
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            const delta = event.key === "ArrowDown" ? 1 : -1;
            const nextIndex = Math.max(0, Math.min(navItems.length - 1, activeNavIndex + delta));
            setNavIndex(nextIndex);
            event.currentTarget.querySelectorAll<HTMLButtonElement>("button")[nextIndex]?.focus();
          }}
        >
          {normalizedQuery ? (
            results.length ? results.map((item, index) => {
              const itemPane = PANES.find((entry) => entry.id === item.pane) ?? PANES[0];
              const ItemIcon = itemPane.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="settings-nav-item result"
                  data-active={index === activeNavIndex || undefined}
                  onMouseEnter={() => setNavIndex(index)}
                  onFocus={() => setNavIndex(index)}
                  onClick={() => chooseNav(index)}
                >
                  <span className={`settings-nav-icon tone-${itemPane.id}`}><ItemIcon size={14} aria-hidden="true" /></span>
                  <span className="settings-nav-copy">
                    <span>{item.label}</span>
                    <small>{item.detail}</small>
                  </span>
                </button>
              );
            }) : <p className="settings-no-results">No Results</p>
          ) : PANES.map((item, index) => {
            const ItemIcon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="settings-nav-item"
                data-active={pane === item.id || undefined}
                data-kactive={(index === activeNavIndex && pane !== item.id) || undefined}
                aria-current={pane === item.id ? "page" : undefined}
                onMouseEnter={() => setNavIndex(index)}
                onFocus={() => setNavIndex(index)}
                onClick={() => setPane(item.id)}
              >
                <span className={`settings-nav-icon tone-${item.id}`}><ItemIcon size={14} aria-hidden="true" /></span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>
      <main className="settings-detail" aria-label={`${activePane.label} settings`}>
        <header className="settings-detail-head" data-dialog-drag-handle>
          <div>
            <h2>{activePane.label}</h2>
            <p>{activePane.subtitle}</p>
          </div>
        </header>
        <ScrollArea className="settings-detail-scroll">
          <div className="settings-detail-content">
            {paneContent[pane]}
          </div>
        </ScrollArea>
      </main>
    </div>
  );
}
