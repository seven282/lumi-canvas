// PNG export dialog props (leaf type module, review #350
// v1.6.54: breaks PngExportDialog <-> usePngExport type cycle).
import type { PatchBoard } from "../../lib/board-patch";
import type { CanvasNode } from "../../lib/types";

export interface PngExportDialogProps {
  node: CanvasNode;
  canSave: boolean;
  initialMode?: "transparent" | "original";
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
  onSelectNode: (id: number) => void;
  onLog: (action: string, detail: string) => void;
}
