// v1.6.29 UI token unification: colour / type / radius /
// shadow / spacing live in styles/tokens.css (JS mirror
// lib/tokens.ts), dark mode swaps token values only, and
// empty / loading / error states share one shape
// (EmptyState / SkeletonRows / SkeletonBlock). The gate in
// scripts/check-tokens.mjs enforces zero raw values; these
// tests pin the scale and the unified surfaces.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");
const walk = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
  );

describe("UI 令牌统一 v1.6.29", () => {
  test("字号阶梯：caption 11 为下限，label/body/title 齐全", () => {
    const tokens = read("client/src/styles/tokens.css");
    for (const decl of [
      "--text-caption: 11px",
      "--text-label: 13px",
      "--text-body: 15px",
      "--text-title: 22px",
      "--spacing: 4px",
    ])
      expect(tokens).toContain(decl);
    // No arbitrary font sizes left in components, and nothing
    // renders below the 11px caption floor via a class.
    for (const file of walk("client/src/components").filter((f) => f.endsWith(".tsx"))) {
      const src = read(file);
      expect(src).not.toMatch(/\btext-\[\d+(?:\.\d+)?px\]/);
    }
  });

  test("圆角/阴影阶梯在 @theme，深色只换阴影值", () => {
    const tokens = read("client/src/styles/tokens.css");
    for (const decl of [
      "--radius-xs: 6px",
      "--radius-control: 8px",
      "--radius-sm: 10px",
      "--radius-row: 12px",
      "--radius-md: 14px",
      "--radius-card: 16px",
      "--radius-lg: 20px",
      "--radius-xl: 24px",
      "--radius-full: 999px",
      "--shadow-xs:",
      "--shadow-sm:",
      "--shadow-md:",
      "--shadow-lg:",
      "--shadow-xl:",
      "--shadow-2xl:",
    ])
      expect(tokens).toContain(decl);
    // Dark theme overrides the shadow scale exactly once:
    // the theme class is the single source (item 33 deleted
    // the drifted @media prefers-color-scheme copies).
    expect(tokens.split("--shadow-md: 0 4px 16px rgb(0 0 0").length).toBe(2);
    expect(tokens).not.toContain("@media (prefers-color-scheme");
    for (const file of walk("client/src/components").filter((f) => f.endsWith(".tsx")))
      expect(read(file)).not.toMatch(/\brounded-(?:2xl|3xl)\b/);
  });

  test("语义色令牌：实底墨/遮罩/深色条/状态/分类，深浅成对", () => {
    const tokens = read("client/src/styles/tokens.css");
    for (const name of [
      "--on-solid:",
      "--on-solid-dim:",
      "--solid-fill:",
      "--overlay:",
      "--stage:",
      "--bar-bg:",
      "--bar-fg:",
      "--bar-danger:",
      "--favorite:",
      "--snap-guide:",
      "--selection-soft:",
      "--status-todo:",
      "--status-doing:",
      "--due-overdue:",
      "--cat-orange:",
      "--cat-violet:",
      "--cat-teal:",
    ])
      expect(tokens).toContain(name);
    // Category/status hues differ per theme (deepened on light).
    expect(tokens).toContain("--cat-violet: #7c5cd6");
    expect(tokens).toContain("--cat-violet: #a78bfa");
    // lib status/due tables read tokens, not pinned iOS hexes.
    expect(read("client/src/lib/card-status.ts")).toContain("var(--status-doing)");
    expect(read("client/src/lib/card-due.ts")).toContain("var(--due-overdue)");
    expect(read("client/src/lib/kanban.ts")).toContain("var(--status-none)");
  });

  test("组件层零原始色/调色板色，样式层零字面字号圆角", () => {
    for (const file of walk("client/src/components").filter((f) => f.endsWith(".tsx"))) {
      const src = read(file);
      expect(src).not.toMatch(/#[0-9a-fA-F]{6}\b/);
      expect(src).not.toMatch(
        /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d+)?(?:\/\d+)?\b/,
      );
    }
    for (const name of ["base.css", "motion.css", "components-utilities.css", "components-dialogs.css", "components-controls.css", "components-chrome.css", "components-forms.css", "chrome.css"]) {
      const css = read(`client/src/styles/${name}`);
      expect(css).not.toMatch(/#[0-9a-fA-F]{6}\b/);
      expect(css).not.toMatch(/\b(?:font-size|border-radius):\s*[0-9.]+px/);
    }
    // Swatch chrome + stored-content defaults: one JS source.
    const jsTokens = read("client/src/lib/tokens.ts");
    for (const name of ["SWATCH_RAINBOW", "SWATCH_NONE", "CONTENT_BRAND", "CONTENT_SHAPE_FILL"])
      expect(jsTokens).toContain(name);
  });

  test("空/加载/错误态统一：EmptyState + 骨架，不再手写", () => {
    const feedback = read("client/src/components/ui/Feedback.tsx");
    expect(feedback).toContain("export function SkeletonBlock");
    expect(feedback).toContain("export function FavoriteStar");
    expect(feedback).toContain("inline?: boolean");
    expect(feedback).toContain("actionAriaLabel");
    const unified: [string, string][] = [
      ["client/src/components/panels/HistoryPanel.tsx", "<SkeletonRows"],
      ["client/src/components/panels/DataPanel.tsx", "<SkeletonRows"],
      ["client/src/components/panels/OpsTab.tsx", "<SkeletonRows"],
      ["client/src/components/panels/LibraryPanel.tsx", "<SkeletonRows"],
      ["client/src/components/panels/SubjectPanel.tsx", "<SkeletonRows"],
      ["client/src/components/panels/PngExportDialog.tsx", "<SkeletonBlock"],
      ["client/src/components/panels/ImageEditor.tsx", "<SkeletonBlock"],
      ["client/src/components/panels/LayersPanel.tsx", "<EmptyState compact"],
      ["client/src/components/panels/TimelinePanel.tsx", "<EmptyState compact"],
      ["client/src/components/chrome/KanbanBoard.tsx", "<EmptyState compact"],
      ["client/src/components/chrome/GanttBoard.tsx", "<EmptyState compact"],
      ["client/src/components/chrome/CalendarBoard.tsx", "<EmptyState inline"],
      ["client/src/components/panels/BookmarkMenu.tsx", "actionAriaLabel=\"重新读取书签视角\""],
      ["client/src/components/panels/CardTemplatesPanel.tsx", "actionAriaLabel=\"重新读取卡片模板\""],
    ];
    for (const [file, marker] of unified) expect(read(file)).toContain(marker);
    // The hand-rolled spinner+text list loaders are gone.
    for (const file of [
      "client/src/components/panels/HistoryPanel.tsx",
      "client/src/components/panels/DataPanel.tsx",
      "client/src/components/panels/OpsTab.tsx",
      "client/src/components/panels/LibraryPanel.tsx",
    ])
      expect(read(file)).not.toContain("读取版本中…</p>");
  });

  test("收藏星统一 FavoriteStar，色板渐变统一常量", () => {
    for (const file of walk("client/src/components").filter((f) => f.endsWith(".tsx"))) {
      const src = read(file);
      expect(src).not.toContain("conic-gradient(#");
      expect(src).not.toContain('fill="#f59e0b"');
    }
    expect(read("client/src/components/panels/AssetRow.tsx")).toContain("<FavoriteStar");
    expect(read("client/src/components/canvas/cards/TextCardMenu.tsx")).toContain("SWATCH_RAINBOW");
  });
});
