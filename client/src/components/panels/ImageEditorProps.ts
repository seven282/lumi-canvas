// Leaf props type (review #419): editor hooks import this
// instead of the component, breaking the type SCC.
import type { CanvasNode } from "../../lib/types";
import type { PatchBoard } from "../../lib/board-patch";
import type { ShowNotice, VoidFn } from "../../lib/app-shared";

export interface ImageEditorProps {
  node: CanvasNode;
  locked: boolean;
  initialTab?: "crop" | "upscale" | "annotate" | "text" | "paint" | "inpaint";
  onClose: VoidFn;
  showNotice: ShowNotice;
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
  onSelectNode: (id: number) => void;
}
