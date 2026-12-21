// Selected-card top-bar props: re-exported there for importers.
import type { ShapeStyle } from "../../../lib/card-layers";
import type { TextStyle } from "../../../lib/text-style";
import type { NodeCardProps } from "./NodeCardProps";
import type { CanvasNode } from "../../../lib/types";
import type { RefObject } from "react";
import type { SetBoolState, Setter } from "../../../lib/app-shared";

export interface CardTopBarProps {
  barCounter: number;
  barFlipped: boolean;
  menuUp: boolean;
  menuMaxH: number;
  barRef: RefObject<HTMLDivElement | null>;
  barShift: number;
  canGenerate: boolean;
  confirmDelete: boolean;
  confirmDeleteGroup: boolean;
  copyInBar: boolean;
  favorite: boolean;
  hasImage: boolean;
  isAdapterKind: boolean;
  isAudio: boolean;
  isFrame: boolean;
  isLottie: boolean;
  isShape: boolean;
  isText: boolean;
  isUi: boolean;
  layerLocked: boolean;
  lockedCard: boolean;
  moreOpen: boolean;
  moreRef: RefObject<HTMLDivElement | null>;
  node: CanvasNode;
  props: NodeCardProps;
  setConfirmDelete: SetBoolState;
  setConfirmDeleteGroup: SetBoolState;
  setMoreOpen: SetBoolState;
  setShapeMenu: Setter<"type" | "fill" | "stroke" | null>;
  setTextMenu: Setter<"color" | "preset" | "bg" | null>;
  shapeMenu: "type" | "fill" | "stroke" | null;
  shapeStyle: ShapeStyle;
  showBar: boolean;
  textMenu: "color" | "preset" | "bg" | null;
  textStyle: TextStyle;
}
