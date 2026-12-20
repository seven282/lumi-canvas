// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type CardSearchNav } from "../components/panels/AssetPanels";
import { type BoardData, type CanvasEdge, type CanvasNode, type DuplicateGroup, type Viewport } from "../lib/types";
import { type PatchBoard } from "../lib/board-patch";
import { type UseQueryResult, type QueryClient } from "@tanstack/react-query";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { useBoardMutations } from "./useBoardMutations";
import { useBoardLayout } from "./useBoardLayout";
import { useBoardFocus } from "./useBoardFocus";

export interface BoardActionsProps {
  activeBoardId: number | null;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  boardQuery: UseQueryResult<BoardData, Error>;
  canvasRef: RefObject<HTMLDivElement | null>;
  cardSearchNav: CardSearchNav | null;
  connectFromId: number | null;
  duplicateMerging: boolean;
  edges: CanvasEdge[];
  fittedBoardsRef: RefObject<Set<number>>;
  flushInspector: () => Promise<boolean>;
  invalidateBoard: (reason: string) => void;
  patchBoard: PatchBoard;
  lastSavedUpdatedAtRef: RefObject<Map<number, string>>;
  markFreshNode: (id: number) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  pendingFocusRef: RefObject<{ boardId: number; nodeId: number; } | null>;
  queryClient: QueryClient;
  runEdit: <T>(action: "updateNode" | "deleteNode" | "createEdge" | "deleteEdge" | "updateEdgeLabel" | "batchUpdateNodes" | "deleteNodes", args: Record<string, unknown>, label: string, fn: () => Promise<T>, queuedResult: T) => Promise<T>;
  selectedId: number | null;
  selectedIds: number[];
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setCardSearchNav: Dispatch<SetStateAction<CardSearchNav | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setDuplicateBusy: Dispatch<SetStateAction<boolean>>;
  setDuplicateGroups: Dispatch<SetStateAction<DuplicateGroup[] | null>>;
  setDuplicateMerging: Dispatch<SetStateAction<boolean>>;
  setEditingTextId: Dispatch<SetStateAction<number | null>>;
  setFreshEdgeId: Dispatch<SetStateAction<number | null>>;
  setGeneratingId: Dispatch<SetStateAction<number | null>>;
  setHighlightId: Dispatch<SetStateAction<number | null>>;
  setLayoutAnimating: Dispatch<SetStateAction<boolean>>;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setRecentCards: Dispatch<SetStateAction<{ boardId: number; nodeId: number; title: string; kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie"; ts: number; }[]>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowSearch: Dispatch<SetStateAction<boolean>>;
  setShowTopMore: Dispatch<SetStateAction<boolean>>;
  setStaggerBoardId: Dispatch<SetStateAction<number | null>>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  showError: (text: string, retry?: (() => void) | undefined) => void;
  showHistory: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  syncQuery: UseQueryResult<{ boardId: number; updatedAt: string; nodeCount: number; serverTime: string; }, Error>;
  undo: () => void;
  undoDelete: (ids: number[]) => void;
  viewport: Viewport;
}

export function useBoardActions(props: BoardActionsProps) {
  const mutations = useBoardMutations(props);
  const layout = useBoardLayout({ ...props, mutations });
  const focus = useBoardFocus({ ...props, mutations, fitAll: layout.fitAll });
  return { ...mutations, ...layout, ...focus };
}
