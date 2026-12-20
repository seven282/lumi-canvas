// v1.6.21 ScrollRow: one unified horizontal-scroll component
// for the whole app. The v1.6.20 ChipScrollRow floated its
// page arrows absolutely over the chip row and they drifted
// out of line (› beside the AI dialog's close button); the
// arrows are now in-flow flex siblings, vertically centred
// on the same row as the content by construction.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

function tsxFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) return tsxFiles(rel);
    return name.endsWith(".tsx") ? [rel] : [];
  });
}

describe("ScrollRow 统一横滑组件", () => {
  test("箭头与内容同行居中，不再绝对定位浮层", () => {
    const src = read("client/src/components/ui/ScrollRow.tsx");
    expect(src).toContain("export function ScrollRow");
    // Wrapper is a flex row; arrows self-centre beside the
    // scroll area instead of overlaying it.
    expect(src).toContain("flex min-w-0 items-center gap-1");
    expect(src).toContain("min-h-0 self-center");
    expect(src).toContain("<IconButton");
    expect(src).not.toContain("top-1/2");
    expect(src).not.toContain("-translate-y-1/2");
    // Ends keep their slot (invisible + disabled) so paging
    // never shifts the row sideways; both hide when it fits.
    expect(src).toContain("edges.overflow");
    expect(src).toContain("pointer-events-none opacity-0");
    expect(src).toContain("disabled={!enabled}");
    // Swipe/wheel stays; arrows page most of a screenful.
    expect(src).toContain("overflow-x-auto");
    expect(src).toContain("el.clientWidth * 0.8");
    expect(src).toContain("prefers-reduced-motion");
    expect(src).toContain("ResizeObserver");
    // Exported from the ui barrel like every primitive.
    expect(read("client/src/components/ui/index.ts")).toContain(
      'export { ScrollRow } from "./ScrollRow";',
    );
    // The old component is gone, not kept as a second shape.
    expect(read("client/src/components/ui/Controls.tsx")).not.toContain(
      "ChipScrollRow",
    );
  });

  test("全站横滑都走 ScrollRow，无裸 overflow-x-auto", () => {
    const sites = [
      "client/src/components/panels/AiChatComposer.tsx",
      "client/src/components/panels/ChatTemplateLibrary.tsx",
      "client/src/components/canvas/cards/CardTopBar.tsx",
      "client/src/components/chrome/MultiSelectBar.tsx",
      "client/src/components/panels/TimelinePanel.tsx",
      "client/src/components/panels/HistoryPanel.tsx",
      "client/src/components/panels/UiGenerate.tsx",
      "client/src/components/panels/UiFlowCheck.tsx",
      "client/src/components/panels/GenerationHistory.tsx",
    ];
    for (const file of sites) {
      expect(read(file), file).toContain("<ScrollRow");
      expect(read(file), file).not.toContain("overflow-x-auto");
    }
    // Nowhere else writes a horizontal scroll container.
    for (const file of tsxFiles("client/src")) {
      if (file.endsWith("ui/ScrollRow.tsx")) continue;
      expect(read(file), file).not.toContain("overflow-x-auto");
    }
  });

  test("深色工具栏用深色小箭头，时间线轨道不加箭头", () => {
    expect(read("client/src/components/canvas/cards/CardTopBar.tsx")).toContain(
      'tone="dark" size="sm"',
    );
    expect(read("client/src/components/chrome/MultiSelectBar.tsx")).toContain(
      'tone="dark" size="sm"',
    );
    expect(read("client/src/components/panels/TimelinePanel.tsx")).toContain(
      "arrows={false}",
    );
  });
});
