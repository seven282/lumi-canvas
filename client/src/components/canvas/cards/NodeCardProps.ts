// instead of NodeCard, breaking the type SCC.
import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from "react";
import type { CanvasNode } from "../../../lib/types";
import type { ShapeStyle } from "../../../lib/card-layers";
import type { TextStyle } from "../../../lib/text-style";
import type { StudioActionFn } from "../../../lib/studio";
import type { FlipAxis } from "../../../lib/card-flip";

export interface NodeCardProps {
  node: CanvasNode;
  selected: boolean;
  primary: boolean;
  selectionCount: number;
  highlighted: boolean;
  memberCount: number;
  coverUrl: string | null;
  slotCount: number | null;
  shotIndex: number | null;
  /** Stacking position (bottom first) + total, for layer-move gating. */
  layerIndex: number;
  layerTotal: number;
  connectSource: boolean;
  connectTarget: boolean;
  viewportK: number;
  viewportX: number;
  viewportY: number;
  canvasW: number;
  canvasH: number;
  dragging: boolean;
  layoutAnimating: boolean;
  enterDelay: number | null;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onResizePointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onResizeBy: (dw: number, dh: number) => void;
  onCopy: () => void;
  onDuplicate: () => void;
  onConnect: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  onPreview: () => void;
  onEditImage: (tab: "crop" | "upscale" | "text") => void;
  onExportPng: (mode: "transparent" | "original") => void;
  onMultiAngle: () => void;
  onRefineImage: () => void;
  onToggleLock: () => void;
  onOpenFrames: () => void;
  onOpenAnim: () => void;
  onOpenUiDesign: () => void;
  onOpenPrototype: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onExportGroup: () => void;
  onExportGroupPng: () => void;
  onExportGroupMarkdown: () => void;
  onDeleteGroupContents: () => void;
  onPickImage: () => void;
  onRemoveImage: () => void;
  onSaveTemplate: () => void;
  onTogglePin: () => void;
  onFlip: (axis: FlipAxis) => void;
  onLayerAction: (mode: "top" | "up" | "down" | "bottom") => void;
  onToggleLayerLock: () => void;
  onShapeStyle: (patch: Partial<ShapeStyle>) => void;
  activeLayerId: string | null;
  onSelectLayer: (layerId: string, openPanel: boolean) => void;
  onMoveOverlay: (layerId: string, x: number, y: number, w: number, h: number) => void;
  onPickAudio: () => void;
  onPickLottie: () => void;
  onExportLottie: () => void;
  subjectRefUrls: string[];
  onExportWorkflow: () => void;
  readOnly: boolean;
  generating: boolean;
  onGenerate: () => void;
  editingText: boolean;
  onCommitText: (text: string) => void;
  /** Esc while inline-editing: discard the draft, keep the original. */
  onCancelText: () => void;
  /** Keyboard focus + Enter/Space on the card. */
  onSelectCard: (openInspector: boolean) => void;
  onTextStyle: (patch: Partial<TextStyle>) => void;
  onDoubleClick: (e: ReactMouseEvent<HTMLDivElement>) => void;
  onContextMenu: (e: ReactMouseEvent<HTMLDivElement>) => void;
  /** Toast for blocked unsafe links in card text. */
  onNotice: (text: string) => void;
  studioShots: CanvasNode[];
  onStudioAction: StudioActionFn;
}
