// Exports props leaf type (review #419: breaks the
// useExports <-> useExportDocs/useExportCode type SCC).
import type { Dispatch, SetStateAction } from "react";
import type { PatchBoard } from "../lib/board-patch";
import type { AutoBackupPrefs } from "../lib/prefs";
import type { CanvasEdge, CanvasNode } from "../lib/types";

export interface ExportsProps {
  activeBoard: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; } | null;
  activeBoardId: number | null;
  autoBackup: AutoBackupPrefs;
  edges: CanvasEdge[];
  exportBusy: string | null;
  invalidateBoard: (reason: string) => void;
  invalidateWorkspace: () => void;
  patchBoard: PatchBoard;
  logClient: (action: string, detail: string) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  readOnly: boolean;
  saveAutoBackup: (next: AutoBackupPrefs) => void;
  selectedIds: number[];
  serverNodes: CanvasNode[];
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setExportBusy: Dispatch<SetStateAction<string | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
}

