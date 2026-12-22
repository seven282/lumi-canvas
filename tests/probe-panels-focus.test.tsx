// Focused panel variants (v1.6.94): the largest panels'
// conditional branches that generic rich/alt/empty/matrix
// props cannot reach — design elements of every type
// selected, video models configured, layer kinds, image
// editor tabs with real overlay layers, chat modes. Each
// case asserts observable output + error freedom; layout
// and pixel fidelity stay device checks.
import { describe, expect, test } from "bun:test";
import type { QueryClient } from "@tanstack/react-query";
import { autoProps, el, flush, mount } from "./probe-harness";
import {
  commonProps, makeNode, richNodes, seedQueries,
} from "./probe-fixtures";
import { overridesFor } from "./probe-variants";
import {
  UI_ELEMENT_TYPES, defaultDesign, makeElement,
} from "../client/src/lib/ui-design";
import { UiDesignEditor } from "../client/src/components/panels/UiDesign";
import { VideoGenDialog } from "../client/src/components/panels/VideoGenDialog";
import { LayerEditor } from "../client/src/components/panels/LayerEditor";
import { LayersPanel } from "../client/src/components/panels/LayersPanel";
import { ImageEditor } from "../client/src/components/panels/ImageEditor";
import { ImageTextPanel } from "../client/src/components/panels/ImageTextPanel";
import { AiChatComposer } from "../client/src/components/panels/AiChatComposer";
import { HistoryPanel } from "../client/src/components/panels/HistoryPanel";
import { MultiAngleDialog, VariantPicker } from "../client/src/components/panels/GenerateDialogs";
import { BatchEditDialog } from "../client/src/components/panels/BatchEditDialog";
import { DataPanel } from "../client/src/components/panels/DataPanel";
import { ImageRefineDialog } from "../client/src/components/panels/ImageRefineDialog";

async function drive(
  name: string,
  component: unknown,
  props: Record<string, unknown>,
  seed: (qc: QueryClient) => void = seedQueries,
  rounds = 3,
) {
  const { props: p } = autoProps({
    ...commonProps(), ...overridesFor(name), ...props,
  });
  const { probe, dispose } = mount(el(component, p), seed);
  try {
    expect(probe.renderErrors, name).toEqual([]);
    expect(probe.hosts.length + probe.texts.length, name)
      .toBeGreaterThan(0);
    await probe.fireAll(rounds, true);
    await new Promise((r) => setTimeout(r, 30));
    await flush(6);
    probe.render();
    await probe.fireAll(1, true);
    await new Promise((r) => setTimeout(r, 20));
    await flush(6);
    probe.render();
    expect(probe.handlerErrors, name).toEqual([]);
    expect(probe.renderErrors, name).toEqual([]);
    return probe.text();
  } finally {
    dispose();
  }
}

function designJsonWithAllElements(): string {
  const design = defaultDesign("phone", "ios-light");
  design.elements = UI_ELEMENT_TYPES.map((type, i) =>
    makeElement({
      type, id: `el-${type}`, x: 20, y: 60 + i * 56,
      text: `${type} 元素`, name: `${type} 元素`,
    }));
  return JSON.stringify(design);
}

describe("UiDesignEditor 元素与页签", () => {
  test("全元素类型设计 + 逐个选中驱动", async () => {
    const text = await drive("UiDesignEditor", UiDesignEditor, {
      nodeId: 12, title: "首页", designJson: designJsonWithAllElements(),
      flowTargets: [{
        nodeId: 13, title: "详情页",
        design: defaultDesign("phone", "ios-dark"),
      }],
    }, seedQueries, 4);
    expect(text.length).toBeGreaterThan(0);
  }, 60000);

  test("桌面画板 + 只读", async () => {
    const design = defaultDesign("desktop", "ios-dark");
    await drive("UiDesignEditor", UiDesignEditor, {
      nodeId: 12, title: "官网", readOnly: true,
      designJson: JSON.stringify(design), flowTargets: [],
    });
  }, 60000);
});

describe("VideoGenDialog 视频模型", () => {
  const seedVideoModels = (qc: QueryClient) => {
    seedQueries(qc);
    qc.setQueryData(["ai-models"], {
      models: [
        {
          id: 1, name: "可灵", provider: "kling",
          baseUrl: "https://api.example.com", model: "kling-v2",
          keyHint: "sk-…abcd", hasKey: true, version: 1,
          updatedAt: "2026-12-22T08:00:00.000Z",
        },
        {
          id: 2, name: "Seedance", provider: "seedance",
          baseUrl: "https://api.example.com", model: "seedance-1",
          keyHint: "", hasKey: false, version: 1,
          updatedAt: "2026-12-22T08:00:00.000Z",
        },
      ],
    });
  };
  test("有视频模型 + 镜头聚焦", async () => {
    const nodes = richNodes();
    const shots = nodes.filter((n) => n.kind === "shot");
    await drive("VideoGenDialog", VideoGenDialog, {
      shots, nodes, focusShotId: shots[0]?.id ?? null,
    }, seedVideoModels, 4);
  }, 60000);

  test("无聚焦 + 镜头带视频", async () => {
    const nodes = richNodes();
    const shots = [21, 22].map((id) => makeNode({
      id, kind: "shot", title: `镜头${id}`,
      data: {
        seq: String(id - 20), duration: "4", dialogue: "台词",
        videoUrl: "blob:probe/video", genStatus: "done",
      },
    }));
    await drive("VideoGenDialog", VideoGenDialog, {
      shots, nodes, focusShotId: null,
    }, seedVideoModels, 4);
  }, 60000);
});

describe("LayerEditor 图层种类", () => {
  const overlay = (kind: string) => ({
    id: `ov-${kind}`, kind, type: kind, name: `${kind}层`,
    text: "小鹿文字", curve: 20, bg: "#111827", align: "center",
    bold: true, font: "rounded", color: "#f97316", size: 0.08,
    strokeTextWidth: 2, textStroke: true, strokeWidth: 3,
    strokeColor: "#111827", strokeTextColor: "#ffffff",
    fill: "#fff7ed", shape: "ellipse",
    shapeType: "ellipse", x: 10, y: 10, w: 160, h: 48,
    opacity: 0.9, radius: 12, locked: false, blend: "multiply",
    shadow: 8, src: "blob:probe/img",
  });
  const layerOf = (id: string, kind: string, builtin: boolean) => ({
    id, kind, name: `${id}层`, hidden: false, locked: false,
    opacity: 0.9, blend: "multiply", shadow: 8, builtin,
    overlay: builtin ? null : overlay(kind),
  });
  for (const id of ["background", "image", "text", "shape", "stroke"]) {
    test(`builtin ${id}`, async () => {
      await drive("LayerEditor", LayerEditor, {
        layer: layerOf(id, id, true),
        card: makeNode({ id: 3 }),
      });
    }, 60000);
  }
  for (const kind of ["text", "shape", "image"]) {
    test(`overlay ${kind}`, async () => {
      await drive("LayerEditor", LayerEditor, {
        layer: layerOf(`ov-${kind}`, kind, false),
        card: makeNode({ id: 3 }),
      });
    }, 60000);
  }
  test("锁定层 + 只读 + 无图卡", async () => {
    await drive("LayerEditor", LayerEditor, {
      layer: { ...layerOf("image", "image", true), locked: true },
      card: makeNode({
        id: 3, kind: "character", imageUrl: null, thumbUrl: null,
      }),
      readOnly: true,
    });
  }, 60000);
});

describe("ImageEditor/ImageTextPanel 页签", () => {
  for (const tab of ["edit", "text", "shape", "cutout", "anim", "upscale"]) {
    test(`ImageEditor tab=${tab}`, async () => {
      await drive("ImageEditor", ImageEditor, {
        imageEditId: 3, imageEditTab: tab, tab,
      });
    }, 60000);
  }
  test("ImageTextPanel 文字/图形层", async () => {
    const { props } = autoProps(commonProps());
    await drive("ImageTextPanel", ImageTextPanel, {
      ed: autoProps({
        ...(props.ed as Record<string, unknown>),
        tab: "text",
        textLayers: [{
          id: "t1", kind: "text", text: "小鹿", x: 10, y: 10,
          w: 160, h: 48, size: 0.08, color: "#111827",
          font: "rounded", bold: true, curve: 0, opacity: 1,
        }],
        shapeLayers: [{
          id: "s1", kind: "shape", shapeType: "ellipse", x: 20,
          y: 80, w: 100, h: 60, fill: "#f97316", opacity: 0.8,
        }],
        selectedShapeId: "s1", selectedLayerId: "t1",
        selectedLayer: { id: "t1", kind: "text", text: "小鹿" },
      }).props,
    });
  }, 60000);
});

describe("AiChatComposer 模式", () => {
  for (const kind of ["image", "character", "shot", "text", "prompt"]) {
    test(`singleNode=${kind} 发送流程`, async () => {
      const nodes = richNodes();
      const single = nodes.find((n) => n.kind === kind) ?? nodes[2];
      await drive("AiChatComposer", AiChatComposer, {
        showAiChat: true, boardId: 1, singleNode: single,
        refs: nodes.filter((n) => n.imageUrl).slice(0, 3),
        nodes,
      }, seedQueries, 5);
    }, 60000);
  }
  test("无选中 + 只读", async () => {
    await drive("AiChatComposer", AiChatComposer, {
      showAiChat: true, boardId: null, singleNode: null,
      refs: [], readOnly: true,
    }, seedQueries, 4);
  }, 60000);
});

describe("History/Generate/Batch/Data/Refine 聚焦", () => {
  test("HistoryPanel 快照与生成历史", async () => {
    const snap = (id: number, kind: string, name: string) => ({
      id, boardId: 1, name, kind, nodeCount: 3, edgeCount: 2,
      payloadBytes: 4096,
      createdAt: `2026-12-22T0${id}:00:00.000Z`,
    });
    await drive("HistoryPanel", HistoryPanel, {
      showHistory: true, loading: false, saving: false,
      restoring: false, total: 3,
      snapshots: [snap(1, "manual", "手动版本"),
        snap(2, "auto", ""), snap(3, "before-restore", "恢复前")],
      currentNodes: richNodes(),
    }, seedQueries, 5);
    await drive("HistoryPanel", HistoryPanel, {
      showHistory: true, loading: true, loadError: true,
      snapshots: [], currentNodes: [],
    }, seedQueries, 3);
  }, 60000);
  test("VariantPicker 变体选择", async () => {
    await drive("VariantPicker", VariantPicker, {
      variantNodeId: 3, variantInstruction: "换成清晨光线",
    }, seedQueries, 4);
  }, 60000);
  test("MultiAngleDialog 多角度", async () => {
    await drive("MultiAngleDialog", MultiAngleDialog, {
      angleNodeId: 3,
    }, seedQueries, 4);
  }, 60000);
  test("BatchEditDialog 批量编辑", async () => {
    await drive("BatchEditDialog", BatchEditDialog, {
      batchDialog: "edit",
    }, seedQueries, 4);
  }, 60000);
  for (const tab of ["backup", "trash", "activity", "health", "ops"]) {
    test(`DataPanel tab=${tab}`, async () => {
      await drive("DataPanel", DataPanel, {
        dataPanel: tab, lastDataTab: tab,
      }, seedQueries, 4);
    }, 60000);
  }
  test("ImageRefineDialog 四工具", async () => {
    await drive("ImageRefineDialog", ImageRefineDialog, {
      node: makeNode({ id: 3 }),
    }, seedQueries, 5);
  }, 60000);
  test("LayersPanel 图层列表", async () => {
    const overlays = [
      { id: "ov-text", type: "text", name: "标题", text: "小鹿",
        x: 0.1, y: 0.1, w: 0.6, h: 0.2, color: "#111827",
        bg: "#ffffff", size: 0.08, bold: true, align: "center",
        opacity: 0.9, blend: "multiply", shadow: 4 },
      { id: "ov-shape", type: "shape", name: "徽章", shape: "ellipse",
        x: 0.6, y: 0.6, w: 0.3, h: 0.3, fill: "#fff7ed",
        strokeColor: "#f97316", strokeWidth: 2, opacity: 1 },
    ];
    const card = makeNode({
      id: 3,
      data: {
        layers: JSON.stringify(overlays),
        layerState: JSON.stringify({
          background: { hidden: false, opacity: 0.9 },
          image: { blend: "multiply", shadow: 6 },
        }),
        layerOrder: JSON.stringify(
          ["background", "image", "ov-text", "ov-shape", "text", "stroke"]),
        cardBg: "#fff7ed", fill: "#ffffff", stroke: "#111827",
        text: "卡片文字",
      },
    });
    for (const activeLayerId of
      ["background", "image", "ov-text", "ov-shape", "text", "stroke"]) {
      await drive("LayersPanel", LayersPanel, {
        showLayers: true, card, selectedId: 3, activeLayerId,
        nodes: richNodes(),
      }, seedQueries, 4);
    }
    await drive("LayersPanel", LayersPanel, {
      showLayers: true, card: null, selectedId: null,
      activeLayerId: null, nodes: [], readOnly: true,
    }, seedQueries, 3);
  }, 60000);
});

describe("ImageRefineDialog 工具序列", () => {
  test("四工具逐个执行并落卡", async () => {
    const { props } = autoProps({
      ...commonProps(), node: makeNode({ id: 3 }),
      patchBoard: () => true,
    });
    const { probe, dispose } = mount(
      el(ImageRefineDialog, props), seedQueries);
    try {
      const byLabel = (part: string) =>
        (h: { props: Record<string, unknown> }) =>
          String(h.props["aria-label"] ?? "").includes(part);
      const wait = async () => {
        await new Promise((r) => setTimeout(r, 40));
        await flush(6);
        probe.render();
      };
      await probe.fire(byLabel("开始提示词反推"), "onClick");
      await wait();
      await probe.fireAll(2, true);
      await wait();
      for (const tab of ["宫格切分", "三视图", "拆图层"]) {
        await probe.fire(byLabel(tab), "onClick").catch(() => undefined);
        probe.render();
        await probe.fireAll(2, true);
        await wait();
      }
      expect(probe.renderErrors).toEqual([]);
    } finally {
      dispose();
    }
  }, 60000);
});

describe("ImageEditor 页签序列", () => {
  test("六页签逐个打开并触发", async () => {
    for (const tab of
      ["crop", "upscale", "annotate", "text", "paint", "inpaint"]) {
      await drive("ImageEditor", ImageEditor, {
        node: makeNode({ id: 3 }), imageEditId: 3,
        imageEditTab: tab, initialTab: tab,
      }, seedQueries, 4);
    }
  }, 60000);
});

describe("Asset/Board/Batch 定向", () => {
  test("AssetList 四页签", async () => {
    const { AssetList } = await import(
      "../client/src/components/panels/AssetPanels");
    for (const tab of ["list", "library", "subjects", "history"]) {
      await drive("AssetList", AssetList, {
        tab, assetsTab: tab, boardId: 1,
        nodes: richNodes(),
        searchNav: { query: "小鹿", ids: [3, 4], index: 0 },
      }, seedQueries, 4);
    }
  }, 60000);
  test("BoardMenu 项目列表", async () => {
    const { BoardMenu } = await import(
      "../client/src/components/panels/BoardMenu");
    await drive("BoardMenu", BoardMenu, {
      showBoards: true, activeId: 1,
    }, seedQueries, 5);
  }, 60000);
  test("BatchEditDialog 模式", async () => {
    for (const mode of ["rename", "tags", "collection", "color",
      "resize", "smart-name", "extend"]) {
      await drive("BatchEditDialog", BatchEditDialog, {
        mode, batchDialog: mode, nodes: richNodes().slice(0, 4),
        collections: ["小鹿lumi", "森林"],
      }, seedQueries, 4);
    }
  }, 60000);
  test("AiModelSettings 模型列表", async () => {
    const { AiModelSettings } = await import(
      "../client/src/components/panels/AiModelSettings");
    await drive("AiModelSettings", AiModelSettings, {
      showModelSettings: true,
    }, seedQueries, 5);
  }, 60000);
});
