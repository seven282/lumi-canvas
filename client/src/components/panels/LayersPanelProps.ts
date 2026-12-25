import type { NodeFn } from "../../lib/app-shared";
import type { BuiltinLayerState, OverlayLayer } from "../../lib/card-layers";
import type { CanvasNode, StringMap } from "../../lib/types";

export interface LayersPanelProps {
  nodes: CanvasNode[]; // top-first, for the card list
  selectedId: number | null;
  card: CanvasNode | null; // the single selected card, if any
  activeLayerId: string | null;
  onActiveLayer: (id: string | null) => void;
  onPatchBuiltin: (node: CanvasNode, layerId: string, patch: BuiltinLayerState) => void;
  onPatchOverlay: (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => void;
  onAddOverlay: (node: CanvasNode, type: "text" | "shape") => void;
  onDeleteOverlay: (node: CanvasNode, layerId: string) => void;
  onDuplicateOverlay: (node: CanvasNode, layerId: string) => void;
  onReorderCardLayers: (node: CanvasNode, topFirstIds: string[]) => void;
  onSaveCardText: (node: CanvasNode, dataPatch: StringMap, title?: string) => void;
  onPickImage: NodeFn;
  onCutout: NodeFn;
  onEditImageText: NodeFn;
  readOnly: boolean;
  onSelect: NodeFn;
  onToggleHidden: NodeFn;
  onToggleLock: NodeFn;
  onReorder: (topFirst: CanvasNode[]) => void;
  onMove: (n: CanvasNode, dir: -1 | 1) => void;
  onClose: () => void;
}
