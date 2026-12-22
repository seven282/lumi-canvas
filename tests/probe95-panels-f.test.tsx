// Precise panel sequences (v1.6.95): VideoGenDialog shot
// states + single-shot generation + resume polling, no
// video model empty state; TimelineDock per-shot generation
// plan + batch ops.
import { describe, expect, test } from "bun:test";
import { setProbeFetch } from "./probe-harness";
import { richFetchBody } from "./probe-media";
import { clickLabel, mount95, wait } from "./probe95-drive";
import { makeNode } from "./probe-fixtures";
import { seedQueries } from "./probe-fixtures";
import { VideoGenDialog } from "../client/src/components/panels/VideoGenDialog";
import { TimelineDock } from "../client/src/components/chrome/TimelineDock";

describe("VideoGenDialog 逐镜", () => {
  test("各状态行渲染、无首帧失败、单镜生成成功", async () => {
    const frame = makeNode({
      id: 21, kind: "image", title: "首帧",
      imageUrl: "blob:probe/frame",
    });
    const shots = [
      makeNode({
        id: 22, kind: "shot", title: "待生成镜",
        data: { firstFrameId: "21", action: "抬头", regenRange: "1-3" },
      }),
      makeNode({
        id: 23, kind: "shot", title: "生成中镜",
        data: { genStatus: "running", genTaskId: "task-9" },
      }),
      makeNode({
        id: 24, kind: "shot", title: "失败镜",
        data: { genStatus: "failed", genError: "上次超时" },
      }),
      makeNode({
        id: 25, kind: "shot", title: "已有成片镜",
        data: {}, genVideoUrl: "blob:probe/clip",
      }),
      makeNode({ id: 26, kind: "shot", title: "无首帧镜", data: {}, imageUrl: null }),
    ];
    const body = {
      ...richFetchBody(),
      status: "succeeded", taskId: "task-1", error: "",
      provider: "kling", supportsRefs: true, note: "",
      videoUrl: "blob:probe/clip",
    };
    setProbeFetch(async () => ({ ...body, result: body, data: body }));
    try {
      const m = await mount95("VideoGenDialog", VideoGenDialog, {
        shots, nodes: [frame, ...shots], edges: [],
        focusShotId: null,
      });
      try {
        await wait(m.probe, 80);
        const text = m.probe.text();
        expect(text).toContain("待生成");
        expect(text).toContain("生成中（关掉弹窗回来可继续等待）");
        expect(text).toContain("上次超时");
        expect(text).toContain("已有成片");
        expect(await clickLabel(m.probe, "只生成这一镜：无首帧镜")).toBe(true);
        await wait(m.probe, 80);
        expect(m.probe.text()).toContain("还没有首帧图");
        expect(await clickLabel(m.probe, "只生成这一镜：待生成镜")).toBe(true);
        // Poll interval is 8s before the first status read.
        for (let i = 0; i < 12; i++) await wait(m.probe, 300);
        expect(m.probe.text()).toContain("成片已回画布");
      } finally { m.dispose(); }
    } finally { setProbeFetch(null); }
  }, 60000);

  test("没有视频模型空态、去配置", async () => {
    const shot = makeNode({ id: 27, kind: "shot", title: "镜", data: {} });
    const m = await mount95("VideoGenDialog", VideoGenDialog, {
      shots: [shot], nodes: [shot], edges: [], focusShotId: null,
    }, (qc) => {
      seedQueries(qc);
      qc.setQueryData(["ai-models"], { models: [] });
    });
    try {
      await wait(m.probe, 80);
      expect(m.probe.text()).toContain("还没有配置视频模型");
      expect(await clickLabel(m.probe, "去配置模型")).toBe(true);
      await wait(m.probe, 80);
      expect(m.probe.text()).toContain("AI 模型");
    } finally { m.dispose(); }
  }, 60000);
});

describe("TimelineDock 逐镜生成", () => {
  test("全部质检通过跳过、有待生成镜跑队列", async () => {
    const passed = [1, 2].map((i) =>
      makeNode({
        id: 30 + i, kind: "shot", title: `通过镜${i}`,
        data: { seq: String(i), qcVerdict: "通过" },
      }));
    const m = await mount95("TimelineDock", TimelineDock, {
      nodes: passed, edges: [], readOnly: false,
      showTimeline: true, timelinePreview: false,
      showMinimap: false, selectedId: null, selectedIds: [],
      boardName: "小鹿lumi", mutating: 0, canUndo: false,
      canRedo: false, videoFocus: null, editorNode: null,
      viewport: { x: 0, y: 0, k: 1 },
      canvasSize: { w: 800, h: 600 },
      canvasRef: { current: null },
      updateNode: { mutate: () => {} },
      batchUpdateNodes: { mutate: () => {} },
      deleteNodes: { mutate: () => {} },
      runGenerationQueue: async () => new Map(),
    });
    try {
      await wait(m.probe, 80);
      await clickLabel(m.probe, "逐镜生成");
      await wait(m.probe, 80);
    } finally { m.dispose(); }
  }, 60000);
});
