// Wiring assertions (review #346): entry-point uniqueness and
// hook wiring live in lint, not source-string tests.
/** @param {{readSrc:(f:string)=>string,fail:(f:string,l:number,r:string,d:string)=>void,clientFiles:string[],serverFiles?:string[]}} ctx */
export function checkWiring({ readSrc, fail, clientFiles, serverFiles = [] }) {
  const pointer = readSrc("client/src/hooks/useCanvasPointer.ts");
  for (const needle of ["dragMove.schedule(e.clientX, e.clientY)",
    "const flushed = dragMove.flush()", "effectiveOverrides"]) {
    if (!pointer.includes(needle)) fail("client/src/hooks/useCanvasPointer.ts", 0,
      "drag-coalescing", `拖拽合并接线缺失：${needle}`);
  }
  for (const name of ["TopBar", "LeftRail", "CanvasWorld", "AssetColumn", "ZoomBar"]) {
    const src = readSrc(`client/src/components/chrome/${name}.tsx`);
    if (!src.includes("memo-chrome") || !src.includes(`export const ${name} = memo(`)) {
      fail(`client/src/components/chrome/${name}.tsx`, 0, "chrome-memo",
        "chrome 组件须用共享 memo 比较器");
    }
  }
  const gantt = readSrc("client/src/components/chrome/GanttBoard.tsx");
  if (!gantt.includes("criticalPath") || !gantt.includes("milestonePatch")) {
    fail("client/src/components/chrome/GanttBoard.tsx", 0, "gantt-entry",
      "关键路径/里程碑入口须在甘特对话框");
  }
  // Zoom wiring (v1.6.54, ex zoom-menu source test): unified
  // menu dismissal + wheel/keyboard zoom stay wired.
  /** @type {[string,string][]} */ const zoomWiring = [
    ["client/src/hooks/useCanvasUiState.ts", "zoom: () => setShowZoomMenu(false)"],
    ["client/src/hooks/useCanvasZoom.ts", 'el.addEventListener("wheel"'],
    ["client/src/hooks/useKeyboardShortcuts.ts", "zoomStep(1.25)"],
    ["client/src/hooks/useKeyboardShortcuts.ts", "zoomStep(1 / 1.25)"],
  ];
  for (const [file, needle] of zoomWiring) {
    if (!readSrc(file).includes(needle)) fail(file, 0,
      "zoom-wiring", `缩放接线缺失：${needle}`);
  }
  // ScrollRow is the only horizontal-scroll shape (v1.6.54,
  // ex scroll-row source test): no bare overflow-x-auto.
  for (const file of clientFiles) {
    if (file.endsWith("ui/ScrollRow.tsx")) continue;
    if (readSrc(file).includes("overflow-x-auto")) fail(file, 0,
      "scroll-row", "横滑统一走 ui/ScrollRow，不要裸 overflow-x-auto");
    if (readSrc(file).includes("ChipScrollRow")) fail(file, 0,
      "scroll-row", "ChipScrollRow 已退役，统一 ui/ScrollRow");
  }
  // Review17 #564 entry-point registry: one function, one
  // visible entry. A second file carrying the label must be
  // registered here with its mutual-exclusion / accelerator /
  // separate-surface reason, or lint goes red.
  /** @type [string,string,string[] ][] */ const ENTRY_REGISTRY = [
    ["撤销", 'aria-label="撤销"', ["client/src/components/chrome/ZoomBar.tsx", "client/src/components/chrome/EditorWorkspace.tsx", "client/src/components/panels/UiDesign.tsx"]], // canvas / editor / UI-editor surfaces
    ["检测重复图片", "检测重复图片", ["client/src/components/panels/OpsTab.tsx"]],
    ["一句话AI建项目", "一句话 AI 建项目", ["client/src/components/panels/BoardMenu.tsx", "client/src/components/chrome/CanvasEmptyState.tsx", "client/src/components/panels/StoryProjectDialog.tsx"]], // entry / empty-canvas context / dialog title
    ["适应全部", "适应全部", ["client/src/components/chrome/ZoomBar.tsx", "client/src/components/chrome/ContextMenu.tsx", "client/src/components/chrome/TailOverlays.tsx", "client/src/components/chrome/ShortcutPanel.tsx", "client/src/components/editor/EditorTimeline.tsx"]], // entry / accelerators / help / editor
    ["打开UI编辑器", "打开 UI 设计编辑器", ["client/src/components/canvas/cards/CardTopBar.tsx"]],
    ["导出原图", "导出这张卡的图片为原图 PNG", ["client/src/components/canvas/cards/CardTopBar.tsx"]],
    ["位置锁定", "锁定位置（防误拖", ["client/src/components/canvas/cards/CardTopBarTail.tsx"]],
    ["重做", 'aria-label="重做"', ["client/src/components/chrome/ZoomBar.tsx", "client/src/components/chrome/EditorWorkspace.tsx", "client/src/components/panels/UiDesign.tsx"]], // canvas / editor / UI-editor surfaces
    ["版本历史", 'aria-label="版本历史"', ["client/src/components/chrome/TopBar.tsx", "client/src/components/chrome/TopBarMoreMenu.tsx", "client/src/components/panels/HistoryPanel.tsx"]], // desktop / mobile XOR / panel title
    ["复制提示词", "复制提示词", ["client/src/components/canvas/cards/CardTopBar.tsx", "client/src/components/canvas/cards/MoreCardMenu.tsx", "client/src/components/panels/HistoryPanel.tsx", "client/src/components/panels/AiChatComposer.tsx"]], // bar XOR menu / history row / public-edition copy-send (mutually exclusive with sendToChat)
  ];
  for (const [name, needle, allowed] of ENTRY_REGISTRY) {
    for (const file of clientFiles) {
      if (!file.endsWith(".tsx") || allowed.includes(file)) continue;
      if (readSrc(file).includes(needle)) fail(file, 0, "entry-registry",
        `${name} 已有登记入口（${allowed[0]}），新增第二可见入口须在 lint-wiring 登记互斥/加速理由`);
    }
  }
  // Review17 #569: no-arg invalidateQueries() nukes every
  // open client's whole query cache; targeted keys only.
  for (const file of serverFiles) {
    if (readSrc(file).includes("invalidateQueries()")) fail(file, 0,
      "targeted-invalidate", "禁止无参 invalidateQueries()，按动作传 queryKeys 定向失效");
  }
  const topBarMore = readSrc("client/src/components/chrome/TopBarMoreMenu.tsx");
  if (topBarMore.includes("关键路径") || topBarMore.includes("里程碑")) {
    fail("client/src/components/chrome/TopBarMoreMenu.tsx", 0, "gantt-entry",
      "关键路径/里程碑不新增顶栏入口");
  }
}
