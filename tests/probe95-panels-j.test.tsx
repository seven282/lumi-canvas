// Precise panel sequences (v1.6.95): GenerationQueue
// finished/failed/cancelled states, DataPanel trash /
// activity / backup / ops tabs, GlobalSearch commands.
import { describe, expect, test } from "bun:test";
import {
  clickAllButtons, clickLabel, mount95, openFolds, setInput, wait,
} from "./probe95-drive";
import { richNodes } from "./probe-fixtures";
import { GenerationQueue } from "../client/src/components/chrome/GenerationQueue";
import { DataPanel } from "../client/src/components/panels/DataPanel";
import { GlobalSearch } from "../client/src/components/panels/GlobalSearch";

const item = (key: string, status: string, extra = {}) => ({
  key, nodeId: 1, title: `任务${key}`, status,
  instruction: "生成", attempts: 1, ...extra,
});

describe("GenerationQueue 状态", () => {
  test("完成含失败重试、取消、展开明细", async () => {
    const m = await mount95("GenerationQueue", GenerationQueue, {
      batchCancelRef: { current: false },
      batchSkipRef: { current: new Set() },
      queueExpanded: true,
      queueNow: Date.now(),
      runGenerationQueue: async () => new Map(),
      batchGen: {
        label: "批量生成", total: 4, done: 3, current: "",
        failed: [{ id: 2, title: "任务b" }],
        finished: true, cancelled: false,
        startedAt: Date.now() - 5000,
        items: [
          item("a", "done"),
          item("b", "failed", {
            priority: "收藏优先", errorLabel: "超时",
            errorHint: "稍后重试", errorFallback: "换说法",
          }),
          item("c", "cancelled"),
          item("d", "waiting"),
        ],
      },
    });
    try {
      expect(m.probe.text()).toContain("完成");
      expect(await clickLabel(m.probe, "重试生成队列里失败的任务")).toBe(true);
      await wait(m.probe, 80);
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
    } finally { m.dispose(); }

    const cancelled = await mount95("GenerationQueue", GenerationQueue, {
      batchCancelRef: { current: false },
      batchSkipRef: { current: new Set() },
      queueExpanded: true, queueNow: Date.now(),
      runGenerationQueue: async () => new Map(),
      batchGen: {
        label: "逐镜生成", total: 2, done: 1, current: "",
        failed: [], finished: true, cancelled: true,
        startedAt: Date.now() - 3000,
        items: [item("a", "done"), item("b", "cancelled")],
      },
    });
    try {
      expect(cancelled.probe.text()).toContain("已取消");
      await clickAllButtons(cancelled.probe);
      await wait(cancelled.probe, 60);
    } finally { cancelled.dispose(); }

    const running = await mount95("GenerationQueue", GenerationQueue, {
      batchCancelRef: { current: false },
      batchSkipRef: { current: new Set() },
      queueExpanded: true, queueNow: Date.now(),
      runGenerationQueue: async () => new Map(),
      batchGen: {
        label: "批量生成", total: 3, done: 1, current: "任务b",
        failed: [], finished: false, cancelled: false,
        startedAt: Date.now() - 2000,
        items: [
          item("a", "done"), item("b", "running"), item("c", "waiting"),
        ],
      },
    });
    try {
      await clickAllButtons(running.probe);
      await wait(running.probe, 60);
    } finally { running.dispose(); }
  }, 60000);
});

describe("DataPanel 页签", () => {
  const base = {
    activeBoardId: 1, activeBoardName: "小鹿lumi",
    autoBackup: { enabled: true, intervalMin: 30, lastAt: Date.now() - 7200_000 },
    backupBusy: false, offlineQueueCount: 2,
    perf: {
      openMs: 1200, nodeCount: 300, imageCount: 150,
      visibleCount: 80, smoothMode: true,
    },
  };
  for (const tab of ["trash", "activity", "backup", "ops"] as const) {
    test(`${tab} 页签逐项`, async () => {
      const m = await mount95("DataPanel", DataPanel, { ...base, tab });
      try {
        await wait(m.probe, 150);
        await openFolds(m.probe);
        await clickAllButtons(m.probe);
        await wait(m.probe, 150);
        await clickAllButtons(m.probe);
        await wait(m.probe, 100);
      } finally { m.dispose(); }
    }, 90000);
  }
});

describe("GlobalSearch 命令", () => {
  test("命令搜索、卡片搜索、键盘选择", async () => {
    const nodes = richNodes();
    let ran = 0;
    const m = await mount95("GlobalSearch", GlobalSearch, {
      nodes,
      boards: [
        { id: 1, name: "小鹿lumi", rev: 1, createdAt: "", updatedAt: "" },
        { id: 2, name: "别的项目", rev: 1, createdAt: "", updatedAt: "" },
      ],
      activeBoardId: 1,
      recent: [{
        boardId: 1, nodeId: nodes[0]?.id ?? 1,
        title: nodes[0]?.title ?? "卡", kind: "image", ts: Date.now(),
      }],
      readOnly: false,
      commands: [
        { label: "导出资产包", keywords: "export zip", run: () => { ran++; } },
        { label: "新建镜头卡", keywords: "shot", run: () => { ran++; } },
      ],
    });
    try {
      await wait(m.probe, 100);
      await setInput(m.probe, "搜索", "导出");
      await wait(m.probe, 80);
      expect(m.probe.text()).toContain("导出资产包");
      await clickLabel(m.probe, "导出资产包");
      await wait(m.probe, 60);
      expect(ran).toBeGreaterThan(0);
      await setInput(m.probe, "搜索", "小鹿");
      await wait(m.probe, 80);
      await clickAllButtons(m.probe);
      await wait(m.probe, 80);
    } finally { m.dispose(); }
  }, 90000);
});
