// Shared canvas types — derived from the server actions contract so
// components, panels and App all speak the same shapes.
import type { ApiResponse, api } from "../api";

export type Board = ApiResponse<typeof api, "getWorkspace">["boards"][number];
export type BoardData = ApiResponse<typeof api, "getBoard">;
export type CanvasNode = BoardData["nodes"][number];
export type CanvasEdge = BoardData["edges"][number];
export type Kind = CanvasNode["kind"];

/** String-keyed field map (card data and friends), one shared alias. */
export type StringMap = Record<string, string>;
export type NodeMap = Map<number, CanvasNode>;

/** Plain 2D point / rect / size, shared instead of re-declared inline. */
export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };

export interface Viewport {
  x: number;
  y: number;
  k: number;
}

/** One editable field in a card kind's property form. */
export interface FieldDef {
  key: string;
  label: string;
  placeholder: string;
  rows?: number;
  type?: "text" | "number" | "select";
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
}

/** Generation image orientation, shared by panel / queue / server contract. */
export type GenOrientation = "portrait" | "square" | "landscape";

/** Batch-edit dialog modes （批量重命名 / 打标签 / 收藏夹 / 颜色标记 / 尺寸）. */
export type BatchDialogMode = "rename" | "tags" | "collection" | "color" | "resize" | "smart-name" | "extend";

/** One live gap measurement drawn beside a dragging card. */
interface SnapMeasure {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  vertical: boolean;
}

/** Alignment-guide state while dragging (was re-declared inline in
 *  useCanvasUiState / useCanvasPointer / CanvasWorld). */
export interface SnapGuides {
  x: number | null;
  y: number | null;
  labelX: string | null;
  labelY: string | null;
  atX: number;
  atY: number;
  measures: SnapMeasure[];
}

export const EMPTY_SNAP_GUIDES: SnapGuides = {
  x: null,
  y: null,
  labelX: null,
  labelY: null,
  atX: 0,
  atY: 0,
  measures: [],
};

/** One duplicate-image group with its classification （重复检测 升级): why these cards grouped and how alike they are. */
export interface DuplicateGroup {
  nodes: CanvasNode[];
  kind: "same-file" | "same-picture" | "near";
  similarity: number;
  label: string;
}
