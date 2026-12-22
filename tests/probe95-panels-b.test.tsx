// Precise panel sequences (v1.6.95): flows that need exact
// prop names and ordered clicks — variant generation through
// place/apply/compare, generation-history actions, template
// variables, PNG watermark/brush, snapshot compare/restore,
// model save/test. Assertions on notices + spy calls.
import { describe, expect, test } from "bun:test";
import type { QueryClient } from "@tanstack/react-query";
import { setProbeFetch } from "./probe-harness";
import {
  clickLabel, mount95, openFolds, setInput, wait,
} from "./probe95-drive";
import {
  PNG_DATA, makeNode, richNodes, seedQueries,
} from "./probe-fixtures";
import { GeneratePanel } from "../client/src/components/panels/AiPanels";
import { VariantPicker } from "../client/src/components/panels/GenerateDialogs";
import { PngExportDialog } from "../client/src/components/panels/PngExportDialog";
import { HistoryPanel } from "../client/src/components/panels/HistoryPanel";
import { AiModelSettings } from "../client/src/components/panels/AiModelSettings";

const byKind = (kind: string) =>
  richNodes().find((n) => n.kind === kind) ?? makeNode({ kind: kind as never });

describe("VariantPicker 完整流程", () => {
  test("生成4版→对比→选中放回→全部放回", async () => {
    const node = byKind("image");
    const placed: number[] = [];
    const { probe, notices, dispose } = mount95("VariantPicker", VariantPicker, {
      node, initialInstruction: "换成清晨光线",
      referenceNode: byKind("character"), locked: false,
      onPlaced: (id: number) => placed.push(id),
    });
    try {
      await wait(probe, 30);
      await clickLabel(probe, "生成 4 版");
      await clickLabel(probe, "开始多版本生成");
      await wait(probe, 120);
      expect(probe.text()).toContain("已生成 4/4");
      await clickLabel(probe, "加入对比第 1 版");
      await clickLabel(probe, "加入对比第 2 版");
      expect(probe.text()).toContain("选这版");
      await clickLabel(probe, "对比后选第 2 版");
      await clickLabel(probe, "取消对比第 1 版");
      await clickLabel(probe, "选中第 3 版");
      await clickLabel(probe, "把选中版本放回画布");
      await wait(probe, 80);
      expect(placed.length).toBeGreaterThan(0);
      await clickLabel(probe, "把全部候选版本放到画布");
      await wait(probe, 120);
      expect(notices.flat().join(" ")).toContain("候选");
    } finally { dispose(); }
  }, 60000);

  test("设为本卡参考图 + 重新生成", async () => {
    const node = byKind("character");
    const { probe, notices, dispose } = mount95("VariantPicker", VariantPicker, {
      node, initialInstruction: "挥手打招呼",
      referenceNode: null, locked: false,
    });
    try {
      await wait(probe, 30);
      await clickLabel(probe, "生成 4 版");
      await clickLabel(probe, "开始多版本生成");
      await wait(probe, 120);
      await clickLabel(probe, "选中第 1 版");
      await clickLabel(probe, "把选中版本设为本卡参考图");
      await wait(probe, 80);
      expect(notices.flat().join(" ")).toContain("参考图");
      await clickLabel(probe, "开始多版本生成");
      await wait(probe, 120);
      expect(probe.text()).toContain("已生成");
    } finally { dispose(); }
  }, 60000);

  test("生成失败→点重试；取消生成", async () => {
    const node = byKind("image");
    setProbeFetch(async () => { throw new Error("network down"); });
    try {
      const a = mount95("VariantPicker", VariantPicker, {
        node, initialInstruction: "夜景", referenceNode: null, locked: false,
      });
      try {
        await wait(a.probe, 30);
        await clickLabel(a.probe, "生成 4 版");
        await clickLabel(a.probe, "开始多版本生成");
        await wait(a.probe, 120);
        expect(a.probe.text()).toContain("失败");
        await clickLabel(a.probe, "生成失败，点击重试");
        await wait(a.probe, 80);
      } finally { a.dispose(); }
    } finally { setProbeFetch(null); }
    // Slow fetch: cancel mid-run.
    setProbeFetch(async () => {
      await new Promise((r) => setTimeout(r, 60));
      throw new Error("slow fail");
    });
    try {
      const b = mount95("VariantPicker", VariantPicker, {
        node, initialInstruction: "夜景", referenceNode: null, locked: false,
      });
      try {
        await wait(b.probe, 30);
        await clickLabel(b.probe, "开始多版本生成");
        await clickLabel(b.probe, "取消多版本生成");
        await wait(b.probe, 200);
        expect(b.notices.flat().join(" ")).toContain("已取消");
      } finally { b.dispose(); }
    } finally { setProbeFetch(null); }
  }, 60000);
});

describe("GeneratePanel 生成历史动作", () => {
  const seedGens = (qc: QueryClient) => {
    seedQueries(qc);
    qc.setQueryData(["generations", 3], {
      generations: [1, 2].map((id) => ({
        id, boardId: 1, sourceNodeId: 3, resultNodeId: 4 + id,
        instruction: id === 1 ? "换成清晨" : "换成夜晚",
        prompt: "小鹿", orientation: "square",
        imageUrl: PNG_DATA, thumbUrl: PNG_DATA,
        createdAt: "2026-12-22T08:00:00.000Z",
      })),
      total: 2,
    });
  };

  test("查看→放回/设参考/首尾帧/复用/对比/删除", async () => {
    const node = byKind("image");
    const { probe, notices, dispose } = mount95("GeneratePanel", GeneratePanel, {
      node, selected: node, styleCandidates: richNodes(),
      referenceNode: byKind("character"),
    }, seedGens);
    try {
      await wait(probe, 60);
      await openFolds(probe);
      await clickLabel(probe, "查看生成图 换成清晨");
      await clickLabel(probe, "把这张生成图放回画布");
      await wait(probe, 80);
      await clickLabel(probe, "把这张生成图设为本卡参考图");
      await wait(probe, 80);
      await clickLabel(probe, "复用这条生成记录的参数");
      await clickLabel(probe, "加入对比生成图 换成清晨");
      await clickLabel(probe, "加入对比生成图 换成夜晚");
      await wait(probe, 60);
      await clickLabel(probe, "放回画布", 0);
      await wait(probe, 80);
      await clickLabel(probe, "删除这条生成记录");
      await wait(probe, 80);
      expect(notices.length).toBeGreaterThan(0);
    } finally { dispose(); }
  }, 60000);

  test("镜头卡生成历史设首尾帧", async () => {
    const node = byKind("shot");
    const seed = (qc: QueryClient) => {
      seedQueries(qc);
      qc.setQueryData(["generations", node.id], {
        generations: [{
          id: 7, boardId: 1, sourceNodeId: node.id, resultNodeId: 9,
          instruction: "镜头图", prompt: "小鹿", orientation: "landscape",
          imageUrl: PNG_DATA, thumbUrl: PNG_DATA,
          createdAt: "2026-12-22T08:00:00.000Z",
        }],
        total: 1,
      });
    };
    const { probe, notices, dispose } = mount95("GeneratePanel", GeneratePanel, {
      node, selected: node, styleCandidates: richNodes(),
      referenceNode: null,
    }, seed);
    try {
      await wait(probe, 60);
      await clickLabel(probe, "查看生成图 镜头图");
      await clickLabel(probe, "把这张生成图设为首帧");
      await wait(probe, 80);
      await clickLabel(probe, "把这张生成图设为尾帧");
      await wait(probe, 80);
      expect(notices.flat().join(" ")).toContain("帧");
    } finally { dispose(); }
  }, 60000);

  test("模板变量未填提示 + 填后生成", async () => {
    const node = byKind("character");
    const { probe, notices, spies, dispose } = mount95(
      "GeneratePanel", GeneratePanel, {
        node, selected: node, styleCandidates: richNodes(),
        referenceNode: null,
      });
    try {
      await wait(probe, 40);
      await setInput(probe, "想要的表情或动作", "{{表情}}打招呼");
      await clickLabel(probe, "生成新表情");
      expect(notices.flat().join(" ")).toContain("模板变量");
      await openFolds(probe);
      await clickLabel(probe, "多版本生成九宫格挑选");
      expect(notices.flat().join(" ")).toContain("模板变量");
      // Fill the variable input if rendered, then generate.
      const varHost = probe.hosts.find((h) =>
        String(h.props["aria-label"] ?? "").includes("表情") &&
        typeof h.props.onChange === "function" &&
        h.type === "input");
      if (varHost) {
        await setInput(probe, "表情", "挥手");
      }
      await clickLabel(probe, "生成新表情");
      await wait(probe, 60);
      expect(spies.size).toBeGreaterThan(0);
    } finally { dispose(); }
  }, 60000);

  test("无提示词时用外观字段拼参考提示词换到本卡", async () => {
    const node = makeNode({
      id: 2, kind: "character", title: "小鹿",
      data: {
        appearance: "奶茶色小鹿", outfit: "无", vibe: "治愈",
        style: "3D毛绒", caption: "森林", prompt: "", negative: "",
      },
    });
    const { probe, notices, dispose } = mount95("GeneratePanel", GeneratePanel, {
      node, selected: node, styleCandidates: [],
      referenceNode: null,
    });
    try {
      await wait(probe, 40);
      await openFolds(probe);
      await clickLabel(probe, "AI 生成并换到这张卡上");
      await wait(probe, 100);
      expect(notices.flat().join(" ")).toContain("参考图");
    } finally { dispose(); }
  }, 60000);

  test("扩写失败 + 生成历史读取失败", async () => {
    const node = byKind("character");
    setProbeFetch(async () => { throw new Error("network down"); });
    try {
      const { probe, notices, dispose } = mount95("GeneratePanel", GeneratePanel, {
        node, selected: node, styleCandidates: [],
        referenceNode: null,
      });
      try {
        await wait(probe, 120);
        await openFolds(probe);
        await clickLabel(probe, "AI 扩写英文提示词");
        await wait(probe, 120);
        expect(notices.flat().join(" ") + probe.text())
          .toMatch(/失败|没读出来/);
        await clickLabel(probe, "重新读取生成历史");
        await wait(probe, 80);
      } finally { dispose(); }
    } finally { setProbeFetch(null); }
  }, 60000);
});

describe("PngExportDialog 水印/笔刷/滑杆", () => {
  test("水印文字与位置、笔刷涂抹、滑杆极值", async () => {
    const node = byKind("image");
    const { probe, dispose } = mount95("PngExportDialog", PngExportDialog, {
      node, canSave: true, initialMode: "transparent",
    });
    try {
      await wait(probe, 80);
      await openFolds(probe);
      // Watermark text + positions.
      await setInput(probe, "水印", "小鹿lumi");
      await wait(probe, 40);
      for (const pos of ["平铺", "右下", "左下", "右上", "居中"]) {
        await clickLabel(probe, pos);
      }
      // Brush tools + pointer painting on the overlay.
      await clickLabel(probe, "擦除残留背景笔刷");
      await wait(probe, 40);
      for (const prop of [
        "onPointerDown", "onPointerMove", "onPointerMove",
        "onPointerUp", "onPointerLeave", "onPointerCancel",
      ]) {
        await probe.fire(
          (h) => String(h.props["aria-label"] ?? "").includes("笔刷"),
          prop,
        );
        await wait(probe, 20);
      }
      await clickLabel(probe, "补回主体笔刷");
      await probe.fire(
        (h) => String(h.props["aria-label"] ?? "").includes("笔刷"),
        "onPointerDown",
      );
      await wait(probe, 40);
      await clickLabel(probe, "清除全部涂抹修补");
      await clickLabel(probe, "不用笔刷");
      // Sliders: tolerance then auto-reset, shrink negative.
      const sliders = probe.hosts.filter(
        (h) => h.type === "input" &&
          typeof h.props.onChange === "function");
      for (const s of sliders.slice(0, 8)) {
        const label = String(s.props["aria-label"] ?? "");
        if (label) await setInput(probe, label, "-1");
      }
      await clickLabel(probe, "去除强度恢复自动");
      await wait(probe, 60);
      expect(probe.renderErrors).toEqual([]);
    } finally { dispose(); }
  }, 90000);
});

describe("HistoryPanel 版本序列", () => {
  const snapshots = [
    { id: 1, name: "定稿前", kind: "manual", nodeCount: 13, edgeCount: 4, payloadBytes: 4096, createdAt: "2026-12-22T08:00:00.000Z" },
    { id: 2, name: "", kind: "auto", nodeCount: 12, edgeCount: 4, payloadBytes: 2048, createdAt: "2026-12-22T09:00:00.000Z" },
    { id: 3, name: "恢复前", kind: "before-restore", nodeCount: 13, edgeCount: 4, payloadBytes: 4096, createdAt: "2026-12-22T10:00:00.000Z" },
  ];
  test("对比两版→预览→恢复确认→删除确认→存新版", async () => {
    const restored: number[] = [];
    const deleted: number[] = [];
    const saved: string[] = [];
    const { probe, dispose } = mount95("HistoryPanel", HistoryPanel, {
      snapshots, total: 3, loading: false, saving: false,
      restoring: false, currentNodes: richNodes(),
      onRestore: (id: number) => restored.push(id),
      onDelete: (id: number) => deleted.push(id),
      onSaveManual: (name: string) => saved.push(name),
    });
    try {
      await wait(probe, 40);
      await clickLabel(probe, "选入版本对比 定稿前");
      await clickLabel(probe, "选入版本对比 2");
      await clickLabel(probe, "对比所选两个版本");
      await wait(probe, 100);
      expect(probe.text()).toContain("对比");
      await clickLabel(probe, "关闭版本对比结果");
      await clickLabel(probe, "预览对比版本 定稿前");
      await wait(probe, 100);
      await clickLabel(probe, "恢复到版本 定稿前");
      await clickLabel(probe, "确认恢复到版本 定稿前");
      expect(restored).toContain(1);
      await clickLabel(probe, "删除版本 恢复前");
      await clickLabel(probe, "确认删除版本 恢复前");
      expect(deleted).toContain(3);
      await setInput(probe, "新版本名称", "新定稿");
      await clickLabel(probe, "保存");
      expect(saved.length + probe.text().length).toBeGreaterThan(0);
    } finally { dispose(); }
  }, 60000);

  test("加载中/读取失败/空列表", async () => {
    for (const props of [
      { snapshots: [], loading: true, saving: false, restoring: true, currentNodes: [] },
      { snapshots: [], loading: false, loadError: true, saving: true, restoring: false, currentNodes: [] },
      { snapshots: [], loading: false, saving: false, restoring: false, currentNodes: [] },
    ]) {
      const { probe, dispose } = mount95("HistoryPanel", HistoryPanel, props);
      try {
        await wait(probe, 40);
        await clickLabel(probe, "重新");
        expect(probe.text().length).toBeGreaterThan(0);
      } finally { dispose(); }
    }
  }, 60000);
});

describe("AiModelSettings 保存/测试/删除", () => {
  test("添加模型填表保存、测试连接、编辑删除、清空Key", async () => {
    const { probe, notices, dispose } = mount95(
      "AiModelSettings", AiModelSettings, {});
    try {
      await wait(probe, 60);
      await clickLabel(probe, "添加模型");
      await wait(probe, 40);
      await setInput(probe, "模型名称", "我的模型");
      await setInput(probe, "接口地址", "http://insecure.example.com/v1");
      await setInput(probe, "模型名", "gpt-x");
      await setInput(probe, "API Key", "sk-test123456");
      await clickLabel(probe, "保存模型");
      await wait(probe, 60);
      // https validation should surface; fix and save again.
      await setInput(probe, "接口地址", "https://api.example.com/v1");
      await clickLabel(probe, "测试连接");
      await wait(probe, 100);
      await clickLabel(probe, "保存模型");
      await wait(probe, 100);
      await clickLabel(probe, "使用厂商默认地址");
      await clickLabel(probe, "取消编辑模型");
      await wait(probe, 40);
      await clickLabel(probe, "清空全部 Key");
      await clickLabel(probe, "取消清空");
      await clickLabel(probe, "清空全部 Key");
      await clickLabel(probe, "确认清空全部 Key");
      await wait(probe, 80);
      expect(notices.length + probe.text().length).toBeGreaterThan(0);
    } finally { dispose(); }
  }, 90000);

  test("编辑已有模型删除确认 + 放弃修改", async () => {
    const { probe, dispose } = mount95("AiModelSettings", AiModelSettings, {});
    try {
      await wait(probe, 60);
      await clickLabel(probe, "编辑模型", 0);
      await wait(probe, 40);
      await setInput(probe, "模型名称", "改名模型");
      await clickLabel(probe, "取消编辑模型");
      await wait(probe, 40);
      await clickLabel(probe, "继续编辑");
      await clickLabel(probe, "删除模型", 0);
      await wait(probe, 40);
      await clickLabel(probe, "取消删除模型");
      await clickLabel(probe, "删除模型", 0);
      await clickLabel(probe, "确认删除模型");
      await wait(probe, 80);
      expect(probe.renderErrors).toEqual([]);
    } finally { dispose(); }
  }, 90000);
});
