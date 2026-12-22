// Alt/empty prop variants + per-component overrides for the
// probe batches (v1.6.94). altProps flips the state flags
// commonProps leaves off (dialogs open, presenting,
// generating, read-only, context menu, marquee, preview…)
// so conditional surfaces render; emptyProps empties the
// collections so empty branches render. overridesFor holds
// the few components whose props have a specific shape the
// common bag cannot guess.
import { commonProps, makeNode, richEdges, richNodes } from "./probe-fixtures";
import { autoProps, spy } from "./probe-harness";

export function altProps(): Record<string, unknown> {
  const nodes = richNodes();
  return {
    ...commonProps(),
    readOnly: true,
    generating: true,
    generatingId: 3,
    presenting: true,
    presentIndex: 1,
    mode: "view",
    tab: "history",
    activeTab: "history",
    assetsTab: "library",
    boardView: "kanban",
    theme: "light",
    locale: "en",
    language: "en-US",
    format: "webp",
    orientation: "landscape",
    category: "角色",
    status: "todo",
    query: "小鹿",
    search: "小鹿",
    filter: "小鹿",
    keyword: "小鹿",
    checked: false,
    disabled: true,
    leaving: true,
    primary: false,
    locked: true,
    hidden: true,
    showAssets: false,
    showLayers: false,
    showTimeline: false,
    showMinimap: false,
    showHelp: true,
    showSearch: true,
    showBoards: true,
    showExportMenu: true,
    showTopMore: true,
    showMoreTools: true,
    showShapeMenu: true,
    showBatchMore: true,
    showBatchAlign: true,
    showBookmarks: true,
    showZoomMenu: true,
    showStory: true,
    showTemplates: true,
    showShortcuts: true,
    showGuide: true,
    guideStep: 2,
    showAiChat: true,
    showUiGenerate: true,
    showHistory: true,
    handTool: true,
    spaceDown: true,
    panning: true,
    textToolArmed: true,
    layoutAnimating: true,
    gridDensity: "dense",
    canvasBg: "grid",
    marquee: { x0: 0, y0: 0, x1: 400, y1: 300 },
    snapGuides: {
      x: 200, y: 240, labelX: "200", labelY: "240",
      atX: 200, atY: 240,
      measures: [{ x1: 0, y1: 0, x2: 200, y2: 0, label: "200", vertical: false }],
    },
    lockedGuides: [{ axis: "x", at: 200 }],
    contextMenu: { x: 120, y: 90, nodeId: 3, kind: "node" },
    previewId: 3,
    highlightId: 3,
    draggingId: 3,
    editingTextId: 1,
    connectFromId: 2,
    selectedEdgeId: 101,
    selectedEdge: richEdges()[0],
    connectPreview: { x1: 0, y1: 0, x2: 200, y2: 160 },
    edgeInsertId: 101,
    edgeLabelDraft: "新标签",
    freshNodeId: 3,
    freshEdgeId: 101,
    staggerBoardId: 1,
    activeLayerId: "layer-1",
    timelinePreview: { shotId: 21, time: 1.5, playing: true },
    inspectorFocus: "title",
    variantNodeId: 3,
    angleNodeId: 3,
    refineNodeId: 3,
    imageEditId: 3,
    pngExportId: 3,
    uiEditorId: 12,
    prototypeStartId: 12,
    batchDialog: "rename",
    dataPanel: "trash",
    duplicateGroups: [
      { nodes: [nodes[2], nodes[3]], kind: "same-file", similarity: 1, label: "同一文件" },
    ],
    duplicateBusy: true,
    duplicateMerging: true,
    duplicateKeeper: { 0: 3 },
    smoothMode: true,
    queueExpanded: true,
    queueNow: { nodeId: 3, label: "生成中", progress: 40 },
    batchGen: {
      total: 4, done: 1, failed: 0, running: true,
      items: [
        { nodeId: 3, label: "镜头1", title: "镜头1", status: "done", attempts: 0 },
        { nodeId: 5, label: "镜头2", title: "镜头2", status: "running", attempts: 1 },
        { nodeId: 6, label: "镜头3", title: "镜头3", status: "waiting", attempts: 0 },
      ],
    },
    variantInstruction: "换成夜晚",
    imageEditTab: "cutout",
    pngExportMode: "board",
    lastDataTab: "activity",
    exportBusy: true,
    readOnlyManual: true,
    offlineQueue: [{ id: 1, label: "待同步编辑" }],
    cardSearchNav: { boardId: 1, query: "小鹿", hitIds: [3, 5], currentId: 3 },
    pointerWorld: { x: 320, y: 240 },
    overrides: { 3: { x: 140, y: 160 } },
    batchImageTool: "compress",
    videoFocus: { nodeId: 5, time: 1.2 },
    backupReminderLabel: "该备份了",
    cardReminderLabel: "有卡片到期",
    syncConflict: { nodeCount: 13 },
    syncConflictNodeCount: 13,
    syncConflictUpdatedAt: "2026-12-22T09:00:00.000Z",
    usingCache: true,
    opening: true,
    openError: "打开失败",
    slowOpen: true,
    isOnline: false,
    mutating: true,
    historyBusy: true,
    canUndo: false,
    canRedo: false,
    notice: { text: "出错了", kind: "error" },
    viewport: { x: -200, y: -120, k: 0.5 },
    viewportK: 0.5,
    zoom: 0.5,
    scale: 0.5,
    k: 0.5,
    selectedId: null,
    selectedIds: [],
    selected: null,
    selectedNode: null,
  };
}

export function emptyProps(): Record<string, unknown> {
  const empty: Record<string, unknown> = {
    ...commonProps(),
    nodes: [], allNodes: [], edges: [], boards: [], shots: [],
    selectedNodes: [], selectedId: null, selectedIds: [],
    activeBoard: null, board: null, boardName: "",
    linkedCharacters: [], linkedAudio: [], linkedPrompts: [],
    targets: [], items: [], assets: [], subjects: [],
    characters: [], prompts: [], frames: [], comments: [],
    results: [], matches: [], recent: [], library: [],
    visibleNodes: [], visibleEdges: [], presentOrder: [],
    layerOrder: [], uiFrameNodes: [], selectedUiFrame: null,
    codeTarget: { mode: "blocked", reason: "没有可导出的画板" }, inspectorNode: null, total: 0, count: 0,
    text: "", value: "", title: "", label: "", query: "",
    nodeById: new Map(),
    screens: [],
    elements: [],
  };
  return empty;
}

const OVERRIDES: Record<string, () => Record<string, unknown>> = {
  // NodeCard/CardBody family key off a single card + geometry.
  NodeCard: () => ({ node: makeNode({ id: 3 }), selected: true }),
  // Editor workspace sections key off the editor model.
  EditorTimeline: () => ({ playhead: 1.5, playing: true }),
  ProgramMonitor: () => ({ playing: true, time: 1.5 }),
  // Queue rows need a live batch shape.
  AudioMixSection: () => ({
    node: makeNode({ id: 10, kind: "audio", title: "配音" }),
    audioMixOpen: true,
  }),
  LockSection: () => ({
    node: makeNode({ id: 2, kind: "character", title: "小鹿" }),
    lockOpen: true, locked: false,
    props: autoProps(commonProps()).props,
  }),
  LottieInspectorSection: () => ({
    node: makeNode({ id: 13, kind: "lottie", title: "动图" }),
    animOpen: true,
    props: autoProps(commonProps()).props,
  }),
  MoreFieldsSection: () => ({ moreFieldsOpen: true }),
  ShapeStyleSection: () => ({
    node: makeNode({ id: 9, kind: "shape", title: "图形" }),
    textStyleOpen: true,
  }),
  ShotFramesSection: () => ({
    node: makeNode({ id: 21, kind: "shot", title: "镜头1" }),
    shotExtraOpen: true,
    props: autoProps(commonProps()).props,
  }),
  AnimInspectorSection: () => ({
    animOpen: true,
    props: autoProps(commonProps()).props,
  }),
  PropsSection: () => ({ propsOpen: true }),
  BoardDialogs: () => ({ boardView: "kanban" }),
  CanvasDialogs: () => ({
    showHistory: true, showStory: true, showTemplates: true,
    showUiGenerate: true, previewId: 3, dataPanel: "trash",
  }),
  AssetColumn: () => ({ assetsTab: "list", showLayers: false }),
  LayerEditor: () => ({
    layer: {
      id: "layer-1", kind: "text", name: "文字层", hidden: false,
      locked: false, opacity: 1,
      overlay: {
        id: "layer-1", kind: "text", text: "小鹿", curve: 0,
        bold: true, font: "rounded", color: "#f97316", size: 0.08,
        strokeTextWidth: 0, textStroke: false, strokeWidth: 2,
        strokeColor: "#111827", fill: "#fff7ed", shape: "rect",
        x: 10, y: 10, w: 160, h: 48, opacity: 1, radius: 12,
        locked: false, blend: "normal",
      },
    },
    card: makeNode({ id: 3 }),
  }),
  GenerationQueue: () => ({
    batchGen: {
      total: 4, done: 2, failed: 1, running: true, label: "批量生成",
      items: [
        { nodeId: 3, label: "镜头1", title: "镜头1", status: "done", attempts: 0 },
        { nodeId: 5, label: "镜头2", title: "镜头2", status: "failed", attempts: 2, error: "超时" },
      ],
    },
    queueNow: { nodeId: 3, label: "镜头1", progress: 50 },
    queueExpanded: true,
  }),
  DuplicateCleanup: () => ({
    duplicateGroups: [
      {
        nodes: [makeNode({ id: 3 }), makeNode({ id: 4, title: "副本" })],
        kind: "same-picture", similarity: 0.98, label: "同一画面",
      },
    ],
  }),
  ContextMenu: () => ({
    contextMenu: { x: 120, y: 90, nodeId: 3, kind: "node" },
  }),
  // Toast/notice surfaces.
  Toast: () => ({ notice: { text: "已保存", kind: "success" }, leaving: false }),
  // Dialog shells render children + header.
  DialogShell: () => ({ title: "对话框", children: "内容" }),
  DialogPanel: () => ({ title: "面板", children: "内容" }),
  DialogHeader: () => ({ title: "标题", onClose: spy() }),
  // FileInputs needs real ref objects.
  FileInputs: () => ({
    fileInputRef: { current: null },
    audioInputRef: { current: null },
    lottieInputRef: { current: null },
    importInputRef: { current: null },
    batchInputRef: { current: null },
    folderInputRef: { current: null },
  }),
};

const OPEN_OVERRIDES: Record<string, () => Record<string, unknown>> = {
  ShotQcSection: () => ({
    node: makeNode({ id: 21, kind: "shot", title: "镜头1" }),
    qcOpen: true,
    props: autoProps(commonProps()).props,
  }),
  TextStyleSection: () => ({
    node: makeNode({ id: 1, kind: "text", title: "文字卡" }),
    textStyleOpen: true,
  }),
  CanvasBanners: () => ({
    bannerNode: makeNode({ id: 3 }),
    backupReminderLabel: "该备份了",
    cardReminderLabel: "有卡片到期",
    isOnline: false,
    offlineQueue: [{ id: 1, label: "待同步" }],
    usingCache: true,
  }),
  CanvasEmptyState: () => ({ nodes: [], opening: false, openError: false }),
  SearchNavCapsule: () => ({
    cardSearchNav: { boardId: 1, query: "小鹿", hitIds: [3, 5], currentId: 3 },
    assetsPresence: { mounted: false, leaving: false },
  }),
  CardTopBarTextGroup: () => ({
    isText: true,
    node: makeNode({ id: 1, kind: "text", title: "文字卡" }),
  }),
  AudioMixSection: () => ({
    node: makeNode({ id: 10, kind: "audio", title: "配音" }),
    audioMixOpen: true,
  }),
  LockSection: () => ({
    node: makeNode({ id: 2, kind: "character", title: "小鹿" }),
    lockOpen: true, locked: false,
    props: autoProps(commonProps()).props,
  }),
  LottieInspectorSection: () => ({
    node: makeNode({ id: 13, kind: "lottie", title: "动图" }),
    animOpen: true,
    props: autoProps(commonProps()).props,
  }),
  MoreFieldsSection: () => ({ moreFieldsOpen: true }),
  ShapeStyleSection: () => ({
    node: makeNode({ id: 9, kind: "shape", title: "图形" }),
    textStyleOpen: true,
  }),
  ShotFramesSection: () => ({
    node: makeNode({ id: 21, kind: "shot", title: "镜头1" }),
    shotExtraOpen: true,
    props: autoProps(commonProps()).props,
  }),
  AnimInspectorSection: () => ({
    animOpen: true,
    props: autoProps(commonProps()).props,
  }),
  PropsSection: () => ({ propsOpen: true }),
  BoardDialogs: () => ({ boardView: "kanban" }),
  CanvasDialogs: () => ({
    showHistory: true, showStory: true, showTemplates: true,
    showUiGenerate: true, previewId: 3, dataPanel: "trash",
  }),
  AssetColumn: () => ({ assetsTab: "list", showLayers: false }),
  LayerEditor: () => ({
    layer: {
      id: "layer-1", kind: "text", name: "文字层", hidden: false,
      locked: false, opacity: 1,
      overlay: {
        id: "layer-1", kind: "text", text: "小鹿", curve: 0,
        bold: true, font: "rounded", color: "#f97316", size: 0.08,
        strokeTextWidth: 0, textStroke: false, strokeWidth: 2,
        strokeColor: "#111827", fill: "#fff7ed", shape: "rect",
        x: 10, y: 10, w: 160, h: 48, opacity: 1, radius: 12,
        locked: false, blend: "normal",
      },
    },
    card: makeNode({ id: 3 }),
  }),
  GenerationQueue: () => ({
    batchGen: {
      total: 3, done: 1, failed: 0, running: true,
      items: [
        { nodeId: 3, label: "镜头1", title: "镜头1", status: "done", attempts: 0 },
        { nodeId: 5, label: "镜头2", title: "镜头2", status: "running", attempts: 1 },
      ],
    },
    queueNow: 5,
    queueExpanded: true,
    batchCancelRef: { current: false },
    batchSkipRef: { current: new Set<string>() },
  }),
};

export function overridesFor(name: string): Record<string, unknown> {
  return { ...(OPEN_OVERRIDES[name]?.() ?? {}), ...(OVERRIDES[name]?.() ?? {}) };
}
