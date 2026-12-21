// Exports props leaf type.

import type { PatchBoard } from "../lib/board-patch";
import type { AutoBackupPrefs } from "../lib/prefs";
import type { CanvasEdge, CanvasNode, NodeMap } from "../lib/types";
import type { SetIdState, InvalidateBoard, LogClient, Setter, BoardChromeProps } from "../lib/app-shared";

export interface ExportsProps extends BoardChromeProps {
  activeBoard: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; } | null;
  autoBackup: AutoBackupPrefs;
  edges: CanvasEdge[];
  exportBusy: string | null;
  invalidateBoard: InvalidateBoard;
  invalidateWorkspace: () => void;
  patchBoard: PatchBoard;
  logClient: LogClient;
  nodeById: NodeMap;
  readOnly: boolean;
  saveAutoBackup: (next: AutoBackupPrefs) => void;
  selectedIds: number[];
  serverNodes: CanvasNode[];
  setBoardId: SetIdState;
  setConnectFromId: SetIdState;
  setExportBusy: Setter<string | null>;
  setSelectedEdgeId: SetIdState;
}

