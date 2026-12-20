// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { type BoardStateSnapshot, boardStateKey, nodeToFull } from "../lib/app-shared";
import { type UseQueryResult } from "@tanstack/react-query";
import { useRef, useState, useCallback, useEffect, type Dispatch, type SetStateAction } from "react";
import { type BoardData, type CanvasNode, type CanvasEdge } from "../lib/types";

/** Dynamic depth (item 17): each step retains a whole-board
 *  snapshot, so big boards keep fewer steps instead of 60 copies
 *  of thousands of nodes. Pure — behaviour-tested directly. */
export function historyCapFor(nodeCount: number): number {
  return nodeCount > 1000 ? 15 : nodeCount > 400 ? 30 : 60;
}

/** Push one step onto a history stack, capped by board size.
 *  Pure: returns a new array, never mutates the stack. */
export function pushHistoryStep<T>(
  stack: readonly T[],
  state: T,
  nodeCount: number,
): T[] {
  const cap = historyCapFor(nodeCount);
  return [...stack.slice(-(cap - 1)), state];
}

/** Rough retained size of one snapshot in chars (review 167):
 *  card data values dominate; shared card objects between steps
 *  make this an over-estimate, which is the safe direction. */
export function snapshotBytes(state: BoardStateSnapshot): number {
  let total = state.edges.length * 48;
  for (const n of state.nodes) {
    total += 160 + n.title.length;
    for (const v of Object.values(n.data)) total += v.length + 24;
  }
  return total;
}

/** Total snapshot chars retained per stack before oldest steps
 *  are dropped (review 167). ~24M chars worst-case; steps are
 *  shed, never truncated, so undo stays exact for kept steps. */
export const HISTORY_BYTE_BUDGET = 24_000_000;

/** Push a snapshot capped by both step count and total bytes:
 *  a board with huge data fields (UI-design blobs) keeps fewer
 *  steps instead of pinning every version in memory. At least
 *  the newest step is always kept. Pure. */
export function pushHistorySnapshot(
  stack: readonly BoardStateSnapshot[],
  state: BoardStateSnapshot,
  byteBudget: number = HISTORY_BYTE_BUDGET,
): BoardStateSnapshot[] {
  const next = pushHistoryStep(stack, state, state.nodes.length);
  let total = next.reduce((sum, s) => sum + snapshotBytes(s), 0);
  let drop = 0;
  while (next.length - drop > 1 && total > byteBudget) {
    total -= snapshotBytes(next[drop] as BoardStateSnapshot);
    drop += 1;
  }
  return drop > 0 ? next.slice(drop) : next;
}

export function useHistory(props: {
  activeBoardId: number | null;
  boardQuery: UseQueryResult<BoardData, Error>;
  edges: CanvasEdge[];
  historyBusy: boolean;
  invalidateBoard: (reason: string) => void;
  selectedEdgeId: number | null;
  selectedIds: number[];
  serverNodes: CanvasNode[];
  setHistoryBusy: Dispatch<SetStateAction<boolean>>;
  setHistoryVersion: Dispatch<SetStateAction<number>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
}) {
  const {
    activeBoardId, boardQuery, edges, historyBusy, invalidateBoard, selectedEdgeId,
    selectedIds, serverNodes, setHistoryBusy, setHistoryVersion, setSelectedEdgeId, setSelection,
    showNotice,
  } = props;
  // ---- Undo / redo -------------------------------------------------
  // Every observed board change pushes the previous state (bursts
  // within ~900ms coalesce into one step, so tidy-up / batch moves
  // undo as one). Undo restores the exact state server-side, ids and
  // images included.
  const pastRef = useRef<BoardStateSnapshot[]>([]);
  const futureRef = useRef<BoardStateSnapshot[]>([]);
  const lastStateRef = useRef<{
    boardId: number;
    key: string;
    state: BoardStateSnapshot;
  } | null>(null);
  const coalesceUntilRef = useRef(0);
  const applyingRef = useRef<{ key: string; until: number } | null>(null);
  // Reactive undo/redo availability (review item 84): the stacks
  // are refs, so a memoised top bar reading pastRef.current
  // would show a stale disabled state. Every stack mutation
  // already funnels through bumpHistory, which now also syncs
  // these booleans; ZoomBar and the mobile top-bar undo share
  // them.
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const bumpHistory = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
    setHistoryVersion((v) => v + 1);
  }, [setHistoryVersion]);

  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) {
      return;
    }
    const state: BoardStateSnapshot = { nodes: serverNodes, edges };
    const key = boardStateKey(state);
    const last = lastStateRef.current;
    if (!last || last.boardId !== activeBoardId) {
      pastRef.current = [];
      futureRef.current = [];
      applyingRef.current = null;
      lastStateRef.current = { boardId: activeBoardId, key, state };
      bumpHistory();
      return;
    }
    if (applyingRef.current) {
      if (key === applyingRef.current.key || Date.now() > applyingRef.current.until) {
        applyingRef.current = null;
        lastStateRef.current = { boardId: activeBoardId, key, state };
      }
      return;
    }
    if (key === last.key) {
      lastStateRef.current = { boardId: activeBoardId, key, state };
      return;
    }
    const now = Date.now();
    if (now >= coalesceUntilRef.current) {
      pastRef.current = pushHistorySnapshot(pastRef.current, last.state);
      futureRef.current = [];
      bumpHistory();
    }
    coalesceUntilRef.current = now + 900;
    lastStateRef.current = { boardId: activeBoardId, key, state };
  }, [activeBoardId, boardQuery.isPending, boardQuery.isError, serverNodes, edges]);

  const applyHistoryState = useCallback(
    async (target: BoardStateSnapshot, direction: "undo" | "redo") => {
      if (activeBoardId == null || historyBusy) return;
      const last = lastStateRef.current;
      // Stacks belong to the board they were recorded on. Right
      // after a board switch (before the observer effect resets
      // them) an undo would replay the old board's state onto the
      // new one (v1.6.4).
      if (!last || last.boardId !== activeBoardId) return;
      const boardId = activeBoardId;
      setHistoryBusy(true);
      applyingRef.current = {
        key: boardStateKey(target),
        until: Date.now() + 8000,
      };
      try {
        await api.replaceBoardState({
          boardId,
          // Whole-board optimistic lock (item 40): refuse if
          // another device edited since this state was observed.
          expectedRev: boardQuery.data?.rev ?? 0,
          nodes: target.nodes.map(nodeToFull),
          edges: target.edges.map((e) => ({
            id: e.id,
            fromId: e.fromId,
            toId: e.toId,
            label: e.label ?? "",
          })),
        });
        const targetIds = new Set(target.nodes.map((n) => n.id));
        setSelection(selectedIds.filter((id) => targetIds.has(id)));
        if (selectedEdgeId != null && !target.edges.some((e) => e.id === selectedEdgeId)) {
          setSelectedEdgeId(null);
        }
        // Retained full refetch (151): undo/redo replaces the
        // whole board server-side; the target snapshot may name
        // cards the truncated cache never held.
        invalidateBoard("undo-redo-replace");
        showNotice(direction === "undo" ? "已撤销" : "已重做");
      } catch (err) {
        applyingRef.current = null;
        const message = err instanceof Error ? err.message : "";
        // Put the stacks back the way they were.
        if (direction === "undo") {
          futureRef.current = futureRef.current.slice(0, -1);
          pastRef.current = [...pastRef.current, target];
        } else {
          pastRef.current = pastRef.current.slice(0, -1);
          futureRef.current = [...futureRef.current, target];
        }
        bumpHistory();
        if (/其他设备/.test(message)) {
          invalidateBoard("undo-conflict-refresh");
          showNotice(message, { kind: "error" });
        } else {
          showNotice("撤销失败，请再试一次", { kind: "error" });
        }
      } finally {
        setHistoryBusy(false);
      }
    },
    [activeBoardId, boardQuery.data?.rev, historyBusy, invalidateBoard, selectedIds, selectedEdgeId, setSelection, showNotice, bumpHistory],
  );

  const undo = useCallback(() => {
    const target = pastRef.current[pastRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    if (last.boardId !== activeBoardId) return;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = pushHistorySnapshot(futureRef.current, last.state);
    bumpHistory();
    void applyHistoryState(target, "undo");
  }, [applyHistoryState, bumpHistory, historyBusy, activeBoardId]);

  const redo = useCallback(() => {
    const target = futureRef.current[futureRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    if (last.boardId !== activeBoardId) return;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = pushHistorySnapshot(pastRef.current, last.state);
    bumpHistory();
    void applyHistoryState(target, "redo");
  }, [applyHistoryState, bumpHistory, historyBusy, activeBoardId]);

  // Toast 撤销 after a delete: the history stack only learns about
  // the deletion once the refetched board lands, so wait until the
  // observed state no longer contains the deleted ids, then undo.
  const undoDelete = useCallback(
    (ids: number[]) => {
      const started = Date.now();
      const boardId = lastStateRef.current?.boardId;
      const tick = () => {
        const last = lastStateRef.current;
        // Switched boards while waiting: the toast undo belongs
        // to the old board, never replay it here (v1.6.4).
        if (boardId != null && last && last.boardId !== boardId) return;
        const gone =
          last != null && !last.state.nodes.some((n) => ids.includes(n.id));
        if (gone || Date.now() - started > 3500) {
          undo();
          return;
        }
        window.setTimeout(tick, 150);
      };
      tick();
    },
    [undo],
  );

  return { pastRef, futureRef, lastStateRef, canUndo, canRedo, undo, redo, undoDelete };
}
