// Layers panel props (leaf type module, review #350 v1.6.54:
// breaks the LayerEditor <-> LayersPanel type cycle).
import type { BuiltinLayerState, OverlayLayer } from "../../lib/card-layers";
import type { CanvasNode } from "../../lib/types";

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
  onSaveCardText: (node: CanvasNode, dataPatch: Record<string, string>, title?: string) => void;
  onPickImage: (node: CanvasNode) => void;
  onCutout: (node: CanvasNode) => void;
  onEditImageText: (node: CanvasNode) => void;
  readOnly: boolean;
  onSelect: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onToggleLock: (n: CanvasNode) => void;
  onReorder: (topFirst: CanvasNode[]) => void;
  onMove: (n: CanvasNode, dir: -1 | 1) => void;
  onClose: () => void;
}
