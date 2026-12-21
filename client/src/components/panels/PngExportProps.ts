// PNG export dialog props (leaf type module, review #350 breaks PngExportDialog <-> usePngExport type cycle).
import type { PatchBoard } from "../../lib/board-patch";
import type { CanvasNode } from "../../lib/types";
import type { ShowNotice } from "../../lib/app-shared";

export interface PngExportDialogProps {
  node: CanvasNode;
  canSave: boolean;
  initialMode?: "transparent" | "original";
  onClose: () => void;
  showNotice: ShowNotice;
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
  onSelectNode: (id: number) => void;
  onLog: (action: string, detail: string) => void;
}
