// Top-bar prop contract: split out of
import type { ReactNode, RefObject } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { MenuKey } from "../../hooks/useCanvasUiState";
import type { ContextMenuState, ExportScope, SetIdState, ExportZipFn, SetBoolState, Setter, VoidFn, BoardChromeProps } from "../../lib/app-shared";
import type { CodeExportTarget } from "../../lib/export-target";
import type { OfflineQueueEntry, PerfAssessment } from "../../lib/reliability";
import type { AutoBackupPrefs } from "../../lib/prefs";
import type { GridDensity } from "../../lib/shortcuts";
import type { CanvasNode } from "../../lib/types";
import type { BoardView } from "./BoardDialogs";

export interface TopBarProps extends BoardChromeProps {
  activeBoard: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; } | null;
  autoBackup: AutoBackupPrefs;
  boards: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; }[];
  boardsPresence: { mounted: boolean; leaving: boolean; };
  closeMenus: (except?: MenuKey | undefined) => void;
  closePanels: VoidFn;
  codeTarget: CodeExportTarget<CanvasNode>;
  detectDuplicates: () => Promise<void>;
  duplicateBusy: boolean;
  exportBusy: string | null;
  exportCanvasPng: (scope?: ExportScope | undefined) => Promise<void>;
  exportCsv: (scope?: ExportScope | undefined) => Promise<void>;
  exportEditList: () => Promise<void>;
  exportEdl: () => Promise<void>;
  exportFcpxml: () => Promise<void>;
  exportOtio: () => Promise<void>;
  exportXmeml: () => Promise<void>;
  exportLottieCard: (node: CanvasNode, format?: "json" | "html") => Promise<void>;
  exportMarkdown: (scope?: ExportScope | undefined) => Promise<void>;
  exportPresence: { mounted: boolean; leaving: boolean; };
  exportProjectJson: (scope?: ExportScope | undefined) => Promise<void>;
  exportQcReport: () => Promise<void>;
  exportSelectedImageHtml: (node: CanvasNode) => Promise<void>;
  exportSelection: CanvasNode[];
  exportShotPack: () => Promise<void>;
  exportStoryboard: () => Promise<void>;
  exportSubtitles: () => Promise<void>;
  exportUiCode: (kind: "html" | "react" | "tokens" | "design" | "package") => Promise<void>;
  exportWorkflow: (scope?: ExportScope | undefined) => Promise<void>;
  exportZip: ExportZipFn;
  canRedo: boolean;
  canUndo: boolean;
  historyBusy: boolean;
  importInputRef: RefObject<HTMLInputElement | null>;
  invalidateWorkspace: VoidFn;
  isOnline: boolean;
  mutating: number;
  numberShots: VoidFn;
  offlineQueue: OfflineQueueEntry[];
  openError: boolean;
  openPngExport: (id: number, mode?: "transparent" | "original") => void;
  perfNow: PerfAssessment;
  readOnly: boolean;
  readOnlyManual: boolean;
  redo: VoidFn;
  runBatchGenerate: (targets: CanvasNode[]) => Promise<void>;
  selectedUiFrame: CanvasNode | null;
  setBoardId: SetIdState;
  setConnectFromId: SetIdState;
  setContextMenu: Setter<ContextMenuState | null>;
  setDataPanel: Setter<"trash" | "activity" | "backup" | "ops" | null>;
  setReadOnly: SetBoolState;
  onStartPresentation: VoidFn;
  onOpenKanban: VoidFn;
  onOpenCalendar: VoidFn;
  onOpenGantt: VoidFn;
  setSelectedEdgeId: SetIdState;
  setShowAssets: SetBoolState;
  setShowBoards: SetBoolState;
  setShowExportMenu: SetBoolState;
  setShowExportMore: SetBoolState;
  onOpenHelp: VoidFn;
  onOpenHistory: VoidFn;
  setShowLayers: SetBoolState;
  setShowSearch: SetBoolState;
  onOpenShortcuts: VoidFn;
  setShowStory: SetBoolState;
  setShowTidyMenu: SetBoolState;
  setShowTimeline: SetBoolState;
  setShowTopMore: SetBoolState;
  onToggleTheme: VoidFn;
  showAssets: boolean;
  showBoards: boolean;
  showExportMenu: boolean;
  showExportMore: boolean;
  showHistory: boolean;
  showSearch: boolean;
  showTidyMenu: boolean;
  showTopMore: boolean;
  syncConflict: boolean;
  syncQuery: UseQueryResult<{ boardId: number; updatedAt: string; nodeCount: number; serverTime: string; }, Error>;
  theme: "dark" | "light";
  tidyLayout: (mode?: "type" | "grid" | "rows") => void;
  topMorePresence: { mounted: boolean; leaving: boolean; };
  uiFrameNodes: CanvasNode[];
  undo: VoidFn;
  usingCache: boolean;
  boardView: BoardView;
  lastDataTab: "trash" | "activity" | "backup" | "ops";
  gridDensity: GridDensity;
  onGridDensity: (density: GridDensity) => void;
  canvasBg: string;
  onCanvasBg: (key: string) => void;
}

/** Fields the 更多 menu actually reads. */
export type TopBarMoreMenuProps = Pick<
  TopBarProps,
  | "autoBackup"
  | "boardView"
  | "canRedo"
  | "canvasBg"
  | "detectDuplicates"
  | "duplicateBusy"
  | "gridDensity"
  | "historyBusy"
  | "lastDataTab"
  | "nodes"
  | "numberShots"
  | "offlineQueue"
  | "onCanvasBg"
  | "onGridDensity"
  | "onOpenCalendar"
  | "onOpenGantt"
  | "onOpenHelp"
  | "onOpenHistory"
  | "onOpenKanban"
  | "onOpenShortcuts"
  | "onStartPresentation"
  | "onToggleTheme"
  | "perfNow"
  | "readOnly"
  | "readOnlyManual"
  | "redo"
  | "runBatchGenerate"
  | "setConnectFromId"
  | "setContextMenu"
  | "setDataPanel"
  | "setReadOnly"
  | "setShowTidyMenu"
  | "setShowTopMore"
  | "showHistory"
  | "showNotice"
  | "showTidyMenu"
  | "theme"
  | "tidyLayout"
  | "topMorePresence"
  | "usingCache"
>;

/** Fields the export menu actually reads. */
export type TopBarExportMenuProps = Pick<
  TopBarProps,
  | "activeBoard"
  | "codeTarget"
  | "exportBusy"
  | "exportCanvasPng"
  | "exportCsv"
  | "exportEditList"
  | "exportEdl"
  | "exportFcpxml"
  | "exportOtio"
  | "exportXmeml"
  | "exportLottieCard"
  | "exportMarkdown"
  | "exportPresence"
  | "exportProjectJson"
  | "exportQcReport"
  | "exportSelectedImageHtml"
  | "exportSelection"
  | "exportShotPack"
  | "exportStoryboard"
  | "exportSubtitles"
  | "exportUiCode"
  | "exportWorkflow"
  | "exportZip"
  | "importInputRef"
  | "nodes"
  | "openPngExport"
  | "selectedUiFrame"
  | "setSelectedId"
  | "setShowExportMenu"
  | "setShowExportMore"
  | "showExportMore"
  | "showNotice"
  | "uiFrameNodes"
>;

/** Right-capsule actions extracted from TopBar. */
export type TopBarActionsProps = Pick<
  TopBarProps,
  | "canUndo"
  | "closeMenus"
  | "closePanels"
  | "exportBusy"
  | "historyBusy"
  | "onStartPresentation"
  | "onToggleTheme"
  | "readOnly"
  | "readOnlyManual"
  | "setReadOnly"
  | "setShowExportMenu"
  | "setShowExportMore"
  | "setShowSearch"
  | "setShowTopMore"
  | "showExportMenu"
  | "showNotice"
  | "showSearch"
  | "showTopMore"
  | "theme"
  | "undo"
> & {
  exportMenu: ReactNode;
  moreMenu: ReactNode;
};
