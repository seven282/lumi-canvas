// v1.4.0 round (review-driven): the fourteen >600-line files split
// under the tightened 600-line cap, plus the two planned features —
// 画布性能剖析面板 (3s frame sampling in 运行状态) and 生成成本统计
// (generation counts by day/orientation/board, no invented money).
import { describe, expect, test } from "bun:test";
import { read, root } from "./source-read";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { frameStats } from "../client/src/lib/perf-profile";
import {
  assembleGenerationStats,
  generationDayKey,
} from "../server/src/generation-stats";


describe("工程：600 行上限", () => {
  test("全部源文件 ≤600 行，目录护栏已收紧到 600", () => {
        const walk = (dir: string): string[] =>
      readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
      );
    const files = [...walk("client/src"), ...walk("server/src")].filter((f) =>
      /\.(ts|tsx)$/.test(f),
    );
    expect(files.length).toBeGreaterThan(310);
    for (const f of files) {
      expect(read(f).split("\n").length - 1, f).toBeLessThanOrEqual(600);
    }
    const lint = read("scripts/lint-file-ratchets.mjs"); // #521 ratchets split out of lint.mjs
    expect(lint).toContain('["client/src/components/", 600]');
    expect(lint).toContain('["client/src/hooks/", 600]');
    expect(lint).toContain('["client/src/lib/", 600]');
    expect(lint).toContain('["server/src/actions/", 600]');
    expect(lint).toContain('["server/src/", 600]');
    expect(lint).not.toContain(", 700]");
    expect(lint).not.toContain(", 650]");
  });

  test("拆出的新模块存在且原文件再导出/引用（不回填）", () => {
    expect(read("client/src/lib/animation.ts")).toContain(
      'export * from "./anim-encode"',
    );
    expect(read("client/src/lib/video.ts")).toContain(
      'export * from "./video-audio"',
    );
    // v1.7.10 dedup: re-export shims removed; consumers import split modules directly.
    expect(read("client/src/hooks/useUiDesignEditor.ts")).toContain(
      'from "../lib/ui-critique-fix"',
    );
    expect(read("client/src/lib/kind-meta.tsx")).toContain(
      "...ADAPTER_KIND_META",
    );
    expect(read("client/src/components/panels/AssetPanels.tsx")).toContain(
      'from "./CardTemplatesPanel"',
    );
    expect(read("client/src/components/chrome/TimelineDock.tsx")).toContain(
      'from "../panels/TimelinePreview"',
    );
    expect(read("client/src/components/panels/DataPanel.tsx")).toContain(
      "<OpsTab",
    );
    expect(read("client/src/components/panels/AssetPanels.tsx")).toContain(
      "<AssetRow",
    );
    expect(read("client/src/components/panels/UiDesign.tsx")).toContain(
      "<UiDesignAiTab",
    );
    expect(read("client/src/components/panels/AiChatComposer.tsx")).toContain(
      "<AiChatResult",
    );
    expect(read("server/src/actions/ai.ts")).toContain("...aiUiActions");
    expect(read("client/src/hooks/useImageEditor.ts")).toContain(
      "paintBrushStrokes",
    );
    expect(read("client/src/components/canvas/cards/CardTopBar.tsx")).toContain(
      'from "./CardTopBarProps"',
    );
    expect(read("client/src/hooks/useCanvasPointer.ts")).toContain(
      "CanvasPointerProps",
    );
  });

  // v1.4.3: parse BUDGET instead of pinning exact strings — v1.4.1
  // raised the JS budget in check-bundle but this pinned expectation
  // was not synced, turning CI red. Caps still guard against silent
  // budget growth; the exact current values live in optimize-143.
  test("包体积预算：解析 BUDGET 并守上限（不再钉死旧字符串）", () => {
    const bundle = read("scripts/check-bundle.mjs");
    const m = bundle.match(
      /const BUDGET = \{ js: ([\d_]+), css: ([\d_]+), total: ([\d_]+) \}/,
    );
    expect(m).not.toBeNull();
    const num = (s: string) => Number(s.replaceAll("_", ""));
    const budget = {
      js: num(m?.[1] ?? "0"),
      css: num(m?.[2] ?? "0"),
      total: num(m?.[3] ?? "0"),
    };
    expect(budget.js).toBeGreaterThan(0);
    expect(budget.js).toBeLessThanOrEqual(1_715_000);
    expect(budget.css).toBeLessThanOrEqual(112_000);
    expect(budget.total).toBeLessThanOrEqual(1_823_500);
    expect(budget.total).toBeLessThanOrEqual(budget.js + budget.css);
  });
});

describe("画布性能剖析：帧统计", () => {
  test("60fps 平稳帧判流畅", () => {
    const s = frameStats(Array.from({ length: 180 }, () => 16.7));
    expect(s.frames).toBe(180);
    expect(s.fps).toBeGreaterThan(55);
    expect(s.jankFrames).toBe(0);
    expect(s.level).toBe("ok");
  });

  test("慢帧与卡顿帧判卡顿并给流畅模式建议", () => {
    const s = frameStats([16, 16, 120, 90, 60, 16, 200, 80]);
    expect(s.jankFrames).toBe(5);
    expect(s.worstMs).toBe(200);
    expect(s.level).toBe("high");
    expect(s.advice).toContain("流畅模式");
  });

  test("P95 取尾部帧，异常采样被过滤", () => {
    const deltas = [...Array.from({ length: 95 }, () => 10), 100, 100, 100, 100, 100, -5, 5000, Number.NaN];
    const s = frameStats(deltas);
    expect(s.frames).toBe(100);
    expect(s.p95Ms).toBe(10);
    expect(s.worstMs).toBe(100);
  });

  test("无采样时提示拖动画布再测", () => {
    const s = frameStats([]);
    expect(s.frames).toBe(0);
    expect(s.level).toBe("warn");
    expect(s.advice).toContain("采样不足");
  });

  test("剖析与成本统计同在运行状态一个入口", () => {
    const ops = read("client/src/components/panels/OpsTab.tsx");
    expect(ops).toContain("性能剖析");
    expect(ops).toContain("生成成本统计");
    expect(ops).toContain("requestAnimationFrame");
    expect(read("client/src/lib/help-content.ts")).toContain(
      "性能剖析",
    );
  });
});

describe("生成成本统计：聚合", () => {
  const now = Date.UTC(2026, 11, 19, 4, 0, 0); // 上海 12:00

  test("今天/近7天/近30天与方向、项目排行", () => {
    const stats = assembleGenerationStats({
      sampled: 5, today: 2, last7Days: 3, last30Days: 4,
      byOrientation: [{ orientation: "portrait", count: 3 }, { orientation: "landscape", count: 1 }, { orientation: "square", count: 1 }],
      dayCounts: new Map([["2026-12-19", 2], ["2026-12-18", 1]]),
      byBoard: [{ boardId: 1, count: 3 }, { boardId: 2, count: 2 }],
    }, { 1: "小鹿lumi", 2: "青禾健康" }, now, 480);
    expect(stats.sampled).toBe(5);
    expect(stats.today).toBe(2);
    expect(stats.last7Days).toBe(3);
    expect(stats.last30Days).toBe(4);
    expect(stats.byOrientation[0]).toEqual({ orientation: "portrait", count: 3 });
    expect(stats.byBoard[0]).toEqual({ boardId: 1, boardName: "小鹿lumi", count: 3 });
    expect(stats.byDay).toHaveLength(14);
    expect(stats.byDay[13]).toEqual({ day: "2026-12-19", count: 2 });
    expect(stats.byDay[0]?.day).toBe("2026-12-06");
  });

  test("时区偏移决定今天的边界", () => {
    const ms = Date.UTC(2026, 11, 18, 17, 30);
    expect(generationDayKey(ms, 480)).toBe("2026-12-19");
    expect(generationDayKey(ms, 0)).toBe("2026-12-18");
  });

  test("已删除项目与空记录如实呈现", () => {
    const stats = assembleGenerationStats({ sampled: 1, today: 1, last7Days: 1, last30Days: 1, byOrientation: [{ orientation: "square", count: 1 }], dayCounts: new Map(), byBoard: [{ boardId: 99, count: 1 }] }, {}, now, 480);
    expect(stats.byBoard[0]?.boardName).toBe("已删除项目");
    const empty = assembleGenerationStats({ sampled: 0, today: 0, last7Days: 0, last30Days: 0, byOrientation: [], dayCounts: new Map(), byBoard: [] }, {}, now, 480);
    expect(empty.today).toBe(0);
    expect(empty.byDay.every((d) => d.count === 0)).toBe(true);
  });

  test("服务端动作已注册且不估算金额", () => {
    const gen = read("server/src/actions/generation.ts");
    expect(gen).toContain("generationStats: defineAction");
    expect(gen).toContain("不估算金额");
    expect(read("client/src/components/panels/OpsTab.tsx")).toContain(
      "按生成次数计",
    );
  });
});
