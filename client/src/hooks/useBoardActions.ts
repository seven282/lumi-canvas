import type { CardSearchNav } from "../components/panels/AssetPanels";
import type { BoardData, CanvasEdge, DuplicateGroup, Viewport, NodeMap } from "../lib/types";
import type { PatchBoard } from "../lib/board-patch";
import type { UseQueryResult, QueryClient } from "@tanstack/react-query";
import type { RefObject, Dispatch, SetStateAction } from "react";
import { useBoardMutations } from "./useBoardMutations";
import { useBoardLayout } from "./useBoardLayout";
import { useBoardFocus } from "./useBoardFocus";
import type { SetIdState, InvalidateBoard, SetBoolState, Setter, VoidFn, BoardChromeProps } from "../lib/app-shared";

export interface BoardActionsProps extends BoardChromeProps {
  animateViewport: (target: Viewport, baseMs?: number) => void;
  boardQuery: UseQueryResult<BoardData, Error>;
  canvasRef: RefObject<HTMLDivElement | null>;
  cardSearchNav: CardSearchNav | null;
  connectFromId: number | null;
  duplicateMerging: boolean;
  edges: CanvasEdge[];
  fittedBoardsRef: RefObject<Set<number>>;
  flushInspector: () => Promise<boolean>;
  invalidateBoard: InvalidateBoard;
  patchBoard: PatchBoard;
  lastSavedUpdatedAtRef: RefObject<Map<number, string>>;
  markFreshNode: (id: number) => void;
  nodeById: NodeMap;
  pendingFocusRef: RefObject<{ boardId: number; nodeId: number; } | null>;
  queryClient: QueryClient;
  runEdit: <T>(action: "updateNode" | "deleteNode" | "createEdge" | "deleteEdge" | "updateEdgeLabel" | "batchUpdateNodes" | "deleteNodes", args: Record<string, unknown>, label: string, fn: () => Promise<T>, queuedResult: T) => Promise<T>;
  selectedId: number | null;
  selectedIds: number[];
  setBoardId: SetIdState;
  setCardSearchNav: Setter<CardSearchNav | null>;
  setConnectFromId: SetIdState;
  setDuplicateBusy: SetBoolState;
  setDuplicateGroups: Dispatch<SetStateAction<DuplicateGroup[] | null>>;
  setDuplicateMerging: SetBoolState;
  setEditingTextId: SetIdState;
  setFreshEdgeId: SetIdState;
  setGeneratingId: SetIdState;
  setHighlightId: SetIdState;
  setLayoutAnimating: SetBoolState;
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setRecentCards: Dispatch<SetStateAction<{ boardId: number; nodeId: number; title: string; kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie"; ts: number; }[]>>;
  setSelectedEdgeId: SetIdState;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  setShowAssets: SetBoolState;
  setShowSearch: SetBoolState;
  setShowTopMore: SetBoolState;
  setStaggerBoardId: SetIdState;
  setViewport: Setter<Viewport>;
  showError: (text: string, retry?: (VoidFn) | undefined) => void;
  showHistory: boolean;
  syncQuery: UseQueryResult<{ boardId: number; updatedAt: string; nodeCount: number; serverTime: string; }, Error>;
  undo: VoidFn;
  undoDelete: (ids: number[]) => void;
  viewport: Viewport;
}

export function useBoardActions(props: BoardActionsProps) {
  const mutations = useBoardMutations(props);
  const layout = useBoardLayout({ ...props, mutations });
  const focus = useBoardFocus({ ...props, mutations, fitAll: layout.fitAll });
  return { ...mutations, ...layout, ...focus };
}
