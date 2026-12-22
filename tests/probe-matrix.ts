// Variant matrix props (v1.6.94): systematic prop/state
// combinations beyond rich/alt/empty — every card kind as
// the selected node, booleans flipped with dialogs open,
// string-union props cycled through their vocabularies, and
// degraded node data (no image, failed/running generation).
// Each variant is a real render + handler drive; assertions
// stay render/handler-error freedom under fixture data.
import { baseData, commonProps, makeNode, richNodes } from "./probe-fixtures";
import type { CanvasNode } from "../client/src/lib/types";

export const KINDS = [
  "text", "character", "image", "prompt", "shot", "note",
  "ipadapter", "instantid", "frame", "comment", "shape",
  "audio", "subject", "ui", "lottie",
] as const;

export function kindProps(kind: string): Record<string, unknown> {
  const nodes = richNodes();
  const node = nodes.find((n) => n.kind === kind) ??
    makeNode({ id: 42, kind: kind as CanvasNode["kind"], title: `${kind}卡` });
  return {
    ...commonProps(),
    node, selected: node, selectedNode: node, editorNode: node,
    inspectorNode: node, shot: node, selectedId: node.id,
    selectedIds: [node.id], selectedNodes: [node],
    data: { ...node.data }, uiNode: node, selectedUiFrame: node,
  };
}

/** Booleans flipped, every dialog/panel open, busy states on. */
export function flippedProps(): Record<string, unknown> {
  const base = commonProps();
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(base)) {
    if (typeof value === "boolean") out[key] = !value;
  }
  const nodes = richNodes();
  const node = nodes[2] as CanvasNode;
  return {
    ...out,
    readOnly: false, disabled: false, checked: false,
    generating: true, generatingId: node.id, presenting: true,
    presentIndex: 1, contextMenu: { x: 120, y: 90, nodeId: node.id },
    marquee: { x: 0, y: 0, w: 300, h: 200 },
    previewId: node.id, highlightId: node.id, draggingId: node.id,
    editingTextId: nodes[0]?.id ?? null, connectFromId: node.id,
    selectedEdgeId: 1, edgeInsertId: 1, edgeLabelDraft: "连线标签",
    freshNodeId: node.id, freshEdgeId: 1, variantNodeId: node.id,
    angleNodeId: node.id, refineNodeId: node.id, imageEditId: node.id,
    pngExportId: node.id, uiEditorId: nodes[11]?.id ?? null,
    prototypeStartId: nodes[11]?.id ?? null,
    batchDialog: "compress", dataPanel: "trash",
    showAiChat: true, showUiGenerate: true, showHistory: true,
    showHelp: true, showSearch: true, showBoards: true,
    showExportMenu: true, showTopMore: true, showMoreTools: true,
    showShapeMenu: true, showBatchMore: true, showBatchAlign: true,
    showBookmarks: true, showZoomMenu: true, showStory: true,
    showTemplates: true, showShortcuts: true, showGuide: true,
    queueExpanded: true,
    batchGen: {
      items: [
        { nodeId: 21, label: "镜头1", title: "镜头1", status: "running", attempts: 1 },
        { nodeId: 22, label: "镜头2", title: "镜头2", status: "failed", attempts: 2 },
        { nodeId: 23, label: "镜头3", title: "镜头3", status: "done", attempts: 1 },
        { nodeId: 24, label: "镜头4", title: "镜头4", status: "waiting", attempts: 0 },
      ],
      done: 1, total: 4,
    },
    syncConflict: { nodeCount: 13, updatedAt: "2026-12-22T09:00:00.000Z" },
    usingCache: true, opening: true, slowOpen: true,
    openError: "打开失败", isOnline: false, mutating: true,
    offlineQueue: [{ id: 1, label: "待同步编辑" }],
    duplicateGroups: [{ nodes: [nodes[2], nodes[3]], label: "同图", similarity: 98 }],
    cardSearchNav: { query: "小鹿", index: 0, total: 2 },
    backupReminderLabel: "该备份了", cardReminderLabel: "镜头到期",
    syncConflictNodeCount: 13,
    syncConflictUpdatedAt: "2026-12-22T09:00:00.000Z",
    bannerNode: node, videoFocus: { shotId: 21 },
    batchImageTool: "watermark", inspectorFocus: "prompt",
    timelinePreview: { shotId: 21, time: 1.5 },
    activeLayerId: "layer-1",
  };
}

const VOCAB: Record<string, string[]> = {
  tab: ["list", "grid", "trash", "activity", "backup", "health", "ops", "ai", "design", "export"],
  activeTab: ["list", "grid", "trash", "activity", "backup", "props", "layers", "tokens"],
  mode: ["edit", "view", "create", "video", "image", "mixed", "canvas", "kanban", "calendar", "gantt"],
  boardView: ["canvas", "kanban", "calendar", "gantt"],
  view: ["canvas", "kanban", "calendar", "gantt", "list", "grid"],
  activeView: ["canvas", "kanban", "calendar", "gantt"],
  panel: ["assets", "layers", "inspector", "generate", "history", "search"],
  section: ["main", "props", "style", "anim", "audio", "shot", "lock"],
  scope: ["board", "all", "workspace"],
  format: ["png", "jpg", "webp", "gif", "mp4", "zip", "md", "json"],
  orientation: ["square", "landscape", "portrait"],
  theme: ["dark", "light"],
  locale: ["zh", "en"],
  language: ["zh-CN", "en"],
  category: ["全部", "角色", "场景", "道具"],
  status: ["done", "running", "failed", "queued", "draft"],
  cardStatus: ["done", "running", "failed", "queued", "draft"],
  sort: ["recent", "name", "kind"],
  order: ["desc", "asc"],
  align: ["left", "center", "right"],
  variant: ["primary", "ghost", "danger", "dangerSoft", "soft"],
  size: ["sm", "md", "lg"],
  assetsTab: ["list", "grid", "library", "subjects", "templates"],
  dataPanel: ["backup", "trash", "activity", "health", "ops"],
  lastDataTab: ["backup", "trash", "activity", "health", "ops"],
  imageEditTab: ["edit", "cutout", "anim", "upscale", "refine"],
  pngExportMode: ["card", "canvas", "selection", "transparent"],
  genSize: ["square", "landscape", "portrait"],
  gridDensity: ["normal", "dense", "sparse", "off"],
  canvasBg: ["dots", "grid", "plain"],
  provider: ["custom", "openai", "deepseek", "kling", "seedance"],
  batchDialog: ["compress", "watermark", "rename", "tag"],
  batchImageTool: ["watermark", "compress", "cutout"],
  inspectorFocus: ["prompt", "title", "dialogue", "note"],
};

/** String-union props cycled: variant i takes vocab[i % len]. */
export function vocabProps(i: number): Record<string, unknown> {
  const out: Record<string, unknown> = { ...commonProps() };
  for (const [key, values] of Object.entries(VOCAB)) {
    out[key] = values[i % values.length];
  }
  return out;
}

/** Degraded node data: no image, failed/running states,
 *  empty strings, locked/hidden/pinned combos. */
export function degradedProps(i: number): Record<string, unknown> {
  const states = [
    { genStatus: "failed", status: "failed", qcVerdict: "fail" },
    { genStatus: "running", status: "running", qcVerdict: "" },
    { locked: "1", hidden: "1", pinned: "", favorite: "" },
    { text: "", prompt: "", dialogue: "", title: "" },
  ];
  const patch = states[i % states.length] as unknown as Record<string, string>;
  const node = makeNode({
    id: 3, kind: "image", title: patch.title ?? "无图卡",
    imageUrl: null, thumbUrl: null, imageBlobKey: null,
    thumbBlobKey: null, data: { ...baseData, ...patch },
  });
  const nodes = richNodes().map((n) =>
    n.id === 3 ? node : { ...n, data: { ...n.data, ...patch } });
  return {
    ...commonProps(),
    nodes, allNodes: nodes, visibleNodes: nodes, items: nodes,
    assets: nodes, targets: nodes, results: nodes, matches: nodes,
    recent: nodes, library: nodes,
    node, selected: node, selectedNode: node, editorNode: node,
    inspectorNode: node, data: { ...node.data },
    src: "", imageUrl: "", thumbUrl: "", title: node.title,
    text: "", value: "", query: "不存在的卡", search: "不存在",
    nodeById: new Map(nodes.map((n) => [n.id, n])),
  };
}
