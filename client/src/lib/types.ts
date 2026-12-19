// Shared canvas types — derived from the server actions contract so
// components, panels and App all speak the same shapes.
import type { ApiResponse } from "../api";
import type { api } from "../api";

export type Board = ApiResponse<typeof api, "getWorkspace">["boards"][number];
export type BoardData = ApiResponse<typeof api, "getBoard">;
export type CanvasNode = BoardData["nodes"][number];
export type CanvasEdge = BoardData["edges"][number];
export type Kind = CanvasNode["kind"];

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
