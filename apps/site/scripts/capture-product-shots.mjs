#!/usr/bin/env node
// Captures the deterministic desktop product shots used on the marketing page.
// Start the desktop dev server first (`npm run dev` in apps/desktop), then run:
// npm run capture:product-shots -w @dxxpcode/site

import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, "..");
const outDir = process.env.PRODUCT_SHOT_OUT
  ? path.resolve(process.env.PRODUCT_SHOT_OUT)
  : path.join(siteRoot, "public", "product");
const desktopUrl = process.env.DXXPCODE_DESKTOP_URL ?? "http://127.0.0.1:5173";
const keepPng = process.argv.includes("--keep-png");

fs.mkdirSync(outDir, { recursive: true });

const chromeCandidates = [
  process.env.CHROME_PATH,
  "/opt/google/chrome/chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/home/ubuntu/.local/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const executablePath = chromeCandidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error("Chrome or Chromium was not found. Set CHROME_PATH to the browser executable.");
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);
const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const diffText = (lines) => lines.join("\n");

const workspaceEvents = [
  {
    type: "ready",
    version: "0.2.5",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    effort: "medium",
    mode: "ask",
    needsSetup: false,
    project: {
      name: "starlight-notes",
      languages: ["TypeScript", "Rust"],
      git: { branch: "fix/nested-export-paths", dirty: false },
    },
    commands: ["/new", "/settings", "/model", "/theme"],
  },
  { type: "session", id: "session-current", tokens: 12840 },
  {
    type: "sessions",
    items: [
      {
        id: "session-current",
        title: "Repair nested export paths",
        desc: `${today} · 18 msg`,
        task: "Run export verification and repair nested asset paths",
        files: ["Sources/AssetExporter.swift", "Sources/MarkdownRenderer.swift", "Tests/AssetExporterTests.swift"],
        status: "done",
      },
      {
        id: "session-search-index",
        title: "Add local search indexing",
        desc: `${today} · 9 msg`,
        status: "done",
      },
      {
        id: "session-sync-review",
        title: "Review sync conflict handling",
        desc: `${yesterday} · 14 msg`,
        status: "done",
      },
      {
        id: "session-backlinks",
        title: "Refactor note backlinks",
        desc: "2026-12-19 · 7 msg",
        status: "done",
        pinned: true,
      },
    ],
  },
  {
    type: "models",
    provider: "anthropic",
    items: ["claude-sonnet-4-5", "claude-opus-4-5", "claude-haiku-4-5"],
  },
];

const exporterDiff = diffText([
  "@@ -184,10 +184,15 @@",
  " struct AssetExporter {",
  "   func destination(for asset: Asset, in note: Note) -> URL {",
  '-    let components = note.path.split(separator: "/")',
  "-    return exportRoot.appending(components: components)",
  "+    let components = note.path",
  '+      .split(separator: "/")',
  "+      .map(String.init)",
  "+    return exportRoot",
  "+      .appendingPathComponent(note.folder)",
  "+      .appendingPathComponent(asset.filename)",
  "   }",
  " }",
  "@@ -228,8 +233,14 @@",
  "   func write(_ asset: Asset, to url: URL) throws {",
  "     let data = try encoder.encode(asset.payload)",
  "-    try data.write(to: url)",
  "+    let parent = url.deletingLastPathComponent()",
  "+    try fileManager.createDirectory(",
  "+      at: parent,",
  "+      withIntermediateDirectories: true",
  "+    )",
  "+    try data.write(to: url, options: .atomic)",
  "   }",
  "",
  "   func checksum(for asset: Asset) -> String {",
]);

const exporterTestsDiff = diffText([
  "@@ -88,8 +88,15 @@",
  " final class AssetExporterTests: XCTestCase {",
  "   func testNestedNoteAssetPath() throws {",
  "-    let url = exporter.destination(for: asset, in: nestedNote)",
  "-    XCTAssertEqual(url.lastPathComponent, asset.filename)",
  "+    let url = exporter.destination(for: asset, in: nestedNote)",
  "+    XCTAssertEqual(url.pathComponents.suffix(2), [",
  "+      nestedNote.folder,",
  "+      asset.filename,",
  "+    ])",
  "   }",
  " }",
  "@@ -118,6 +125,15 @@",
  "   func testMarkdownReferenceUsesExportedPath() throws {",
  "     let reference = renderer.renderAssetReference(asset, in: nestedNote)",
  "-    XCTAssertTrue(reference.contains(asset.filename))",
  "+    XCTAssertTrue(reference.contains(nestedNote.folder))",
  "+    XCTAssertTrue(reference.contains(asset.filename))",
  "+  }",
  "+",
  "+  func testExportCreatesMissingParentDirectory() throws {",
  "+    try exporter.write(asset, to: nestedURL)",
  "+    XCTAssertTrue(fileManager.fileExists(atPath: nestedURL.path))",
  "   }",
  " }",
]);

const rendererDiff = diffText([
  "@@ -132,7 +132,8 @@",
  " func renderAssetReference(_ asset: Asset, in note: Note) -> String {",
  '-  return "![\\(asset.alt)](\\(asset.filename))"',
  "+  let path = [note.folder, asset.filename].joined(separator: \"/\")",
  '+  return "![\\(asset.alt)](\\(path))"',
  " }",
]);

const diffReviewEvents = [
  {
    type: "user",
    text: "Run the export test suite, fix the failing nested asset-path case, and verify the result",
  },
  {
    type: "think",
    text: "The failing case is limited to exported asset destinations. I’ll reproduce it first, inspect the exporter and renderer, then verify the repair with the focused test suite.",
  },
  {
    type: "plan",
    plan: {
      summary: "Reproduce the nested-path failure, repair destination construction, add regression coverage, and rerun verification.",
      steps: [
        "Reproduce the failing nested asset-path test",
        "Inspect exporter and markdown-reference path handling",
        "Repair nested destinations and atomic writes",
        "Add regression coverage and verify the suite",
      ],
      stepStatus: ["completed", "completed", "completed", "completed"],
      collapsed: true,
    },
  },
  {
    type: "todo",
    items: [
      { id: "step-1", content: "Reproduce the failing nested asset-path test", status: "completed" },
      { id: "step-2", content: "Inspect exporter and markdown-reference path handling", status: "completed" },
      { id: "step-3", content: "Repair nested destinations and atomic writes", status: "completed" },
      { id: "step-4", content: "Add regression coverage and verify the suite", status: "completed" },
    ],
  },
  { type: "tool_start", tool: "run_command", input: { command: "swift test --filter AssetExporterTests" } },
  { type: "tool_end", tool: "run_command", result: { content: "1 failure: nested asset path omitted the note folder", isError: true } },
  {
    type: "text",
    text: "The failure is reproduced. The exporter drops the note’s folder when constructing nested asset destinations, so markdown references and file writes diverge.",
  },
  { type: "tool_start", tool: "read_file", input: { path: "Sources/AssetExporter.swift" } },
  { type: "tool_end", tool: "read_file", result: { content: "inspected destination construction and atomic write path" } },
  { type: "tool_start", tool: "read_file", input: { path: "Sources/MarkdownRenderer.swift" } },
  { type: "tool_end", tool: "read_file", result: { content: "inspected exported asset reference rendering" } },
  { type: "tool_start", tool: "edit_file", input: { path: "Sources/AssetExporter.swift" } },
  { type: "tool_end", tool: "edit_file", result: { content: "rebuilt nested destination construction" } },
  { type: "tool_start", tool: "edit_file", input: { path: "Sources/MarkdownRenderer.swift" } },
  { type: "tool_end", tool: "edit_file", result: { content: "rendered references from the exported destination" } },
  { type: "tool_start", tool: "edit_file", input: { path: "Tests/AssetExporterTests.swift" } },
  { type: "tool_end", tool: "edit_file", result: { content: "added regression coverage for nested notes" } },
  {
    type: "checkpoint",
    seq: 12,
    paths: ["Sources/AssetExporter.swift", "Sources/MarkdownRenderer.swift", "Tests/AssetExporterTests.swift"],
  },
  {
    type: "text",
    text: "The repair is in place. I’m rerunning the focused suite before returning the changes for review.",
  },
  { type: "tool_start", tool: "run_command", input: { command: "swift test --filter AssetExporterTests" } },
  { type: "tool_end", tool: "run_command", result: { content: "18 tests passed" } },
  {
    type: "text",
    text: "Verification passes (`swift test --filter AssetExporterTests`, 18 tests).\n\n- Rebuilt nested asset destinations around the note folder.\n- Made export writes create parent directories atomically.\n- Added regression coverage for nested notes and markdown references.\n\nThe three changed files are ready for review.",
  },
  {
    type: "done",
    result: {
      status: "completed",
      summary: "Nested export paths repaired and verified.",
      filesChanged: ["Sources/AssetExporter.swift", "Sources/MarkdownRenderer.swift", "Tests/AssetExporterTests.swift"],
      usage: { inputTokens: 11420, outputTokens: 1810 },
    },
  },
  {
    type: "diff_review",
    id: 3,
    path: "Sources/AssetExporter.swift",
    diff: exporterDiff,
  },
  {
    type: "diff_review",
    id: 4,
    path: "Tests/AssetExporterTests.swift",
    diff: exporterTestsDiff,
  },
  {
    type: "diff_review",
    id: 5,
    path: "Sources/MarkdownRenderer.swift",
    diff: rendererDiff,
  },
  { type: "idle" },
];

const events = [...workspaceEvents, ...diffReviewEvents];

const mockSource = `(() => {
  Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143 Safari/537.36' });
  const callbacks = new Map();
  const listeners = new Map();
  let nextCallback = 1;
  let nextEvent = 1;
  const params = new URLSearchParams(location.search);
  if (params.get('theme')) localStorage.setItem('theme', params.get('theme'));
  const allEvents = ${JSON.stringify(events)};
  const events = params.get('variant') === 'loop'
    ? allEvents
      .filter((event) => event.type !== 'diff_review')
      .map((event) => event.type === 'text' && String(event.text).includes('The three changed files are ready for review.')
        ? { ...event, text: String(event.text).replace('\\n\\nThe three changed files are ready for review.', '') }
        : event)
    : allEvents;
  const encoded = (() => {
    const bytes = new TextEncoder().encode(events.map((event) => JSON.stringify(event)).join('\\n') + '\\n');
    return [Array.from(bytes)];
  })();
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    transformCallback(callback) {
      const id = nextCallback++;
      callbacks.set(id, callback);
      return id;
    },
    unregisterCallback(id) {
      callbacks.delete(id);
    },
    invoke(cmd, args = {}) {
      if (cmd === 'plugin:event|listen') {
        const id = nextEvent++;
        listeners.set(id, { event: args.event, handler: args.handler });
        return Promise.resolve(id);
      }
      if (cmd === 'plugin:event|unlisten') {
        listeners.delete(args.eventId);
        return Promise.resolve(null);
      }
      if (cmd === 'ui_ready') return Promise.resolve(encoded);
      if (cmd === 'session_cwd') return Promise.resolve('/home/designer/starlight-notes');
      if (cmd === 'companion_status') return Promise.resolve({ running: false });
      if (cmd === 'plugin:updater|check') return Promise.resolve(null);
      if (cmd === 'pick_folder') return Promise.resolve(null);
      if (cmd === 'art_image') return Promise.resolve(null);
      return Promise.resolve(null);
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
})();`;

const captureStyle = `
  .app:not(.has-art) { background:
    radial-gradient(ellipse 84% 46% at 66% -8%, rgb(151 164 255 / 0.26), transparent 70%),
    radial-gradient(ellipse 70% 44% at 46% 108%, rgb(105 199 214 / 0.15), transparent 74%),
    linear-gradient(145deg, #f8f9fd 0%, #f2f5f8 52%, #eaf2f1 100%) !important; }
  html[data-theme="dark"] .app:not(.has-art) { background:
    radial-gradient(ellipse 82% 48% at 68% -8%, rgb(68 82 184 / 0.24), transparent 70%),
    radial-gradient(ellipse 58% 44% at 92% 88%, rgb(34 125 149 / 0.15), transparent 72%),
    linear-gradient(145deg, #11131a 0%, #10151a 52%, #101b19 100%) !important; }
  body::before { content:""; position:fixed; z-index:2147483647; left:47px; top:48px; width:54px; height:12px; pointer-events:none;
    background: radial-gradient(circle at 6px 6px, #ff5f57 5px, transparent 5.5px), radial-gradient(circle at 26px 6px, #febc2e 5px, transparent 5.5px), radial-gradient(circle at 46px 6px, #28c840 5px, transparent 5.5px); }
`;

function convertToWebp(name) {
  const probe = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" });
  if (probe.error) {
    console.warn("ffmpeg was not found; PNG captures were kept and WebP derivatives were not refreshed.");
    return;
  }
  const png = path.join(outDir, `${name}.png`);
  const variants = [
    { suffix: "", quality: "94", scale: null },
    { suffix: "-2560", quality: "93", scale: "2560:-1" },
    { suffix: "-1280", quality: "92", scale: "1280:-1" },
  ];
  for (const variant of variants) {
    const output = path.join(outDir, `${name}${variant.suffix}.webp`);
    const args = ["-hide_banner", "-loglevel", "error", "-y", "-i", png];
    if (variant.scale) args.push("-vf", `scale=${variant.scale}`);
    args.push("-c:v", "libwebp", "-quality", variant.quality, "-compression_level", "6", output);
    const result = spawnSync("ffmpeg", args, { stdio: "inherit" });
    if (result.status !== 0) throw new Error(`ffmpeg failed for ${output}`);
  }
  if (!keepPng) fs.unlinkSync(png);
}

const browser = await chromium.launch({
  executablePath,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

async function shoot(name, theme, focused, variant = "diff") {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 2,
    colorScheme: theme,
  });
  await context.addInitScript(mockSource);
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(`[${name}]`, msg.text());
  });
  const themeQuery = theme === "light" ? "&theme=light" : "";
  const variantQuery = variant === "loop" ? "&variant=loop" : "";
  await page.goto(`${desktopUrl}/?shot=diff${themeQuery}${variantQuery}`, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: captureStyle });
  await page.waitForTimeout(700);
  if (!focused) await page.locator(".agent-conversation").evaluate((el) => { el.scrollTop = 0; });
  if (focused) await page.getByLabel(/Open AssetExporter\.swift.*focused review/).click();
  await page.waitForTimeout(350);
  const output = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: output, fullPage: false });
  await context.close();
  convertToWebp(name);
  console.log(path.join(outDir, `${name}.webp`));
}

await shoot("workspace-dark", "dark", false);
await shoot("workspace-light", "light", false);
await shoot("loop-dark", "dark", false, "loop");
await shoot("loop-light", "light", false, "loop");
await shoot("review-dark", "dark", true);
await shoot("review-light", "light", true);
await browser.close();
