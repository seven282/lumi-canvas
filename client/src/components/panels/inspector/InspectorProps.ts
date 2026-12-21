// Leaf props type (review #419): sections import this instead
// of Inspector, breaking the type SCC.
import type { CanvasNode, StringMap } from "../../../lib/types";
import type { ShowNotice, VoidFn } from "../../../lib/app-shared";

export interface InspectorProps {
  leaving: boolean;
  node: CanvasNode;
  linkedCharacters: CanvasNode[];
  linkedPrompts: CanvasNode[];
  linkedAudio: CanvasNode[];
  onToggleShotLink: (target: CanvasNode) => void;
  onVideoPack: VoidFn;
  onOpenUiDesign: VoidFn;
  onPickLottie: VoidFn;
  memberCount: number;
  width: number;
  onWidthChange: (w: number) => void;
  registerFlush: (fn: (() => Promise<boolean>) | null) => void;
  onClose: VoidFn;
  onSave: (patch: {
    title?: string;
    data: StringMap;
    color: string;
  }) => Promise<void>;
  showNotice: ShowNotice;
  onSelectNode: (id: number) => void;
  allNodes: CanvasNode[];
  onCreateAngleSlots: () => Promise<StringMap>;
  focusSection?: { section: "frames" | "anim"; nonce: number } | null;
}
