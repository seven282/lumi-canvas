// Action gating consistency (v1.7.25): one predicate registry
// (lib/card-actions) judges generate / paste / flip / layer
// availability for the top bar, more menu, context menu,
// multi-select bar and keyboard. These tests pin the audit
// gaps: context menu lost "subject" + the generating gate,
// paste stayed clickable on an empty clipboard, layer actions
// stayed clickable at the stacking boundary, and the
// multi-select flip items ignored the all-locked state the
// single-card menu already disabled on.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import type { ComponentProps } from "react";
import {
  GENERATABLE_KINDS,
  flipGate,
  generateGate,
  isGeneratableKind,
  layerGate,
  layerPositionOf,
  pasteGate,
} from "../client/src/lib/card-actions";
import { planFlip } from "../client/src/lib/card-flip";
import { ContextMenu } from "../client/src/components/chrome/ContextMenu";
import { ContextMenuItem } from "../client/src/components/ui/Menu";
import type { CanvasNode } from "../client/src/lib/types";

const node = (patch: Partial<CanvasNode>): CanvasNode =>
  ({
    id: 1, kind: "image", title: "图", x: 0, y: 0, w: 200, h: 200, z: 1,
    color: "orange", data: {}, imageUrl: "i.png", thumbUrl: "t.png",
    ...patch,
  }) as CanvasNode;

describe("generateGate 单源判定", () => {
  test("可生成种类与批量队列同一清单（含 subject）", () => {
    expect(GENERATABLE_KINDS).toContain("subject");
    for (const kind of GENERATABLE_KINDS) expect(isGeneratableKind(kind)).toBe(true);
    for (const kind of ["text", "note", "frame", "comment", "shape", "audio", "ui", "lottie"] as const) {
      expect(generateGate(kind, false)).toEqual({ visible: false, disabled: true });
    }
  });
  test("生成中禁用、未生成可用", () => {
    expect(generateGate("subject", true)).toEqual({ visible: true, disabled: true });
    expect(generateGate("shot", false)).toEqual({ visible: true, disabled: false });
  });
});

describe("pasteGate / flipGate / layerGate", () => {
  test("空剪贴板禁用粘贴", () => {
    expect(pasteGate(0).disabled).toBe(true);
    expect(pasteGate(2).disabled).toBe(false);
  });
  test("flipGate 与 planFlip blocked 一致（空选/锁定/不可翻/多选全锁）", () => {
    const cases = [
      [],
      [node({ kind: "text" })],
      [node({ data: { layerLocked: "1" } })],
      [node({ id: 1, data: { layerLocked: "1" } }), node({ id: 2, kind: "frame" })],
      [node({ id: 1 }), node({ id: 2, x: 300 })],
      [node({})],
    ];
    for (const cards of cases) {
      const plan = planFlip(cards, "h");
      expect(flipGate(cards).disabled).toBe(plan.blocked != null);
    }
  });
  test("图层边界：最上/最下/单卡禁用对应方向", () => {
    expect(layerGate("top", 2, 3).disabled).toBe(true);
    expect(layerGate("up", 2, 3).disabled).toBe(true);
    expect(layerGate("down", 2, 3).disabled).toBe(false);
    expect(layerGate("bottom", 0, 3).disabled).toBe(true);
    expect(layerGate("down", 0, 3).disabled).toBe(true);
    expect(layerGate("up", 0, 3).disabled).toBe(false);
    expect(layerGate("up", 0, 1).disabled).toBe(true);
    expect(layerGate("up", -1, 3).disabled).toBe(true);
  });
  test("layerPositionOf：置顶浮最上、frame 不占位（目标除外）", () => {
    const nodes = [
      node({ id: 1, z: 5 }),
      node({ id: 2, z: 1, data: { pinned: "1" } }),
      node({ id: 3, kind: "frame", z: 0 }),
      node({ id: 4, z: 2 }),
    ];
    expect(layerPositionOf(nodes, 2)).toEqual({ index: 2, total: 3 });
    expect(layerPositionOf(nodes, 4)).toEqual({ index: 0, total: 3 });
    expect(layerPositionOf(nodes, 3)).toEqual({ index: 0, total: 4 });
    expect(layerPositionOf(nodes, 99).index).toBe(-1);
  });
});

const noop = () => {};
function contextMenuHtml(patch: Record<string, unknown>): string {
  const target = node({ id: 7, kind: "subject", title: "主体" });
  const props = {
    addCommentFor: async () => {}, addNode: noop, canvasRef: { current: null },
    canvasSize: { w: 1200, h: 800 }, clipboardEmpty: true,
    contextMenu: { x: 10, y: 10, worldX: 0, worldY: 0, nodeId: 7, edgeId: null, createOnly: false },
    copyNodePack: noop, createFrameAround: noop, deleteEdge: { mutate: noop },
    deleteSelection: noop, detectDuplicates: async () => {}, duplicateSelection: noop,
    edges: [], exportTransparentZip: async () => {}, exportZip: noop, fitAll: noop,
    generateFromCard: { mutate: noop }, generatingId: null, groupScopeOf: () => "all",
    lockGuidesFor: noop, clearLockedGuides: noop, lockedGuideCount: 0, moveLayer: noop,
    nodeById: new Map([[7, target]]), nodes: [target], openImageEditor: noop,
    openPngExport: noop, pasteClipboard: noop, pickImageFor: noop, runBatchGenerate: noop,
    selectedIds: [7], selectAllWhole: noop, selectedNodes: [target],
    setConnectFromId: noop, setContextMenu: noop, setDataPanel: noop, setPreviewId: noop,
    setSelectedEdgeId: noop, setSelectedId: noop, setSelection: noop, setShowStory: noop,
    setVariantInstruction: noop, setVariantNodeId: noop, showNotice: noop,
    tidyLayout: noop, toggleFavorite: noop, toggleLayerLock: noop, togglePin: noop,
    setCardStatus: noop, setCardDue: noop, uploadSpotRef: { current: null },
    ...patch,
  };
  return renderToString(<ContextMenu {...(props as unknown as ComponentProps<typeof ContextMenu>)} />);
}

describe("右键菜单门控渲染", () => {
  test("subject 卡有生成入口（与顶栏一致）；生成中禁用并标生成中", () => {
    const idle = contextMenuHtml({});
    expect(idle).toContain("AI 生成新图");
    expect(idle).toContain("多版本生成，九宫格挑选");
    const busy = contextMenuHtml({ generatingId: 7 });
    expect(busy).toContain("生成中");
    expect(busy).toContain("disabled");
    // 单卡即最上也是最下：四个图层动作全禁用并说明
    expect(busy).toContain("已在最上层");
    expect(busy).toContain("已在最下层");
  });
  test("空白菜单空剪贴板禁用粘贴、有内容可用", () => {
    const blank = {
      contextMenu: { x: 10, y: 10, worldX: 0, worldY: 0, nodeId: null, edgeId: null, createOnly: false },
    };
    expect(contextMenuHtml(blank)).toContain("剪贴板为空");
    const filled = contextMenuHtml({ ...blank, clipboardEmpty: false });
    expect(filled).toContain("Ctrl+V");
    expect(filled).not.toContain("剪贴板为空");
  });
  test("ContextMenuItem disabled 带 aria-disabled", () => {
    const html = renderToString(<ContextMenuItem label="粘贴" disabled onClick={noop} />);
    expect(html).toContain("disabled");
    expect(html).toContain('aria-disabled="true"');
  });
});
