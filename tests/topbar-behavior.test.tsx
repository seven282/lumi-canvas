// Top-bar behaviour tests (review item 93): render the real
// TopBar and assert on the rendered aria-label inventory —
// entry uniqueness across breakpoints, menu slimming, the
// read-only pill, and view current-state — instead of grepping
// source strings.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { TopBar } from "../client/src/components/chrome/TopBar";
import type { TopBarProps } from "../client/src/components/chrome/TopBarProps";

const noop = () => {};
const presence = (mounted: boolean) => ({ mounted, leaving: false });

function makeProps(overrides: Partial<TopBarProps> = {}): TopBarProps {
  const base = {
    activeBoard: { id: 1, name: "项目甲", nodeCount: 3, updatedAt: "" },
    activeBoardId: 1,
    autoBackup: { enabled: true, intervalMin: 30, lastAt: 0, lastKey: "" },
    boards: [],
    boardsPresence: presence(false),
    canRedo: true,
    canUndo: true,
    closeMenus: noop,
    closePanels: noop,
    codeTarget: { kind: "none" },
    detectDuplicates: async () => {},
    duplicateBusy: false,
    exportBusy: null,
    exportCanvasPng: async () => {},
    exportCsv: async () => {},
    exportEditList: async () => {},
    exportEdl: async () => {},
    exportFcpxml: async () => {},
    exportOtio: async () => {},
    exportLottieCard: async () => {},
    exportMarkdown: async () => {},
    exportPresence: presence(false),
    exportProjectJson: async () => {},
    exportQcReport: async () => {},
    exportSelectedImageHtml: async () => {},
    exportSelection: [],
    exportShotPack: async () => {},
    exportStoryboard: async () => {},
    exportSubtitles: async () => {},
    exportUiCode: async () => {},
    exportWorkflow: async () => {},
    exportZip: async () => true,
    historyBusy: false,
    importInputRef: { current: null },
    invalidateBoard: noop,
    isOnline: true,
    mutating: 0,
    nodes: [],
    numberShots: noop,
    offlineQueue: [],
    onCanvasBg: noop,
    onGridDensity: noop,
    onOpenCalendar: noop,
    onOpenGantt: noop,
    onOpenHelp: noop,
    onOpenHistory: noop,
    onOpenKanban: noop,
    onOpenShortcuts: noop,
    onStartPresentation: noop,
    onToggleTheme: noop,
    openError: false,
    openPngExport: noop,
    perfNow: { level: "ok" },
    readOnly: false,
    readOnlyManual: false,
    redo: noop,
    runBatchGenerate: async () => {},
    selectedUiFrame: null,
    setBoardId: noop,
    setConnectFromId: noop,
    setContextMenu: noop,
    setDataPanel: noop,
    setReadOnly: noop,
    setSelectedEdgeId: noop,
    setSelectedId: noop,
    setShowAssets: noop,
    setShowBoards: noop,
    setShowExportMenu: noop,
    setShowExportMore: noop,
    setShowLayers: noop,
    setShowSearch: noop,
    setShowStory: noop,
    setShowTimeline: noop,
    setShowTidyMenu: noop,
    setShowTopMore: noop,
    showAssets: false,
    showBoards: false,
    showExportMenu: false,
    showExportMore: false,
    showHistory: false,
    showNotice: noop,
    showSearch: false,
    showTidyMenu: false,
    showTopMore: false,
    syncConflict: false,
    syncQuery: { data: undefined },
    theme: "dark",
    tidyLayout: noop,
    topMorePresence: presence(false),
    uiFrameNodes: [],
    undo: noop,
    usingCache: false,
    boardView: null,
    lastDataTab: "trash",
    gridDensity: "normal",
    canvasBg: "default",
  };
  return { ...base, ...overrides } as unknown as TopBarProps;
}

const render = (overrides: Partial<TopBarProps> = {}) =>
  renderToString(<TopBar {...makeProps(overrides)} />);

const ariaLabels = (html: string) =>
  [...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1] ?? "");

describe("top bar promoted entries (items 81-85)", () => {
  test("desktop buttons exist with breakpoint-exclusive classes", () => {
    const html = render();
    // 演示 / 主题 / 版本历史： desktop-only top-bar buttons.
    expect(html).toContain('aria-label="演示模式：隐藏工具栏，逐张走卡片"');
    expect(html).toContain('aria-label="切换浅色主题"');
    expect(html).toContain('aria-label="版本历史"');
    expect(html).toMatch(/hidden sm:flex[^>]*aria-label="演示模式|aria-label="演示模式[^>]*hidden sm:flex/);
    // review17: undo/redo live only in ZoomBar, not the top bar.
    expect(html).not.toContain('aria-label="撤销"');
    // No duplicate aria-labels in the closed-menu render.
    const labels = ariaLabels(html);
    expect(new Set(labels).size).toBe(labels.length);
  });

  test("read-only pill appears only while manual read-only is on", () => {
    expect(render()).not.toContain("只读中");
    const html = render({ readOnly: true, readOnlyManual: true });
    expect(html).toContain("只读中 · 退出");
    expect(html).toContain('aria-pressed="true"');
    // Export is disabled in manual read-only (item 99).
    expect(html).toMatch(/aria-label="导出"[^>]*disabled|disabled[^>]*aria-label="导出"/);
  });

  test("aria-expanded flips with menu state", () => {
    expect(render()).toContain('aria-label="更多"');
    const open = render({
      showTopMore: true,
      topMorePresence: presence(true),
    });
    expect(open).toMatch(/aria-expanded="true"[^>]*aria-label="更多"|aria-label="更多"[^>]*aria-expanded="true"/);
  });
});

describe("more menu slimming (items 80/86-89/96)", () => {
  const openMenu = (overrides: Partial<TopBarProps> = {}) =>
    render({
      showTopMore: true,
      topMorePresence: presence(true),
      ...overrides,
    });

  test("merged rows replace the old row sprawl", () => {
    const html = openMenu();
    expect(html).toContain("数据与备份");
    expect(html).toContain("外观与偏好");
    expect(html).toContain("画布外观");
    // Gone: four data rows, about/guide rows, language radios.
    expect(html).not.toContain('aria-label="打开回收站"');
    expect(html).not.toContain('aria-label="打开操作记录"');
    expect(html).not.toContain('aria-label="自动备份设置"');
    expect(html).not.toContain('aria-label="打开运行状态"');
    expect(html).not.toContain("三步新手引导");
    expect(html).not.toContain('aria-label="关于无限画布工作台');
    // Help keeps exactly 快捷键 + 使用帮助.
    expect(html).toContain('aria-label="快捷键面板"');
    expect(html).toContain('aria-label="使用帮助"');
    // Mobile-only menu rows carry sm:hidden (desktop uses the
    // top-bar buttons instead — one visible entry per width).
    for (const label of ["演示模式", "版本历史", "切换浅色主题"]) {
      const row = new RegExp(
        `aria-label="${label}[^"]*"[^>]*class="[^"]*sm:hidden|class="[^"]*sm:hidden[^"]*"[^>]*aria-label="${label}`,
      );
      expect(html).toMatch(row);
    }
    // review17: undo/redo left top bar + menu (ZoomBar owns both).
    const labels = ariaLabels(html);
    expect(labels.filter((l) => l === "撤销" || l === "重做")).toHaveLength(0);
  });

  test("view rows expose current state as menuitemradio", () => {
    const html = openMenu({ boardView: "kanban" });
    expect(html).toContain('role="menuitemradio"');
    expect(html).toMatch(
      /aria-checked="true"[^>]*aria-label="看板视图|aria-label="看板视图[^"]*"[^>]*aria-checked="true"/,
    );
    expect(html).toMatch(
      /aria-checked="false"[^>]*aria-label="日历视图|aria-label="日历视图[^"]*"[^>]*aria-checked="false"/,
    );
  });

  test("read-only hides 智能整理 but keeps data viewing entry", () => {
    const html = openMenu({ readOnly: true, readOnlyManual: true });
    expect(html).not.toContain('aria-label="智能整理"');
    expect(html).toContain("数据与备份");
    // review17: exit lives only on the top-bar pill.
    expect(html).not.toContain('aria-label="退出只读预览"');
    expect(html).toContain("只读中 · 退出");
  });
});
