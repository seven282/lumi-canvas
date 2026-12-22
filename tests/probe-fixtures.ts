// Shared rich fixtures for probe behaviour tests (v1.6.94):
// one card per kind with the data fields panels actually
// read, so conditional branches render their data states
// instead of only empty states.
import type { Board, CanvasEdge, CanvasNode } from "../client/src/lib/types";

export const PNG_DATA =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

export const baseData: Record<string, string> = {
  text: "小鹿在森林里醒来，阳光洒在草地上。\n第二段：它走向溪边。",
  prompt: "小鹿lumi站在森林溪边，晨光，3D毛绒质感",
  negative: "模糊,变形,多余手指",
  dialogue: "lumi：早上好呀！",
  speaker: "lumi",
  scene: "森林溪边",
  shotSize: "中景",
  camera: "缓慢推近",
  action: "小鹿抬头看向镜头",
  lighting: "晨光逆光",
  sound: "鸟鸣与溪流声",
  duration: "4",
  transition: "叠化",
  transDur: "0.5",
  seq: "1",
  status: "done",
  category: "角色",
  note: "注意耳朵比例",
  tags: "小鹿,森林,治愈",
  collection: "小鹿lumi",
  favorite: "1",
  alias: "lumi",
  role: "主角",
  model: "seedance",
  size: "1024x1024",
  caption: "森林清晨",
  transcript: "早上好呀，今天也要元气满满。",
  volume: "80",
  fade: "0.3",
  due: "2026-12-25",
  qcVerdict: "pass",
  consistency: "92",
  genStatus: "done",
  cardBg: "#fff7ed",
  fileName: "lumi.png",
  beats: "醒来|走向溪边|抬头",
  keyframes: "0,50,100",
  refIds: "2,3",
  params: "{}",
  locked: "",
  hidden: "",
  pinned: "1",
  groupId: "g1",
  layerOrder: "",
  audioUrl: "blob:probe/audio",
  videoUrl: "blob:probe/video",
  subtitleStartSec: "0.5",
  startAt: "0",
  shotRole: "opening",
  label: "标签",
  cardType: "story",
  layers: JSON.stringify([
    { id: "ov-text", type: "text", name: "标题", text: "小鹿lumi",
      x: 0.5, y: 0.15, w: 0.6, h: 0.12, color: "#111827",
      bg: "#ffffff", size: 0.08, bold: true, align: "center",
      opacity: 0.95, blend: "multiply", shadow: 4, curve: 10,
      font: "rounded", textStroke: true,
      strokeTextColor: "#ffffff", strokeTextWidth: 2 },
    { id: "ov-shape", type: "shape", name: "徽章", shape: "ellipse",
      x: 0.7, y: 0.7, w: 0.2, h: 0.15, fill: "#fff7ed",
      strokeColor: "#f97316", strokeWidth: 2, opacity: 0.9,
      blend: "screen", shadow: 6 },
  ]),
  annotations: JSON.stringify([
    { x: 0.2, y: 0.2, w: 0.3, h: 0.25, note: "耳朵比例" },
    { x: 0.6, y: 0.5, w: 0.2, h: 0.2, note: "眼睛高光" },
  ]),
  layerState: JSON.stringify({
    background: { hidden: false, opacity: 0.95 },
    image: { blend: "multiply", shadow: 6 },
  }),
};

export function makeNode(patch: Partial<CanvasNode> = {}): CanvasNode {
  return {
    id: 1,
    boardId: 1,
    kind: "image",
    title: "小鹿主图",
    x: 100,
    y: 120,
    w: 280,
    h: 320,
    z: 1,
    color: "orange",
    data: { ...baseData },
    imageUrl: PNG_DATA,
    thumbUrl: PNG_DATA,
    imageBlobKey: "img-1",
    thumbBlobKey: "thumb-1",
    updatedAt: "2026-12-22T08:00:00.000Z",
    ...patch,
  } as CanvasNode;
}

export const KINDS = [
  "text", "character", "image", "prompt", "shot", "note",
  "frame", "comment", "shape", "audio", "subject", "ui", "lottie",
] as const;

export function richDesignJson(): string {
  const design = defaultDesign("phone", "ios-light");
  design.elements = UI_ELEMENT_TYPES.map((type, i) =>
    makeElement({
      id: `el-${i}`, type, x: 20, y: 40 + i * 30,
      w: 200, h: 48, text: `${type} 元素`,
    }));
  return serializeDesign(design);
}

export function richNodes(): CanvasNode[] {
  return KINDS.map((kind, i) =>
    makeNode({
      id: i + 1,
      kind,
      title: `${kind}卡${i + 1}`,
      x: 80 + i * 320,
      y: 100 + (i % 3) * 360,
      z: i + 1,
      data: {
        ...baseData,
        seq: String(i + 1),
        firstFrameId: "3",
        lastFrameId: "4",
        uiDesign: kind === "ui" ? richDesignJson() : "",
      },
    }),
  );
}

export function richEdges(): CanvasEdge[] {
  return [
    { id: 101, boardId: 1, fromId: 2, toId: 5, label: "角色参考" },
    { id: 102, boardId: 1, fromId: 4, toId: 5, label: "提示词" },
    { id: 103, boardId: 1, fromId: 5, toId: 6, label: "" },
    { id: 104, boardId: 1, fromId: 10, toId: 5, label: "配音" },
  ] as unknown as CanvasEdge[];
}

export function richBoards(): Board[] {
  return [
    {
      id: 1, name: "小鹿lumi", rev: 7, nodeCount: 13, edgeCount: 4,
      coverUrl: PNG_DATA, updatedAt: "2026-12-22T08:00:00.000Z",
      createdAt: "2026-12-16T08:00:00.000Z",
    },
    {
      id: 2, name: "App 设计", rev: 3, nodeCount: 5, edgeCount: 1,
      coverUrl: null, updatedAt: "2026-12-21T08:00:00.000Z",
      createdAt: "2026-12-18T08:00:00.000Z",
    },
  ] as unknown as Board[];
}

import { routeEdge } from "../client/src/lib/edge-routing";
import { defaultDesign, makeElement, UI_ELEMENT_TYPES } from "../client/src/lib/ui-design";
import { serializeDesign } from "../client/src/lib/ui-design-io";
import { editorClips } from "../client/src/lib/studio";
import { FakeElement } from "./probe-dom";
import { autoProps, el, spy } from "./probe-harness";

/** Rich common props bag: every name panels/chrome commonly
 *  read, filled with fixture data; callbacks are recording
 *  spies (autoProps fills the rest). Per-component tests
 *  override the few props whose shape is specific. */
export function commonProps(): Record<string, unknown> {
  const nodes = richNodes();
  const edges = richEdges();
  const boards = richBoards();
  const node = nodes[2] as CanvasNode;
  const shot = nodes[4] as CanvasNode;
  const shots = [1, 2, 3].map((i) =>
    makeNode({
      id: 20 + i, kind: "shot", title: `镜头${i}`,
      data: {
        ...node.data, seq: String(i), duration: String(3 + i),
        dialogue: `第${i}句台词`, transition: i === 1 ? "叠化" : "切",
      },
    }),
  );
  const design = defaultDesign("phone", "ios-light");
  const notice = spy();
  return {
    nodes, allNodes: nodes, edges, boards, node, shot, shots,
    selected: node, selectedNode: node, referenceNode: nodes[1],
    editorNode: node, selectedNodes: [node, shot],
    selectedId: node.id, selectedIds: [node.id, shot.id],
    activeBoard: boards[0], board: boards[0], boardId: 1,
    activeBoardId: 1, boardName: "小鹿lumi", boardView: "canvas",
    viewport: { x: 0, y: 0, k: 1 }, viewportK: 1,
    canvasSize: { width: 1280, height: 800 },
    canvasW: 1280, canvasH: 800, width: 1280, height: 800,
    design, screens: [{ nodeId: 12, title: "首页", design }],
    startNodeId: 12, uiNode: nodes[11],
    showNotice: notice, readOnly: false, generating: false,
    generatingId: null, title: "标题", label: "标签",
    subtitle: "副标题", hint: "提示", text: "示例文本",
    value: "示例值", mode: "edit", tab: "list", step: 1,
    total: 13, count: 13, time: 2.5, duration: 12,
    src: PNG_DATA, imageUrl: PNG_DATA, thumbUrl: PNG_DATA,
    placeholderSrc: PNG_DATA, checked: true, disabled: false,
    leaving: false, primary: true, locked: false, hidden: false,
    autoBackup: { enabled: true, lastAt: "2026-12-22T08:00:00.000Z" },
    perf: { boardOpenMs: 120, openMs: 120, nodeCount: 13, imageCount: 4, visibleCount: 9, fps: 60, smoothMode: false },
    data: { ...node.data },
    linkedCharacters: [nodes[1]], linkedAudio: [nodes[9]],
    linkedPrompts: [nodes[3]],
    styleCandidates: ["治愈", "电影感"],
    targets: nodes, connectTarget: shot, connectSource: node,
    instruction: "换成清晨光线", summary: "摘要",
    queue: [], history: ["小鹿提示词", "森林场景"], snapshots: [], bookmarks: [],
    templates: [],
    generations: [
      {
        id: 1, boardId: 1, sourceNodeId: 3, resultNodeId: 5,
        instruction: "换成清晨", prompt: "小鹿清晨", orientation: "square",
        imageUrl: PNG_DATA, thumbUrl: PNG_DATA,
        createdAt: "2026-12-22T08:00:00.000Z",
      },
      {
        id: 2, boardId: 1, sourceNodeId: 3, resultNodeId: 6,
        instruction: "换成夜晚", prompt: "小鹿夜晚", orientation: "portrait",
        imageUrl: PNG_DATA, thumbUrl: PNG_DATA,
        createdAt: "2026-12-22T09:00:00.000Z",
      },
    ],
    selectedGen: null, compareGenIds: [1],
    placePending: false, applyPending: false, deletePending: false,
    items: nodes,
    assets: nodes, subjects: [nodes[10]], characters: [nodes[1]],
    prompts: [nodes[3]], frames: [nodes[6]], layers: [],
    groups: [], tags: ["小鹿", "森林"], options: [
      { value: "a", label: "选项A" }, { value: "b", label: "选项B" },
    ],
    presets: [
      { name: "治愈风", instruction: "治愈柔光", orientation: "square", seed: "42", useReference: true, referenceWeight: 70, styleStrength: 50 },
      { name: "电影感", instruction: "电影光影", orientation: "landscape", seed: "7", useReference: false },
    ],
    models: [], skills: [], commands: [],
    variants: [], elements: design.elements, pages: [],
    tabs: [], modes: [], styles: [], colors: ["#f97316", "#0ea5e9"],
    files: [], refs: [nodes[2]], selectedImageRefs: [nodes[2]], ids: [1, 2, 3], fields: [], rows: [],
    sections: [], categories: ["全部", "角色"], kinds: [...KINDS],
    roles: [], voices: [], tracks: [],
    results: nodes, matches: nodes, findings: [], issues: [],
    steps: [], actions: [], links: edges, comments: [nodes[7]],
    versions: [], recent: nodes, library: nodes, trash: [],
    activity: [], stats: {}, counts: {}, totals: {},
    favorites: ["治愈风提示词"], pins: [], albums: [], collections: [],
    zoom: 1, scale: 1, k: 1, x: 0, y: 0, w: 280, h: 320,
    index: 0, page: 0, limit: 60, offset: 0, rev: 7,
    theme: "dark", locale: "zh", language: "zh-CN",
    format: "png", orientation: "square", provider: "custom",
    model: "gpt-x", category: "全部", status: "done",
    query: "", search: "", filter: "", keyword: "",
    activeTab: "list", activeView: "canvas", panel: "assets",
    section: "main", scope: "board", view: "canvas",
    sort: "recent", order: "desc", direction: "row",
    align: "left", variant: "primary", size: "md", role: "main",
    children: "子内容",
    nodeById: new Map(nodes.map((n) => [n.id, n])),
    visibleNodes: nodes, visibleEdges: edges,
    presentOrder: shots, presentIndex: 0, presenting: false,
    notice: { text: "已保存", kind: "success" },
    syncConflict: null, usingCache: false, opening: false,
    openError: null, slowOpen: false, isOnline: true,
    mutating: false, historyBusy: false, canUndo: true,
    canRedo: true, showAssets: true, showLayers: true,
    showTimeline: true, showMinimap: true, showHelp: false,
    showSearch: false, showBoards: false, showExportMenu: false,
    showTopMore: false, showMoreTools: false, showShapeMenu: false,
    showBatchMore: false, showBatchAlign: false, showBookmarks: false,
    showZoomMenu: false, showStory: false, showTemplates: false,
    showShortcuts: false, showGuide: false, guideStep: 0,
    showAiChat: false, showUiGenerate: false, showHistory: false,
    handTool: false, spaceDown: false, panning: false,
    textToolArmed: false, layoutAnimating: false,
    gridDensity: "normal", canvasBg: "dots",
    marquee: null, snapGuides: {
      x: null, y: null, labelX: null, labelY: null,
      atX: 0, atY: 0, measures: [],
    },
    lockedGuides: [], contextMenu: null, previewId: null,
    highlightId: null, draggingId: null, editingTextId: null,
    connectFromId: null, selectedEdgeId: null, selectedEdge: null,
    edgeInsertId: null, edgeLabelDraft: "",
    freshNodeId: null, freshEdgeId: null, staggerBoardId: null,
    assetsTab: "list", activeLayerId: null, layerOrder: () => nodes,
    timelinePreview: null, inspectorWidth: 320, inspectorFocus: null,
    variantNodeId: null, angleNodeId: null, refineNodeId: null,
    imageEditId: null, pngExportId: null, uiEditorId: null,
    prototypeStartId: null, batchDialog: null, dataPanel: null,
    duplicateGroups: [], duplicateBusy: false, duplicateMerging: false,
    duplicateKeeper: {}, smoothMode: false, boardOpenMs: 120,
    queueExpanded: false, queueNow: null, batchGen: null,
    variantInstruction: "", imageEditTab: "edit", pngExportMode: "card",
    lastDataTab: "backup", exportBusy: false, readOnlyManual: false,
    offlineQueue: [], cardSearchNav: null, recentCards: nodes,
    pointerWorld: { x: 0, y: 0 }, overrides: {},
    genSize: "square", cardStatus: "done", cardDue: "2026-12-25",
    batchImageTool: null, videoFocus: null, inspectorNode: node,
    bannerNode: null, codeTarget: { mode: "ready", reason: "", node }, selectedUiFrame: nodes[11],
    uiFrameNodes: [nodes[11]], exportPresence: { mounted: true, leaving: false },
    boardsPresence: { mounted: true, leaving: false }, topMorePresence: { mounted: true, leaving: false },
    moreToolsPresence: { mounted: true, leaving: false }, bookmarksPresence: { mounted: true, leaving: false },
    assetsPresence: { mounted: true, leaving: false }, helpPresence: { mounted: true, leaving: false },
    inspectorPresence: { mounted: true, leaving: false }, generatePresence: { mounted: true, leaving: false },
    aiPresence: { mounted: true, leaving: false }, bannerPresence: { mounted: true, leaving: false },
    backupReminderLabel: null, cardReminderLabel: null,
    syncConflictNodeCount: null, syncConflictUpdatedAt: "",
    edgePath: (edge: { fromId: number; toId: number }) => {
      const a = nodes.find((n) => n.id === edge.fromId);
      const b = nodes.find((n) => n.id === edge.toId);
      return a && b ? routeEdge(a, b, nodes) : null;
    },
    selectedEdgeGeom: routeEdge(nodes[0] ?? node, nodes[2] ?? node, nodes),
    connectPreview: {
      d: "M 0 0 C 100 0, 200 100, 300 100",
      fromId: 1, to: { x: 300, y: 100 }, valid: true,
    },
    insertOnEdge: spy(), groupScopeOf: () => null,
    findFreeSpot: () => ({ x: 400, y: 300 }),
    centerWorld: () => ({ x: 640, y: 400 }),
    screenToWorld: (x: number, y: number) => ({ x, y }),
    revealSpot: spy(), logClient: spy(),
    ed: autoProps({
      design, selected: design.elements[0] ?? null,
      selectedId: design.elements[0]?.id ?? null,
      designRef: { current: design }, rightTab: "props",
      mobileView: "canvas", scale: 0.23, breakpointKey: "phone",
      breakpoint: { key: "phone", label: "手机", w: 390 },
      previewW: 390, overflowCount: 0, previewDark: false,
      previewDesign: design, gridKey: "off", gridSpec: null,
      showSafeArea: true, showTouchCheck: false, reviewMode: false,
      saveState: "saved", stageRef: { current: null },
      findings: [], node, nodes, readOnly: false,
      aiText: "改成记账首页", aiError: "", aiBusy: null,
      tab: "text", textLayers: [], shapeLayers: [],
      selectedShapeId: null, selectedLayerId: null,
      selectedLayer: null,
      aiFindings: [], aiSummary: "整体不错",
    }).props,
    skill: {
      id: "skill-1", name: "治愈风", description: "治愈系提示词",
      prompt: "治愈,柔光", category: "风格", builtin: true,
    },
    aiPlan: [
      { nodeId: 3, from: "旧名", to: "小鹿主图", title: "小鹿主图" },
      { nodeId: 5, from: "镜头", to: "镜头1-醒来", title: "镜头1-醒来" },
    ],
    aiResult: {
      nodeId: 3, text: "已按清晨光线调整提示词。", kind: "text",
      shots: [], prompt: "小鹿,清晨",
    },
    aiNode: node, aiPending: false, aiCreatingShots: false,
    aiBusy: false, sentLog: [
      { text: "帮我改提示词", note: "已发送", reply: "好的" },
    ],
    uploads: [{ name: "参考图.png", thumb: PNG_DATA, url: PNG_DATA }],
    mentioned: [nodes[1]], activeRefs: [nodes[2]],
    nodeChip: nodes[2],
    suggestions: [
      { key: "dup", label: "重复卡", hint: "2 张重复", nodeIds: [3, 4] },
      { key: "empty", label: "空卡", hint: "1 张空卡", nodeIds: [6] },
    ],
    activeKey: null, activeTag: "小鹿",
    entries: [
      { tag: "小鹿", count: 5, weight: 1 },
      { tag: "森林", count: 3, weight: 0.6 },
    ],
    vars: [
      { name: "表情", defaultValue: "微笑" },
      { name: "背景", defaultValue: "森林" },
    ],
    values: { "表情": "开心", "背景": "溪边" },
    missing: [],
    strength: { referenceWeight: 70, styleStrength: 50, styleRefWeight: 50 },
    styleRefId: null,
    q: "小鹿", input: "帮我生成分镜", draft: "草稿文本",
    message: "消息文本", promptText: "小鹿提示词",
    handToolRef: { current: false },
    spaceDownRef: { current: false },
    canvasRef: { current: new FakeElement() },
    batchBarRef: { current: new FakeElement() },
    fileInputRef: { current: new FakeElement("input") },
    audioInputRef: { current: new FakeElement("input") },
    lottieInputRef: { current: new FakeElement("input") },
    importInputRef: { current: new FakeElement("input") },
    batchInputRef: { current: new FakeElement("input") },
    folderInputRef: { current: new FakeElement("input") },
    videoRef: { current: new FakeElement("video") },
    animWrapRef: { current: new FakeElement() },
    layerVis: () => ({}),
    layerMap: new Map(),
    layer: {
      id: "layer-1", kind: "text", text: "小鹿", curve: 30,
      bold: true, font: "rounded", color: "#f97316",
      strokeTextWidth: 0, textStroke: false, strokeWidth: 2,
      strokeColor: "#111827", fill: "#fff7ed", shape: "rect",
      x: 0, y: 0, w: 200, h: 80, opacity: 1, radius: 12,
    },
    fontPx: 28, widthPx: 280,
    meta: {
      label: "图片", icon: null, w: 280, h: 320, color: "orange",
      defaultTitle: "图片", fields: [],
    },
    lines: ["第一行", "第二行"],
    favorite: true, hasImage: true, hasMeta: true,
    isFrame: false, layerLocked: false, cardAnimLabel: null,
    editingText: false, coverUrl: PNG_DATA,
    props: autoProps({
      node, viewportK: 1, readOnly: false, selected: true,
      primary: true, activeLayerId: "layer-1",
      moreOpen: true, setMoreOpen: spy(),
      editingText: false, coverUrl: PNG_DATA, nodes, edges,
      allNodes: nodes, linkedAudio: [nodes[9]],
      linkedCharacters: [nodes[1]], linkedPrompts: [nodes[3]],
      selectedIds: [node.id], boardId: 1, activeBoardId: 1,
    }).props,
    cardLayers: [
      {
        id: "layer-1", kind: "text", name: "文字层", hidden: false,
        locked: false,
        overlay: {
          id: "layer-1", kind: "text", text: "小鹿", curve: 20,
          bold: true, font: "rounded", color: "#f97316", size: 0.08,
          strokeTextWidth: 0, textStroke: false, strokeWidth: 2,
          strokeColor: "#111827", fill: "#fff7ed", shape: "rect",
          x: 10, y: 10, w: 160, h: 48, opacity: 1, radius: 12,
          locked: false, blend: "normal",
        },
      },
    ],
    strokeLayer: undefined,
    strokeState: { hidden: false, locked: false, opacity: 1 },
    overlayDrag: null,
    overlayDragRef: { current: null },
    isShape: false, menuUp: false, menuMaxH: 480,
    confirmDelete: false, confirmDeleteGroup: false,
    copyInBar: true, isAdapterKind: false, isAudio: false,
    isLottie: false, lockedCard: false, moreOpen: true,
    instructionA: "小鹿站在森林溪边，晨光",
    instructionB: "小鹿站在森林溪边，夜晚星空",
    shapeStyle: {
      opacity: 1, fill: "#fff7ed", stroke: "#f97316",
      strokeWidth: 2, radius: 12, shapeType: "rect",
    },
    imageOptions: nodes.filter((n) => n.imageUrl),
    secondaryFields: [
      { key: "note", label: "备注", placeholder: "备注", rows: 2 },
    ],
    secondaryFilled: 1,
    renderField: (field: { key: string; label: string }) =>
      el("div", { children: field.label }),
    categoryField: { key: "category", label: "分类", placeholder: "分类" },
    nodeTitle: (id: string | number) => nodes.find((n) => n.id === Number(id))?.title ?? "",
    flushSave: spy(),
    tools: autoProps({ edges }).props,
    clips: editorClips(shots, nodes),
    sel: editorClips(shots, nodes)[0] ?? null,
    previewNode: shot,
    aspect: { key: "16:9", ratio: 16 / 9, width: 1280, height: 720, source: "stored" },
    fit: "contain", px: 24, snap: true, link: true,
    selId: shots[0]?.id ?? null, selType: "video",
    safe: true, playing: false,
    element: design.elements[0] ?? null,
    el: design.elements[0] ?? null,
    field: { key: "prompt", label: "提示词", placeholder: "输入提示词", rows: 3, hint: "越具体越好" },
    candidates: nodes.slice(0, 4),
    nodesById: new Map(nodes.map((n) => [n.id, n])),
    flowTargets: [{ nodeId: 12, title: "首页", design }],
    textStyle: {
      fontSize: 17, bold: false, italic: false, color: "#111827",
      align: "left", lineHeight: 1.5, font: "rounded",
    },
    preflight: {
      rows: shots.map((s, i) => ({
        shotId: s.id, title: s.title,
        media: { kind: "image", url: PNG_DATA },
        use: i === 0 ? "video" : "image", resolution: "1280×720",
      })),
      video: 1, image: 2, missing: 0, totalSec: 12,
      blockers: [], canExport: () => true,
    },
    finalTitle: "小鹿成片", exporting: false, progress: 0,
    syncQuery: {
      data: { rev: 7, nodeCount: 13, updatedAt: "2026-12-22T08:00:00.000Z" },
      isSuccess: true, isError: false, isPending: false,
      refetch: spy(),
    },
    snapshotsQuery: {
      data: { snapshots: [] }, isSuccess: true, isError: false,
      isPending: false, refetch: spy(),
    },
    boardQuery: {
      data: { board: boards[0], nodes, edges, rev: 7 },
      isSuccess: true, isError: false, isPending: false,
      refetch: spy(),
    },
    renderInspector: () => el("div", { children: "属性面板" }),
    renderGeneratePanel: () => el("div", { children: "生成面板" }),
    renderAiChat: () => el("div", { children: "AI 助手" }),
    renderFindings: () => el("div", { children: "评审结果" }),
    batchSkipRef: { current: new Set<string>() },
    batchCancelRef: { current: false },
    setMoreOpen: spy(), setConfirmDelete: spy(),
    setConfirmDeleteGroup: spy(), setShapeMenu: spy(),
    setTextMenu: spy(), shapeMenu: false, textMenu: false,
    showBar: true, barCounter: 1, barFlipped: false,
    barRef: { current: new FakeElement() }, barShift: 0,
    canGenerate: true, isText: false, isUi: false,
    moreRef: { current: new FakeElement() },
    flushInspector: spy(), registerInspectorFlush: spy(),
    invalidate: spy(), invalidateBoard: spy(),
    invalidateWorkspace: spy(), patchBoard: spy(),
  };
}

export { seedQueries } from "./probe-seed";
