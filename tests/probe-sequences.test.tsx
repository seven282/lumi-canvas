// Wait-sequences for the largest panels (v1.6.94): mount
// rich, fire handlers round by round with real waits so
// async success branches land and reveal follow-up surfaces.
import { describe, expect, test } from "bun:test";
import { autoProps, el, flush, mount } from "./probe-harness";
import {
  commonProps, makeNode, richNodes, seedQueries,
} from "./probe-fixtures";
import { overridesFor } from "./probe-variants";
import { ImageEditor } from "../client/src/components/panels/ImageEditor";
import { AssetList } from "../client/src/components/panels/AssetPanels";
import { PngExportDialog } from "../client/src/components/panels/PngExportDialog";
import {
  MultiAngleDialog, VariantPicker,
} from "../client/src/components/panels/GenerateDialogs";
import { BoardMenu } from "../client/src/components/panels/BoardMenu";
import { HistoryPanel } from "../client/src/components/panels/HistoryPanel";
import { VideoGenDialog } from "../client/src/components/panels/VideoGenDialog";
import { ContextMenu } from "../client/src/components/chrome/ContextMenu";
import { EditorInspector } from "../client/src/components/editor/EditorInspector";

async function sequence(
  name: string,
  component: unknown,
  props: Record<string, unknown> = {},
) {
  const { props: p } = autoProps({
    ...commonProps(), ...overridesFor(name), ...props,
  });
  const { probe, dispose } = mount(el(component, p), seedQueries);
  try {
    expect(probe.renderErrors, name).toEqual([]);
    for (let round = 0; round < 4; round++) {
      await probe.fireAll(1, true);
      await new Promise((r) => setTimeout(r, 60));
      await flush(6);
      probe.render();
    }
    expect(probe.renderErrors, name).toEqual([]);
  } finally {
    dispose();
  }
}

describe("大面板等待序列", () => {
  test("ImageEditor 六页签", async () => {
    for (const tab of
      ["crop", "upscale", "annotate", "text", "paint", "inpaint"]) {
      await sequence("ImageEditor", ImageEditor, {
        node: makeNode({ id: 3 }), imageEditId: 3,
        imageEditTab: tab, initialTab: tab,
      });
    }
  }, 90000);
  test("AssetList 四页签", async () => {
    for (const tab of ["list", "library", "subjects", "history"]) {
      await sequence("AssetList", AssetList, {
        tab, assetsTab: tab, boardId: 1, nodes: richNodes(),
      });
    }
  }, 90000);
  test("PngExportDialog 双模式", async () => {
    for (const mode of ["transparent", "original"]) {
      await sequence("PngExportDialog", PngExportDialog, {
        node: makeNode({ id: 3 }), pngExportId: 3,
        pngExportMode: mode, initialMode: mode,
      });
    }
  }, 90000);
  test("GenerateDialogs", async () => {
    await sequence("VariantPicker", VariantPicker, {
      variantNodeId: 3, variantInstruction: "换成清晨光线",
    });
    await sequence("MultiAngleDialog", MultiAngleDialog, {
      angleNodeId: 3,
    });
  }, 90000);
  test("BoardMenu/HistoryPanel", async () => {
    await sequence("BoardMenu", BoardMenu, {
      showBoards: true, activeId: 1,
    });
    await sequence("HistoryPanel", HistoryPanel, {
      showHistory: true, loading: false, total: 2,
      snapshots: [{
        id: 1, boardId: 1, name: "手动版本", kind: "manual",
        nodeCount: 3, edgeCount: 2, payloadBytes: 4096,
        createdAt: "2026-12-22T10:00:00.000Z",
      }, {
        id: 2, boardId: 1, name: "", kind: "auto",
        nodeCount: 2, edgeCount: 1, payloadBytes: 2048,
        createdAt: "2026-12-22T09:00:00.000Z",
      }],
      currentNodes: richNodes(),
    });
  }, 90000);
  test("VideoGenDialog/ContextMenu/EditorInspector", async () => {
    await sequence("VideoGenDialog", VideoGenDialog, {
      node: makeNode({ id: 3 }),
    });
    await sequence("ContextMenu", ContextMenu, {
      contextMenu: { x: 100, y: 100, nodeId: 3 },
    });
    await sequence("EditorInspector", EditorInspector, {});
  }, 90000);
});

describe("AssetList 搜索与筛选", () => {
  test("关键词/标签/排除/筛选", async () => {
    const { props } = autoProps({
      ...commonProps(), tab: "list", assetsTab: "list",
      boardId: 1, nodes: richNodes(),
      searchNav: { boardId: 1, query: "小鹿", hitIds: [3, 4], currentId: 3 },
    });
    const { probe, dispose } = mount(el(AssetList, props), seedQueries);
    try {
      const search = (h: { props: Record<string, unknown> }) =>
        String(h.props.placeholder ?? "").includes("搜索节点");
      for (const value of ["小鹿", "#治愈", "森林 -排除", "不存在的词", ""]) {
        const host = probe.hosts.find(search);
        if (host) {
          const ev = {
            target: { value }, currentTarget: { value },
            preventDefault: () => {}, stopPropagation: () => {},
            key: "Enter", nativeEvent: {},
          };
          await probe.fire(search, "onChange", ev as never);
          await probe.fire(search, "onKeyDown", ev as never);
        }
        probe.render();
        await probe.fireAll(1, true);
        await flush(4);
        probe.render();
      }
      expect(probe.renderErrors).toEqual([]);
    } finally {
      dispose();
    }
  }, 60000);
});

describe("EditorInspector 属性类型", () => {
  test("video/subtitle/audio/trans", async () => {
    for (const selType of ["video", "subtitle", "audio", "trans"]) {
      await sequence("EditorInspector", EditorInspector, {
        selType, time: 2,
      });
    }
    await sequence("EditorInspector", EditorInspector, {
      sel: null, selType: "video",
    });
  }, 60000);
});

describe("Generate/Ai/Anim/Context 序列", () => {
  test("GeneratePanel 选中卡种", async () => {
    const { GeneratePanel } = await import(
      "../client/src/components/panels/AiPanels");
    for (const kind of ["image", "character", "shot", "prompt", "text"]) {
      const node = richNodes().find((n) => n.kind === kind);
      await sequence("GeneratePanel", GeneratePanel, {
        node, selected: node, selectedId: node?.id,
        openPanel: { kind: "generate", nodeId: node?.id },
      });
    }
  }, 90000);
  test("ImageAnimSection/LottieSection", async () => {
    const { ImageAnimSection } = await import(
      "../client/src/components/panels/AnimSections");
    const { LottieSection } = await import(
      "../client/src/components/panels/AnimLottieSections");
    await sequence("ImageAnimSection", ImageAnimSection, {
      node: makeNode({ id: 3 }),
    });
    await sequence("LottieSection", LottieSection, {
      node: makeNode({ id: 13, kind: "lottie" }),
    });
  }, 90000);
  test("ContextMenu 卡种", async () => {
    for (const kind of ["image", "shot", "text", "ui", "audio", "frame"]) {
      const node = richNodes().find((n) => n.kind === kind);
      await sequence("ContextMenu", ContextMenu, {
        contextMenu: { x: 100, y: 100, nodeId: node?.id },
        selectedId: node?.id, selectedIds: [node?.id],
      });
    }
    await sequence("ContextMenu", ContextMenu, {
      contextMenu: { x: 50, y: 50, nodeId: null },
      selectedIds: [3, 4, 5],
    });
  }, 90000);
});

describe("失败 fetch 变体", () => {
  test("网络失败下大面板错误分支", async () => {
    const { setProbeFetch } = await import("./probe-harness");
    setProbeFetch(async () => {
      throw new Error("network down");
    });
    try {
      await sequence("VariantPicker", VariantPicker, {
        variantNodeId: 3, variantInstruction: "换成清晨光线",
      });
      await sequence("MultiAngleDialog", MultiAngleDialog, {
        angleNodeId: 3,
      });
      await sequence("BoardMenu", BoardMenu, {
        showBoards: true, activeId: 1,
      });
      await sequence("VideoGenDialog", VideoGenDialog, {
        node: makeNode({ id: 3 }),
      });
      await sequence("HistoryPanel", HistoryPanel, {
        showHistory: true, loading: false, total: 1,
        snapshots: [{
          id: 1, boardId: 1, name: "手动版本", kind: "manual",
          nodeCount: 3, edgeCount: 2, payloadBytes: 4096,
          createdAt: "2026-12-22T10:00:00.000Z",
        }],
        currentNodes: richNodes(),
      });
    } finally {
      setProbeFetch(null);
    }
  }, 90000);
});

describe("BoardMenu 序列", () => {
  test("新建/改名/删除/归档", async () => {
    const { props } = autoProps({
      ...commonProps(), showBoards: true, activeId: 1,
    });
    const { probe, dispose } = mount(el(BoardMenu, props), seedQueries);
    try {
      const byLabel = (part: string) =>
        (h: { props: Record<string, unknown> }) =>
          String(h.props["aria-label"] ?? "").includes(part);
      const wait = async () => {
        await new Promise((r) => setTimeout(r, 30));
        await flush(6);
        probe.render();
      };
      const click = async (label: string) => {
        await probe.fire(byLabel(label), "onClick")
          .catch(() => undefined);
        await wait();
      };
      await click("新建画布");
      await probe.fire(byLabel("新画布名称"), "onChange")
        .catch(() => undefined);
      probe.render();
      await probe.fireAll(1, true);
      await wait();
      await click("重命名项目");
      await probe.fire(byLabel("改名"), "onChange")
        .catch(() => undefined);
      probe.render();
      await click("保存新名字");
      await click("删除项目");
      await click("确认删除项目");
      await click("展开已归档项目");
      await click("打开已归档项目");
      await click("取消归档项目");
      await probe.fireAll(2, true);
      await wait();
      expect(probe.renderErrors).toEqual([]);
    } finally {
      dispose();
    }
  }, 60000);
});
