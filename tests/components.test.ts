// NOTE (review item 26): source-string assertions in this file
// are retained only where the text itself is the contract
// (copy honesty, one-function-one-entry, no duplicated chrome).
// Behaviour belongs in behavior-hooks-components.test.tsx and
// the pure-lib tests; do not add new source-grep assertions for
// things a behaviour test can prove.
// Component-engineering guardrails (v0.8.0): one UI library, one
// token source, Lucide-only icons, layered styles, App.tsx ratchet.
// These read source files so duplicated chrome cannot creep back.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CARD_COLORS, CARD_COLOR_RGB, ICON_SIZE, tintOf } from "../client/src/lib/tokens";
import { read, root } from "./source-read";



function walk(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}

const UI_COMPONENTS = [
  "Button", "IconButton", "DarkBarButton", "DarkBarDivider",
  "ToggleChip", "RowButton", "SwatchButton", "TileButton",
  "TextButton", "Pressable",
  "MenuItem", "MenuGroup", "MenuDivider", "ContextMenuItem",
  "DialogShell", "Input", "Textarea", "Select", "ColorInput",
  "Spinner", "EmptyState",
  "Toast", "Segmented", "AdvancedFold", "HelpSection",
  "Field", "Chip", "ChipRow",
];

describe("component library structure", () => {
  test("ui / canvas / panels / hooks / styles directories exist", () => {
    for (const dir of [
      "client/src/components/ui",
      "client/src/components/canvas",
      "client/src/components/panels",
      "client/src/hooks",
      "client/src/styles",
    ]) {
      expect(existsSync(join(root, dir))).toBe(true);
    }
    for (const f of ["tokens.css", "base.css", "motion.css", "components-utilities.css", "components-dialogs.css", "components-controls.css", "components-chrome.css", "components-forms.css", "chrome.css", "index.css"]) {
      expect(existsSync(join(root, "client/src/styles", f))).toBe(true);
    }
    // The old single-file stylesheet is gone; styles/ is the entry.
    expect(existsSync(join(root, "client/src/theme.css"))).toBe(false);
    expect(read("client/src/main.tsx")).toContain("./styles/index.css");
  });

  test("styles entry imports layers in cascade order", () => {
    const index = read("client/src/styles/index.css");
    const order = ["tokens.css", "base.css", "motion.css", "components-utilities.css", "components-dialogs.css", "components-controls.css", "components-chrome.css", "components-forms.css", "chrome.css"]
      .map((f) => index.indexOf(`./${f}`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test("no ui barrel; docs list every ui component", () => {
    // Review #350: direct module imports only, barrel deleted.
    expect(read("client/src/components/ui/index.ts")).not.toContain("from \"./");
    const docs = read("docs/COMPONENTS.md");
    for (const name of UI_COMPONENTS) {
      expect(docs).toContain(name);
    }
  });
});

describe("no duplicated chrome outside the library", () => {
  const appSide = [
    "client/src/App.tsx",
    ...walk("client/src/components/panels"),
    ...walk("client/src/components/canvas"),
    ...walk("client/src/components/chrome"),
  ].filter((f) => f.endsWith(".tsx"));

  test("callers use components, not raw ui class strings", () => {
    for (const file of appSide) {
      const src = read(file);
      for (const raw of [
        'className="ui-btn',
        'className="ui-icon-btn',
        'className="menu-item',
        'className="dark-bar-btn',
        'className="help-section',
        'className="ui-select',
        'className="ui-input',
        'className="menu-group"',
        'className="menu-divider"',
        "animate-spin",
      ]) {
        expect(src.includes(raw)).toBe(false);
      }
    }
  });

  test("round-2 modules exist and App imports them (no re-inlining)", () => {
    for (const f of [
      "client/src/lib/kind-meta.tsx",
      "client/src/lib/node-utils.ts",
      "client/src/lib/text-style.ts",
      "client/src/lib/prompt-pack.ts",
      "client/src/lib/export-pack.ts",
      "client/src/lib/comfy-workflow.ts",
      "client/src/lib/save-file.ts",
      "client/src/lib/overlay-canvas.ts",
      "client/src/lib/image-canvas.ts",
      "client/src/lib/drop-files.ts",
      "client/src/components/canvas/OverlaySvg.tsx",
      "client/src/components/panels/Minimap.tsx",
      "client/src/components/panels/GlobalSearch.tsx",
      "server/src/ui-design-build.ts",
      // v1.2.0 optimization modules: one home each, no re-inlining.
      "client/src/lib/cutout.ts",
      "client/src/lib/search-index.ts",
      "client/src/lib/image-cache.ts",
      "client/src/lib/generation-failure.ts",
      "client/src/lib/smart-assets.ts",
      "client/src/lib/ui-variants.ts",
      "client/src/lib/timeline-keyframes.ts",
      "client/src/components/ui/Form.tsx",
      "scripts/check-tokens.mjs",
    ]) {
      expect(existsSync(join(root, f))).toBe(true);
    }
    // Round 4+: App is composition only; round-2 modules are imported
    // by the chrome/hooks/cards that use them, never re-inlined.
    const allSrc = walk("client/src")
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .map((f) => read(f))
      .join("\n");
    for (const spec of ["lib/kind-meta", "lib/node-utils", "panels/GlobalSearch"]) {
      expect(allSrc).toContain(spec);
    }
    // The card-kind registry lives in exactly one place.
    const all = walk("client/src").filter((f) => /\.(ts|tsx)$/.test(f));
    const defs = all.filter((f) => read(f).includes("export const KIND_META"));
    expect(defs).toEqual(["client/src/lib/kind-meta.tsx"]);
    // Search syntax has one parser, shared by both search surfaces.
    const parsers = all.filter((f) => read(f).includes("export function parseSearchQuery"));
    expect(parsers).toEqual(["client/src/lib/search-index.ts"]);
  });

  test("round-3 modules exist and App imports them (no re-inlining)", () => {
    for (const f of [
      "client/src/lib/fields.ts",
      "client/src/lib/canvas-png.ts",
      "client/src/lib/image-tools.ts",
      "client/src/lib/anim-export.ts",
      "client/src/lib/app-shared.ts",
      "client/src/components/canvas/NodeCard.tsx",
      "client/src/components/panels/AnimSections.tsx",
      "client/src/components/panels/Inspector.tsx",
      "client/src/components/panels/AiPanels.tsx",
      "client/src/components/panels/BoardMenu.tsx",
      "client/src/components/panels/LayersPanel.tsx",
      "client/src/components/editor/EditorToolsDialog.tsx",
      "client/src/components/panels/AssetPanels.tsx",
      "client/src/components/panels/HistoryPanel.tsx",
      "client/src/components/panels/GenerateDialogs.tsx",
      "client/src/components/panels/ImageEditor.tsx",
      "client/src/components/panels/PngExportDialog.tsx",
      "client/src/components/panels/DataPanel.tsx",
      "server/src/shared.ts",
    ]) {
      expect(existsSync(join(root, f))).toBe(true);
    }
    const allSrc = walk("client/src")
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .map((f) => read(f))
      .join("\n");
    for (const spec of ["canvas/NodeCard", "panels/Inspector", "lib/fields"]) {
      expect(allSrc).toContain(spec);
    }
    // Big components and the form-fields macro live in exactly one place.
    const all = walk("client/src").filter((f) => /\.(ts|tsx)$/.test(f));
    for (const [needle, where] of [
      ["export const NodeCard = memo(function NodeCard", "client/src/components/canvas/NodeCard.tsx"],
      ["export const Inspector = memo(function Inspector(", "client/src/components/panels/Inspector.tsx"],
      ["export function ImageEditor", "client/src/components/panels/ImageEditor.tsx"],
      ["export const FIELDS", "client/src/lib/fields.ts"],
    ] as const) {
      expect(all.filter((f) => read(f).includes(needle))).toEqual([where]);
    }
    // Server helpers live in shared.ts; actions.ts only merges the
    // per-domain action modules (round 5).
    expect(read("server/src/actions.ts")).toContain('from "./actions/boards"');
    expect(read("server/src/actions/boards.ts")).toContain('from "../shared"');
    expect(read("server/src/shared.ts")).toContain("export async function nodeToOut");
  });

  test("App.tsx stays composition-sized (ratchet: only down)", () => {
    const lines = read("client/src/App.tsx").split("\n").length;
    expect(lines).toBeLessThanOrEqual(600);
  });

  test("round-4/5/6 modules exist and big files stay split (ratchets)", () => {
    for (const f of [
      // Round 4: chrome components + hooks
      "client/src/components/chrome/TopBar.tsx",
      "client/src/components/chrome/LeftRail.tsx",
      "client/src/components/chrome/ZoomBar.tsx",
      "client/src/components/chrome/ContextMenu.tsx",
      "client/src/components/chrome/CanvasWorld.tsx",
      "client/src/components/chrome/HelpDialog.tsx",
      "client/src/hooks/useCanvasUiState.ts",
      "client/src/hooks/useWorkspaceData.ts",
      "client/src/hooks/useCanvasPointer.ts",
      "client/src/hooks/useKeyboardShortcuts.ts",
      "client/src/hooks/useBoardActions.ts",
      "client/src/hooks/useExports.ts",
      "client/src/hooks/useGenerationQueue.ts",
      // Round 4: NodeCard by kind + Inspector by field group
      "client/src/components/canvas/cards/CardTopBar.tsx",
      "client/src/components/canvas/cards/CardBody.tsx",
      "client/src/components/canvas/cards/ShapeCardBody.tsx",
      "client/src/components/canvas/cards/AudioCardBody.tsx",
      "client/src/components/canvas/cards/TextCardBody.tsx",
      "client/src/components/canvas/cards/UiCardBody.tsx",
      "client/src/components/canvas/cards/GenericCardBody.tsx",
      "client/src/components/panels/inspector/InspectorSection.tsx",
      "client/src/components/panels/inspector/TextStyleSection.tsx",
      "client/src/components/panels/inspector/ShapeStyleSection.tsx",
      "client/src/components/panels/inspector/PropsSection.tsx",
      "client/src/components/panels/inspector/LockSection.tsx",
      "client/src/components/panels/inspector/ShotFramesSection.tsx",
      // Round 5: server actions by domain
      "server/src/actions/boards.ts",
      "server/src/actions/nodes.ts",
      "server/src/actions/media.ts",
      "server/src/actions/generation.ts",
      "server/src/actions/library.ts",
      "server/src/actions/ai.ts",
      "server/src/actions/ops.ts",
    ]) {
      expect(existsSync(join(root, f))).toBe(true);
    }
    const lineCount = (f: string) => read(f).split("\n").length;
    // v1.2.3 splits: composer + UI preview out, new pure libs in.
    for (const f of [
      "client/src/components/panels/AiChatComposer.tsx",
      "client/src/components/panels/UiPreview.tsx",
      "client/src/lib/canvas-groups.ts",
      "client/src/lib/generation-presets.ts",
      "client/src/lib/collections.ts",
      "client/src/lib/voice-align.ts",
      "client/src/lib/ui-font.ts",
    ]) {
      expect(existsSync(join(root, f))).toBe(true);
    }
    expect(lineCount("client/src/components/panels/AiPanels.tsx")).toBeLessThanOrEqual(720);
    // v1.2.4 splits: UI generate/prototype + inspector field row
    // out, constants centralised, new pure libs in.
    for (const f of [
      "client/src/components/panels/UiGenerate.tsx",
      "client/src/components/panels/inspector/FieldRow.tsx",
      "client/src/lib/constants.ts",
      "client/src/lib/style-presets.ts",
      "client/src/lib/asset-compare.ts",
      "client/src/lib/video-rhythm.ts",
      "client/src/lib/ui-glyphs.ts",
      "client/src/lib/minimap.ts",
    ]) {
      expect(existsSync(join(root, f))).toBe(true);
    }
    expect(lineCount("client/src/components/panels/UiDesign.tsx")).toBeLessThanOrEqual(1050);
    // v1.2.5 splits: NodeCard label/ports, generate extras, UI
    // checklist panel, bookmarks server domain, archived utils.
    for (const f of [
      "client/src/components/canvas/cards/CardLabel.tsx",
      "client/src/components/canvas/cards/CardPorts.tsx",
      "client/src/components/panels/GenerateExtras.tsx",
      "client/src/components/panels/UiChecklist.tsx",
      "client/src/lib/batch-edit.ts",
      "client/src/lib/prompt-template.ts",
      "client/src/lib/watermark.ts",
      "client/src/lib/ui-checklist.ts",
      "client/src/lib/music-suggest.ts",
      "server/src/actions/bookmarks.ts",
    ]) {
      expect(existsSync(join(root, f))).toBe(true);
    }
    expect(lineCount("client/src/components/canvas/NodeCard.tsx")).toBeLessThanOrEqual(470);
    expect(lineCount("server/src/actions/library.ts")).toBeLessThanOrEqual(450);
    // Types are centralised: snap-guide shape declared once.
    const types = read("client/src/lib/types.ts");
    expect(types).toContain("export interface SnapGuides");
    expect(types).toContain("export type BatchDialogMode");
    expect(lineCount("client/src/components/canvas/NodeCard.tsx")).toBeLessThanOrEqual(600);
    expect(lineCount("client/src/components/panels/Inspector.tsx")).toBeLessThanOrEqual(560);
    expect(lineCount("server/src/actions.ts")).toBeLessThanOrEqual(40);
    for (const d of ["boards", "nodes", "media", "generation", "library", "ai", "ops", "bookmarks"]) {
      expect(lineCount(`server/src/actions/${d}.ts`)).toBeLessThanOrEqual(600);
    }
    // App composes chrome + hooks; it defines no card/panel itself.
    const app = read("client/src/App.tsx");
    expect(app).toContain("./components/chrome/AppShell"); // #523 composition layers
    expect(read("client/src/components/chrome/AppShell.tsx").includes("TopBar")).toBe(true);
    expect(app).toContain("./hooks/useCanvasUiState");
    expect(app).not.toContain("export const NodeCard = memo(function NodeCard");
  });
});

describe("tokens and icons are single-source", () => {
  test("card palette defined once, rgb mirror complete", () => {
    const all = walk("client/src").filter((f) => /\.(ts|tsx)$/.test(f));
    const defs = all.filter((f) => read(f).includes("export const CARD_COLORS"));
    expect(defs).toEqual(["client/src/lib/tokens.ts"]);
    expect(Object.keys(CARD_COLOR_RGB).sort()).toEqual(Object.keys(CARD_COLORS).sort());
    expect(tintOf("orange", 0.5)).toBe("rgba(232,93,4, 0.5)");
    expect(tintOf("nope", 1)).toBe("rgba(232,93,4, 1)");
    // Ladder revised to the measured mainstream (item 31).
    expect(ICON_SIZE).toEqual({ badge: 11, xs: 13, sm: 15, md: 17, lg: 22, xl: 24 });
  });

  test("CSS variables live in tokens.css only", () => {
    for (const layer of ["base.css", "motion.css", "components-utilities.css", "components-dialogs.css", "components-controls.css", "components-chrome.css", "components-forms.css", "chrome.css"]) {
      const src = read(`client/src/styles/${layer}`);
      expect(/--accent\s*:/.test(src)).toBe(false);
      expect(/--radius-md\s*:/.test(src)).toBe(false);
    }
    const tokens = read("client/src/styles/tokens.css");
    for (const v of ["--accent:", "--radius-md:", "--dur-standard:", ":root.theme-dark", ":root.theme-light"]) {
      expect(tokens).toContain(v);
    }
  });

  test("icons come from lucide-react only", () => {
    const all = walk("client/src").filter((f) => f.endsWith(".tsx"));
    for (const file of all) {
      const src = read(file);
      for (const m of src.matchAll(/from "([^"]*(?:icon|Icon)[^"]*)"/g)) {
        expect(m[1]).toBe("lucide-react");
      }
    }
    // No hand-written SVG icons inside the ui library.
    for (const file of walk("client/src/components/ui")) {
      expect(read(file).includes("<svg")).toBe(false);
    }
  });
  test("API Key 无眼睛切换，始终遮蔽不回显 (v1.6.78)", () => {
    const src = read("client/src/components/panels/AiModelSettings.tsx");
    expect(src.includes("showKey")).toBe(false);
    expect(src.includes("EyeOff")).toBe(false);
    expect(src.includes('type="password"')).toBe(true);
  });
});
