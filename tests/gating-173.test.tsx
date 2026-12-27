// v1.7.3 audit: external-link opening paths + action gating
// consistency. Read-only must refuse every mutating entry the
// same way (palette / zoom bar / history / project menu /
// bookmarks / asset list / templates / AI result), view+copy
// stay live; layer-locked cards keep their size under batch
// resize + gen-size like every other geometry action; JSON
// Canvas link nodes judge schemes through lib/link-safety.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { genSizePatches } from "../client/src/lib/gen-size";
import { batchResizePatches } from "../client/src/lib/batch-edit";
import { buildJsonCanvas, parseJsonCanvas } from "../client/src/lib/json-canvas";
import { LinkifiedText } from "../client/src/components/ui/LinkifiedText";
import { HistoryPanel } from "../client/src/components/panels/HistoryPanel";
import { BoardMenu } from "../client/src/components/panels/BoardMenu";
import { BookmarkMenu } from "../client/src/components/panels/BookmarkMenu";
import { ZoomBar } from "../client/src/components/chrome/ZoomBar";
import { AssetRow } from "../client/src/components/panels/AssetRow";
import { AiChatResult } from "../client/src/components/panels/AiChatResult";
import { TailOverlays } from "../client/src/components/chrome/TailOverlays";
import type { CanvasNode, Kind } from "../client/src/lib/types";

const noop = () => {};
const node = (id: number, kind: Kind, over: Partial<CanvasNode> = {}): CanvasNode => ({
  id, boardId: 1, kind, title: `卡${id}`, x: 0, y: 0, w: 200, h: 120, z: id,
  color: "blue", data: {}, imageUrl: null, thumbUrl: null, genVideoUrl: null,
  imageBlobKey: null, thumbBlobKey: null, updatedAt: "2026-12-23T00:00:00Z",
  ...over,
});
const withQc = (el: React.ReactNode) =>
  renderToString(
    <QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>,
  );

describe("锁定卡几何 gating 一致（v1.7.3）", () => {
  test("genSizePatches 跳过 layerLocked，未锁正常改", () => {
    const patches = genSizePatches([
      { id: 1, w: 200, h: 200, data: {} },
      { id: 2, w: 200, h: 200, data: { layerLocked: "1" } },
    ], "16:9");
    expect(patches.map((p) => p.id)).toEqual([1]);
    expect(genSizePatches(
      [{ id: 2, w: 200, h: 200, data: { layerLocked: "1" } }], "16:9",
    )).toEqual([]);
  });

  test("batchResizePatches 跳过 layerLocked，same 仍可借锁定首卡尺寸", () => {
    const targets: { id: number; w: number; h: number; data?: Record<string, string> }[] = [
      { id: 1, w: 300, h: 200, data: { layerLocked: "1" } },
      { id: 2, w: 100, h: 100, data: {} },
      { id: 3, w: 100, h: 100 },
    ];
    expect(batchResizePatches(targets, { mode: "scale", value: 150 })
      .map((p) => p.id)).toEqual([2, 3]);
    expect(batchResizePatches(targets, { mode: "same", value: 0 }))
      .toEqual([
        { id: 2, w: 300, h: 200 },
        { id: 3, w: 300, h: 200 },
      ]);
  });
});

describe("外链打开路径一致（v1.7.3）", () => {
  test("LinkifiedText：https 新标签 noopener，危险 scheme 无 href，相对路径同页", () => {
    const html = renderToString(
      <LinkifiedText text="看 https://example.com/a 和 javascript:alert(1) 还有 [站内](/boards/1)" />,
    );
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain("已拦截不安全链接");
    expect(html).toContain('href="/boards/1"');
  });

  test("JSON Canvas 导出：只有 http/https 成 link 节点，mailto/危险 scheme 降级 text", () => {
    const doc = buildJsonCanvas([
      node(1, "note", { data: { url: "https://example.com" } }),
      node(2, "note", { data: { url: "mailto:a@example.com" } }),
      node(3, "note", { data: { url: "javascript:alert(1)" } }),
      node(4, "note", { data: { url: "//example.org/x" } }),
      node(5, "note", { data: { url: "weixin://dl/business" } }),
    ], []);
    expect(doc.nodes.map((n) => n.type))
      .toEqual(["link", "text", "text", "link", "text"]);
    const link4 = doc.nodes[3];
    expect(link4?.type === "link" ? link4.url : null)
      .toBe("https://example.org/x");
  });

  test("JSON Canvas 导入：危险 scheme 不进 data.url，https 保留", () => {
    const parsed = parseJsonCanvas(JSON.stringify({
      nodes: [
        { id: "a", type: "link", x: 0, y: 0, width: 200, height: 100, url: "javascript:alert(1)" },
        { id: "b", type: "link", x: 0, y: 0, width: 200, height: 100, url: "https://example.com" },
        { id: "c", type: "link", x: 0, y: 0, width: 200, height: 100, url: "data:text/html,<script>1</script>" },
      ],
      edges: [],
    }));
    expect(parsed.nodes).toHaveLength(3);
    expect(parsed.nodes[0]?.data.url).toBeUndefined();
    expect(parsed.nodes[1]?.data.url).toBe("https://example.com");
    expect(parsed.nodes[2]?.data.url).toBeUndefined();
  });
});

describe("只读 gating 一致（v1.7.3）", () => {
  const snap = {
    id: 7, boardId: 1, name: "定稿前", kind: "manual" as const, nodeCount: 3,
    edgeCount: 1, createdAt: "2026-12-23T00:00:00Z",
  };
  const historyProps = {
    snapshots: [snap], total: 1, loading: false, saving: false,
    restoring: false, onClose: noop, onSaveManual: noop,
    onRestore: noop, onDelete: noop, currentNodes: [],
  };

  test("版本历史：只读保留预览对比，隐藏保存/恢复/删除", () => {
    const ro = renderToString(<HistoryPanel {...historyProps} readOnly />);
    expect(ro).toContain("预览对比");
    expect(ro).not.toContain("保存版本");
    expect(ro).not.toContain("恢复到这个版本");
    expect(ro).not.toContain("删除版本");
    const rw = renderToString(<HistoryPanel {...historyProps} />);
    expect(rw).toContain("保存版本");
    expect(rw).toContain("恢复到这个版本");
    expect(rw).toContain("删除版本");
  });

  test("项目菜单：只读保留切换/归档，隐藏新建/改名/删除", () => {
    const boards = [
      { id: 1, name: "项目甲", nodeCount: 3, rev: 1, updatedAt: "" },
      { id: 2, name: "项目乙", nodeCount: 1, rev: 1, updatedAt: "" },
    ];
    const base = {
      leaving: false, boards, activeId: 1, onSwitch: noop,
      onClose: noop, invalidateWorkspace: noop, showNotice: noop,
      onOpenStory: noop,
    };
    const ro = withQc(<BoardMenu {...base} readOnly />);
    expect(ro).toContain("切换到项目 项目乙");
    expect(ro).toContain("归档项目 项目甲");
    expect(ro).not.toContain("新建画布");
    expect(ro).not.toContain("重命名项目");
    expect(ro).not.toContain("删除项目");
    const rw = withQc(<BoardMenu {...base} />);
    expect(rw).toContain("新建画布");
    expect(rw).toContain("重命名项目 项目甲");
    expect(rw).toContain("删除项目 项目甲");
  });

  test("书签菜单：只读隐藏保存当前视角", () => {
    const base = {
      leaving: false, boardId: 1, viewport: { x: 0, y: 0, k: 1 },
      onJump: noop, onClose: noop, showNotice: noop,
    };
    expect(withQc(<BookmarkMenu {...base} readOnly />))
      .not.toContain("保存当前");
    expect(withQc(<BookmarkMenu {...base} />)).toContain("保存当前");
  });

  test("底栏：只读禁用撤销/重做（与快捷键一致），缩放保留", () => {
    const base = {
      activeBoardId: 1, animateViewport: noop,
      bookmarksPresence: { mounted: false, leaving: false },
      closeMenus: noop, closePanels: noop, fitAll: noop,
      zoomToSelection: noop, canRedo: true, canUndo: true,
      historyBusy: false, redo: noop, setShowAssets: noop,
      setShowBookmarks: noop, setShowLayers: noop,
      setShowTimeline: noop, showBookmarks: false, showLayers: false,
      showMinimap: true, showNotice: noop, showTimeline: false,
      toggleMinimap: noop, undo: noop, viewport: { x: 0, y: 0, k: 1 },
      zoomStep: noop, showZoomMenu: false, setShowZoomMenu: noop,
    };
    const ro = renderToString(<ZoomBar {...base} readOnly />);
    const undoBtn = ro.match(/<button[^>]*aria-label="撤销"[^>]*>/)?.[0] ?? "";
    const redoBtn = ro.match(/<button[^>]*aria-label="重做"[^>]*>/)?.[0] ?? "";
    expect(undoBtn).toContain("disabled");
    expect(redoBtn).toContain("disabled");
    expect(ro).toContain("100%");
    const rw = renderToString(<ZoomBar {...base} />);
    expect(rw.match(/<button[^>]*aria-label="撤销"[^>]*>/)?.[0] ?? "")
      .not.toContain("disabled");
  });

  test("资产行：只读隐藏收藏/隐藏，定位保留", () => {
    const base = {
      node: node(1, "character", { title: "小鹿" }), index: 0,
      query: "", isCurrentHit: false, isSimilar: false,
      onToggleSimilar: noop, sortMode: "default" as const,
      usageCount: 0, frameMemberCount: 0, onFocus: noop,
      onPreview: noop, onToggleHidden: noop, onToggleFavorite: noop,
    };
    const ro = renderToString(<AssetRow {...base} readOnly />);
    expect(ro).toContain("定位到小鹿");
    expect(ro).not.toContain("收藏小鹿");
    expect(ro).not.toContain("隐藏小鹿");
    const rw = renderToString(<AssetRow {...base} />);
    expect(rw).toContain("收藏小鹿");
    expect(rw).toContain("隐藏小鹿");
  });

  test("AI 结果：只读保留复制，隐藏写回/拆镜/存便签", () => {
    const base = {
      sentLog: [], aiPending: false,
      aiResult: {
        nodeId: 1, mode: "rewrite-prompt" as const, text: "新提示词",
        shots: [{ title: "镜头一", shotSize: "", scene: "", action: "",
          camera: "", dialogue: "", duration: "", angle: "", lighting: "", beats: "" }],
      },
      aiNode: node(1, "character"), aiCreatingShots: false,
      writeBackAi: noop, createAiShots: async () => {},
      saveAiAsNote: async () => {}, showNotice: noop,
    };
    const ro = renderToString(<AiChatResult {...base} readOnly />);
    expect(ro).toContain("复制 AI 结果");
    expect(ro).not.toContain("写回卡片");
    expect(ro).not.toContain("存为便签");
    const rw = renderToString(<AiChatResult {...base} />);
    expect(rw).toContain("写回卡片");
    expect(rw).toContain("存为便签");
  });

  test("命令面板：只读隐藏新建/整理/导入命令，查看命令保留", () => {
    const base = {
      activeBoardId: 1, addNode: noop, batchInputRef: { current: null },
      boards: [], dismissNotice: noop, exportMarkdown: async () => {},
      finishGuide: noop, fitAll: noop, zoomToSelection: noop, zoomActual: noop,
      folderInputRef: { current: null }, guideStep: 0, handTool: false,
      insertFromLibrary: async () => {}, jumpToCard: noop, nodes: [],
      notice: null, noticeLeaving: false, opening: false,
      pickLottieFor: noop, recentCards: [], selected: null,
      setBoardId: noop, setConnectFromId: noop, setDataPanel: noop,
      setGuideStep: noop, setHandTool: noop, setPrototypeStartId: noop,
      setSelectedEdgeId: noop, setSelectedId: noop, setShowAssets: noop,
      setShowGuide: noop, setShowHelp: noop, setShowHistory: noop,
      setShowLayers: noop, setShowMinimap: noop, setShowSearch: noop,
      setShowShortcuts: noop, setShowTimeline: noop,
      setShowUiGenerate: noop, setTextToolArmed: noop, setTheme: noop,
      showGuide: false, showMinimap: false, showNotice: noop,
      showSearch: true, showShortcuts: false, smoothMode: false,
      theme: "dark" as const, gridDensity: "standard" as const,
      setGridDensity: noop, canvasBg: "dark", setCanvasBg: noop,
      tidyLayout: noop, toggleSmoothMode: noop,
    };
    const ro = withQc(<TailOverlays {...base} readOnly />);
    expect(ro).toContain("适应全部卡片");
    expect(ro).toContain("原型预览");
    expect(ro).not.toContain("新建文字卡");
    expect(ro).not.toContain("智能整理布局");
    expect(ro).not.toContain("批量导入资产");
    expect(ro).not.toContain("AI 一句话生成 UI 界面");
    const rw = withQc(<TailOverlays {...base} readOnly={false} />);
    expect(rw).toContain("新建 UI 设计画板");
  });
});
