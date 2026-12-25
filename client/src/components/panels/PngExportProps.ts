import type { PatchBoard } from "../../lib/board-patch";
import type { CanvasNode } from "../../lib/types";
import type { ShowNotice, InvalidateBoard, IdFn } from "../../lib/app-shared";

export interface PngExportDialogProps {
  node: CanvasNode;
  canSave: boolean;
  initialMode?: "transparent" | "original";
  onClose: () => void;
  showNotice: ShowNotice;
  invalidate: InvalidateBoard;
  patchBoard: PatchBoard;
  onSelectNode: IdFn;
  onLog: (action: string, detail: string) => void;
}
