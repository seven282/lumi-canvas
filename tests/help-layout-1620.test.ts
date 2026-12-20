// v1.6.20 help layout: content split by feature into
// title + one short explanation + optional keys, searchable,
// only the first group expanded by default. Replaces the old
// 24 wall-of-text sections (one paragraph packing many
// features, duplicates across sections).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  HELP_GROUPS,
  countHelpItems,
  filterHelpGroups,
} from "../client/src/lib/help-content";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("使用帮助内容布局", () => {
  test("按功能分组，每条一句话说明，旧的合并长节已拆开", () => {
    expect(HELP_GROUPS.length).toBeGreaterThanOrEqual(8);
    expect(countHelpItems(HELP_GROUPS)).toBeGreaterThanOrEqual(40);
    const titles = HELP_GROUPS.map((g) => g.title);
    // The old first section packed five features into one title.
    expect(titles).not.toContain("图形、层级、音频、时间线、主体");
    expect(titles).toContain("快速上手");
    expect(titles).toContain("时间线与视频");
    // Group ids and item titles are unique (React keys / folds).
    expect(new Set(HELP_GROUPS.map((g) => g.id)).size).toBe(HELP_GROUPS.length);
    for (const group of HELP_GROUPS) {
      expect(group.items.length).toBeGreaterThan(0);
      const itemTitles = group.items.map((i) => i.title);
      expect(new Set(itemTitles).size).toBe(itemTitles.length);
      for (const item of group.items) {
        expect(item.title.length).toBeGreaterThan(0);
        // One short sentence per item (v1.6.26 slimmed: 7611 ->
        // ~1000 chars total, one line each) — no wall of text.
        expect(item.body.length).toBeLessThanOrEqual(32);
      }
    }
  });

  test("重复说明只保留一处（锁脸 / 收藏入口）", () => {
    const bodies = HELP_GROUPS.flatMap((g) => g.items.map((i) => i.body));
    const lockFace = bodies.filter((b) => b.includes("不能锁脸"));
    expect(lockFace.length).toBe(1);
  });

  test("搜索过滤：空查询全量，关键词命中条目，多词须全中", () => {
    expect(filterHelpGroups("")).toBe(HELP_GROUPS);
    expect(filterHelpGroups("   ")).toBe(HELP_GROUPS);
    const cutout = filterHelpGroups("抠图");
    expect(countHelpItems(cutout)).toBeGreaterThan(0);
    expect(
      cutout.some((g) => g.items.some((i) => i.title.includes("抠图"))),
    ).toBe(true);
    // Every term must match within one item (or its group title).
    expect(filterHelpGroups("抠图 不存在的词xyz").length).toBe(0);
    expect(filterHelpGroups("不存在的词xyz").length).toBe(0);
    // Group-title match keeps the whole group.
    const timeline = filterHelpGroups("时间线与视频");
    expect(timeline.length).toBe(1);
    expect(timeline[0]?.items.length).toBe(
      HELP_GROUPS.find((g) => g.id === "timeline")?.items.length,
    );
    // Keys are searchable too.
    expect(countHelpItems(filterHelpGroups("Ctrl+K"))).toBeGreaterThan(0);
  });

  test("弹窗有搜索框，默认只展开第一节，字号行高统一", () => {
    const dialog = read("client/src/components/chrome/HelpDialog.tsx");
    expect(dialog).toContain('aria-label="搜索帮助"');
    expect(dialog).toContain("filterHelpGroups(query)");
    // Default open set is exactly the first group, reset per open.
    expect(dialog).toContain("new Set([HELP_GROUPS[0]?.id");
    expect(dialog).toContain("resetToFirstGroup");
    // Searching opens matching groups; empty result has a way back.
    expect(dialog).toContain("setOpenGroups(new Set(groups.map((g) => g.id)))");
    expect(dialog).toContain("没找到相关帮助");
    expect(dialog).toContain("清空搜索");
    // One type scale for item title/body, keys as kbd chips.
    expect(dialog).toContain("text-sm font-medium leading-6");
    expect(dialog).toContain("text-sm leading-6 text-[var(--dim)]");
    expect(dialog).toContain('className="kbd"');
    // No hard-coded help paragraphs left in the dialog.
    expect(dialog).not.toContain("<HelpSection title=");
  });

  test("HelpSection 受控展开并显示条数", () => {
    const controls = read("client/src/components/ui/Controls.tsx");
    expect(controls).toContain("open={props.open}");
    expect(controls).toContain("onToggle");
    expect(controls).toContain("props.hint");
  });
});

describe("对话框 chips 行左右翻页箭头", () => {
  test("ScrollRow：保留横滑，箭头翻页且到头占位隐藏 (v1.6.21)", () => {
    const controls = read("client/src/components/ui/ScrollRow.tsx");
    expect(controls).toContain("export function ScrollRow");
    // Horizontal swipe/wheel scrolling stays.
    expect(controls).toContain("overflow-x-auto");
    expect(controls).toContain("onScroll={syncEdges}");
    // Arrows page by most of a screenful, smooth unless reduced motion.
    expect(controls).toContain("el.scrollBy({");
    expect(controls).toContain("el.clientWidth * 0.8");
    expect(controls).toContain("prefers-reduced-motion");
    // Arrows render only on overflow; at an end the arrow
    // keeps its slot invisible so the row never jumps.
    expect(controls).toContain("showArrows && arrow(-1, edges.left)");
    expect(controls).toContain("showArrows && arrow(1, edges.right)");
    expect(controls).toContain("pointer-events-none opacity-0");
    // In-flow siblings centred on the row, never absolute
    // overlays that can drift out of line with the chips.
    expect(controls).toContain("self-center");
    expect(controls).not.toContain("top-1/2");
    expect(controls).toContain('向${dir < 0 ? "左" : "右"}翻页');
    expect(controls).toContain("ChevronLeft");
    expect(controls).toContain("ChevronRight");
    // Ends re-sync on resize / content change, not just scroll.
    expect(controls).toContain("ResizeObserver");
  });

  test("对话框两行 chips 都用 ScrollRow，不再裸横滑 (v1.6.21)", () => {
    const library = read("client/src/components/panels/ChatTemplateLibrary.tsx");
    expect(library).toContain('<ScrollRow label="模板快捷标签">');
    const composer = read("client/src/components/panels/AiChatComposer.tsx");
    expect(composer).toContain('<ScrollRow label="AI 快捷标签"');
    // The old bare scrolling row in the composer is gone.
    expect(composer).not.toContain(
      "no-scrollbar scroll-fade-x mt-2 flex items-center gap-2 overflow-x-auto",
    );
  });
});
