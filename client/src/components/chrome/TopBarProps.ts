// Top-bar prop contract (review item 91): split out of
// TopBar.tsx so the more/export menus import their narrowed
// Pick<> from here instead of back-importing TopBar (the old
// type cycle), and TopBar passes each menu only the fields it
// actually reads instead of spreading the whole 90-field bag.
// Raw setters that only ever meant one action are semantic
// callbacks now (onToggleTheme / onOpenHistory / onOpenHelp /
// onOpenShortcuts).
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { MenuKey } from "../../hooks/useCanvasUiState";
import type {
  ContextMenuState,
  ExportScope,
} from "../../lib/app-shared";
import type { CodeExportTarget } from "../../lib/export-target";
import type { OfflineQueueEntry, PerfAssessment } from "../../lib/reliability";
import type { AutoBackupPrefs } from "../../lib/prefs";
import type { GridDensity } from "../../lib/shortcuts";
import type { CanvasNode } from "../../lib/types";
import type { BoardView } from "./BoardDialogs";

export interface TopBarProps {
  activeBoard: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; } | null;
  activeBoardId: number | null;
  autoBackup: AutoBackupPrefs;
  boards: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; }[];
  boardsPresence: { mounted: boolean; leaving: boolean; };
  closeMenus: (except?: MenuKey | undefined) => void;
  closePanels: () => void;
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
  exportZip: (scope?: ExportScope | undefined, opts?: { directDownload?: boolean | undefined; } | undefined) => Promise<boolean>;
  canRedo: boolean;
  canUndo: boolean;
  historyBusy: boolean;
  importInputRef: RefObject<HTMLInputElement | null>;
  invalidateWorkspace: () => void;
  isOnline: boolean;
  mutating: number;
  nodes: CanvasNode[];
  numberShots: () => void;
  offlineQueue: OfflineQueueEntry[];
  openError: boolean;
  openPngExport: (id: number, mode?: "transparent" | "original") => void;
  perfNow: PerfAssessment;
  readOnly: boolean;
  readOnlyManual: boolean;
  redo: () => void;
  runBatchGenerate: (targets: CanvasNode[]) => Promise<void>;
  selectedUiFrame: CanvasNode | null;
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setDataPanel: Dispatch<SetStateAction<"trash" | "activity" | "backup" | "ops" | null>>;
  setReadOnly: Dispatch<SetStateAction<boolean>>;
  onStartPresentation: () => void;
  onOpenKanban: () => void;
  onOpenCalendar: () => void;
  onOpenGantt: () => void;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowBoards: Dispatch<SetStateAction<boolean>>;
  setShowExportMenu: Dispatch<SetStateAction<boolean>>;
  setShowExportMore: Dispatch<SetStateAction<boolean>>;
  onOpenHelp: () => void;
  onOpenHistory: () => void;
  setShowLayers: Dispatch<SetStateAction<boolean>>;
  setShowSearch: Dispatch<SetStateAction<boolean>>;
  onOpenShortcuts: () => void;
  setShowStory: Dispatch<SetStateAction<boolean>>;
  setShowTidyMenu: Dispatch<SetStateAction<boolean>>;
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  setShowTopMore: Dispatch<SetStateAction<boolean>>;
  onToggleTheme: () => void;
  showAssets: boolean;
  showBoards: boolean;
  showExportMenu: boolean;
  showExportMore: boolean;
  showHistory: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showSearch: boolean;
  showTidyMenu: boolean;
  showTopMore: boolean;
  syncConflict: boolean;
  syncQuery: UseQueryResult<{ boardId: number; updatedAt: string; nodeCount: number; serverTime: string; }, Error>;
  theme: "dark" | "light";
  tidyLayout: (mode?: "type" | "grid" | "rows") => void;
  topMorePresence: { mounted: boolean; leaving: boolean; };
  uiFrameNodes: CanvasNode[];
  undo: () => void;
  usingCache: boolean;
  boardView: BoardView;
  lastDataTab: "trash" | "activity" | "backup" | "ops";
  gridDensity: GridDensity;
  onGridDensity: (density: GridDensity) => void;
  canvasBg: string;
  onCanvasBg: (key: string) => void;
}

/** Fields the 更多 menu actually reads (item 91). */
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

/** Fields the export menu actually reads (item 91). */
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

/** Right-capsule actions extracted from TopBar (item 91). */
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
