// Wiring assertions (review #346): entry-point uniqueness and
// hook wiring live in lint, not source-string tests.
/** @param {{readSrc:(f:string)=>string,fail:(f:string,l:number,r:string,d:string)=>void,clientFiles:string[]}} ctx */
export function checkWiring({ readSrc, fail, clientFiles }) {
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
  const topBarMore = readSrc("client/src/components/chrome/TopBarMoreMenu.tsx");
  if (topBarMore.includes("关键路径") || topBarMore.includes("里程碑")) {
    fail("client/src/components/chrome/TopBarMoreMenu.tsx", 0, "gantt-entry",
      "关键路径/里程碑不新增顶栏入口");
  }
}
