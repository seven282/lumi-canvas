// v1.3.3 round (review-driven): split the four largest files under
// 800 lines, entry-redundancy audit, bundle budget honesty (the SDK
// build has no code-splitting, so lazy dialogs cannot shrink the
// bundle — dead dependencies removed instead), and the only new
// feature: critical path + milestones inside the gantt dialog.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  criticalPath,
  durationDays,
  isMilestone,
  milestonePatch,
  milestoneState,
} from "../client/src/lib/card-critical";
import type { DepCard } from "../client/src/lib/card-deps";

const TODAY = "2026-12-19";
const card = (
  id: number,
  data: Record<string, string> = {},
  kind = "shot",
  title = `卡${id}`,
): DepCard => ({ id, kind, title, data });

describe("画布：关键路径", () => {
  test("按排期天数取最长依赖链，链序为前置在前", () => {
    const cards = [
      card(1, { start: "2026-12-01", due: "2026-12-05" }), // 5 天
      card(2, { start: "2026-12-06", due: "2026-12-07", dependsOn: "1" }), // 2 天
      card(3, { due: "2026-12-20", dependsOn: "2" }), // 1 天
      card(4, { start: "2026-12-01", due: "2026-12-03" }), // 3 天，旁支
      card(5, { due: "2026-12-20", dependsOn: "4" }), // 旁支合计 4 天
    ];
    const path = criticalPath(cards);
    expect(path.chain).toEqual([1, 2, 3]);
    expect(path.totalDays).toBe(8);
    expect(path.ids.has(2)).toBe(true);
    expect(path.ids.has(4)).toBe(false);
    expect(path.summary).toContain("关键路径 3 张卡");
  });
  test("无依赖链时不标任何卡，并说明怎么触发", () => {
    const path = criticalPath([card(1, { due: "2026-12-20" }), card(2, {})]);
    expect(path.chain).toEqual([]);
    expect(path.summary).toContain("还没有依赖链");
  });
  test("依赖已删除卡/成环的导入数据不崩、不无限递归", () => {
    const cards = [
      card(1, { dependsOn: "2,99" }),
      card(2, { dependsOn: "1" }),
      card(3, { dependsOn: "99" }),
    ];
    const path = criticalPath(cards);
    expect(path.chain.length).toBeGreaterThanOrEqual(2);
    expect(path.ids.has(99)).toBe(false);
  });
  test("工期口径：起止含两端，单日期/无日期按 1 天，坏日期按 1 天", () => {
    expect(durationDays(card(1, { start: "2026-12-01", due: "2026-12-01" }))).toBe(1);
    expect(durationDays(card(1, { start: "2026-12-01", due: "2026-12-10" }))).toBe(10);
    expect(durationDays(card(1, { due: "2026-12-10" }))).toBe(1);
    expect(durationDays(card(1, {}))).toBe(1);
    expect(durationDays(card(1, { start: "2026-02-31", due: "2026-12-10" }))).toBe(1);
  });
  test("画框不进关键路径", () => {
    const cards = [
      card(1, { due: "2026-12-20" }, "frame"),
      card(2, { due: "2026-12-21", dependsOn: "1" }),
    ];
    expect(criticalPath(cards).chain).toEqual([]);
  });
});

describe("画布：里程碑", () => {
  test("标记/取消标记的补丁与判定", () => {
    expect(isMilestone({ milestone: "1" })).toBe(true);
    expect(isMilestone({ milestone: "" })).toBe(false);
    expect(isMilestone({})).toBe(false);
    expect(milestonePatch(true)).toEqual({ milestone: "1" });
    expect(milestonePatch(false)).toEqual({ milestone: "" });
  });
  test("达成/逾期/下一个里程碑汇总", () => {
    const cards = [
      card(1, { milestone: "1", due: "2026-12-10", status: "done" }, "shot", "定稿"),
      card(2, { milestone: "1", due: "2026-12-15" }, "shot", "送审"),
      card(3, { milestone: "1", due: "2026-12-25" }, "shot", "上线"),
      card(4, { due: "2026-12-25" }),
    ];
    const state = milestoneState(cards, TODAY);
    expect(state.milestones.map((c) => c.id)).toEqual([1, 2, 3]);
    expect(state.doneCount).toBe(1);
    expect(state.overdueCount).toBe(1);
    expect(state.next?.id).toBe(3);
    expect(state.summary).toContain("里程碑 1/3 已达成");
    expect(state.summary).toContain("下一个「上线」2026-12-25");
  });
  test("没有里程碑时说明标记入口在甘特每行", () => {
    const state = milestoneState([card(1, { due: "2026-12-25" })], TODAY);
    expect(state.summary).toContain("还没有里程碑");
    expect(state.next).toBeNull();
  });
});

describe("工程：审查拆分护栏", () => {
  const lines = (path: string) =>
    readFileSync(new URL(`../${path}`, import.meta.url), "utf8").split("\n")
      .length;
  test("审查点名的四个文件都在 800 行内", () => {
    expect(lines("client/src/components/panels/ImageEditor.tsx")).toBeLessThan(800);
    expect(lines("client/src/hooks/useExports.ts")).toBeLessThan(800);
    expect(lines("client/src/hooks/useBoardActions.ts")).toBeLessThan(800);
    expect(lines("client/src/components/chrome/TopBar.tsx")).toBeLessThan(800);
  });
  test("拆出的模块也都在 800 行内", () => {
    for (const path of [
      "client/src/components/chrome/TopBarExportMenu.tsx",
      "client/src/components/chrome/TopBarMoreMenu.tsx",
      "client/src/hooks/useExportDocs.ts",
      "client/src/hooks/useExportCode.ts",
      "client/src/hooks/useBoardMutations.ts",
      "client/src/hooks/useBoardLayout.ts",
      "client/src/hooks/useBoardFocus.ts",
      "client/src/hooks/useImageEditor.ts",
      "client/src/lib/card-critical.ts",
    ]) {
      expect(lines(path)).toBeLessThan(800);
    }
  });
  test("关键路径与里程碑只在甘特对话框出现，不新增入口", () => {
    const gantt = readFileSync(
      new URL("../client/src/components/chrome/GanttBoard.tsx", import.meta.url),
      "utf8",
    );
    expect(gantt).toContain("criticalPath");
    expect(gantt).toContain("milestonePatch");
    const topBarMore = readFileSync(
      new URL(
        "../client/src/components/chrome/TopBarMoreMenu.tsx",
        import.meta.url,
      ),
      "utf8",
    );
    expect(topBarMore).not.toContain("关键路径");
    expect(topBarMore).not.toContain("里程碑");
  });
});
