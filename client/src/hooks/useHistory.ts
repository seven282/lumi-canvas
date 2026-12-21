import { api } from "../api";
import { type BoardStateSnapshot, boardStateKey, nodeToFull, type ShowNotice, type SetIdState, type InvalidateBoard, type SetBoolState, type Setter } from "../lib/app-shared";
import type { UseQueryResult } from "@tanstack/react-query";
import { useRef, useState, useCallback, useEffect } from "react";
import type { BoardData, CanvasNode, CanvasEdge } from "../lib/types";

/** Dynamic depth: big boards keep fewer whole-board steps. Pure — behaviour-tested directly. */
export function historyCapFor(nodeCount: number): number {
  return nodeCount > 1000 ? 15 : nodeCount > 400 ? 30 : 60;
}

/** Push one step onto a history stack, capped by board size. Pure: returns a new array, never mutates the stack. */
export function pushHistoryStep<T>(
  stack: readonly T[],
  state: T,
  nodeCount: number,
): T[] {
  const cap = historyCapFor(nodeCount);
  return [...stack.slice(-(cap - 1)), state];
}

/** Rough snapshot size in chars; shared objects make it an over-estimate (the safe direction). */
export function snapshotBytes(state: BoardStateSnapshot): number {
  let total = state.edges.length * 48;
  for (const n of state.nodes) {
    total += 160 + n.title.length;
    for (const v of Object.values(n.data)) total += v.length + 24;
  }
  return total;
}

/** Shared past+future budget (475; was per-stack ~48M); steps shed whole. */
export const HISTORY_BYTE_BUDGET = 24_000_000;
/** Coarse-pointer / low-memory devices get a smaller shared budget. Pure. */
export function historyBudgetFor(coarse: boolean, deviceMemory?: number): number {
  return coarse || (deviceMemory != null && deviceMemory <= 4)
    ? 10_000_000 : HISTORY_BYTE_BUDGET;
}
/** Trim both stacks to the shared budget, oldest first; lone step kept. */
export function trimHistoryStacks(
  past: readonly BoardStateSnapshot[], future: readonly BoardStateSnapshot[],
  budget: number,
): [BoardStateSnapshot[], BoardStateSnapshot[]] {
  let p = [...past]; let f = [...future];
  const total = () => [...p, ...f].reduce((s, x) => s + snapshotBytes(x), 0);
  while (p.length + f.length > 1 && total() > budget) {
    if (p.length > 0) p = p.slice(1); else f = f.slice(1);
  }
  return [p, f];
}

/** Push capped by steps + bytes; newest step always kept. */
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
  invalidateBoard: InvalidateBoard;
  selectedEdgeId: number | null;
  selectedIds: number[];
  serverNodes: CanvasNode[];
  setHistoryBusy: SetBoolState;
  setHistoryVersion: Setter<number>;
  setSelectedEdgeId: SetIdState;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  showNotice: ShowNotice;
}) {
  const {
    activeBoardId, boardQuery, edges, historyBusy, invalidateBoard, selectedEdgeId,
    selectedIds, serverNodes, setHistoryBusy, setHistoryVersion, setSelectedEdgeId, setSelection,
    showNotice,
  } = props;
  // Undo/redo: observed changes push the previous state (bursts ~900ms coalesce). Restore is exact, ids included.
  const budgetRef = useRef(historyBudgetFor(
    typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: coarse)").matches ?? false),
    typeof navigator !== "undefined"
      ? (navigator as { deviceMemory?: number }).deviceMemory : undefined,
  ));
  const pastRef = useRef<BoardStateSnapshot[]>([]);
  const futureRef = useRef<BoardStateSnapshot[]>([]);
  const lastStateRef = useRef<{ boardId: number; key: string; state: BoardStateSnapshot; } | null>(null);
  const coalesceUntilRef = useRef(0);
  const applyingRef = useRef<{ key: string; until: number } | null>(null);
  // Reactive availability: stacks are refs, so bumpHistory syncs these booleans for the memoised chrome.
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
    // 472: truncated slice is no baseline (undo must not replay it).
    if (boardQuery.data?.truncated) { lastStateRef.current = null; return; }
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
      pastRef.current = pushHistorySnapshot(pastRef.current, last.state, budgetRef.current);
      futureRef.current = [];
      [pastRef.current, futureRef.current] =
        trimHistoryStacks(pastRef.current, futureRef.current, budgetRef.current);
      bumpHistory();
    }
    coalesceUntilRef.current = now + 900;
    lastStateRef.current = { boardId: activeBoardId, key, state };
  }, [activeBoardId, boardQuery.isPending, boardQuery.isError, serverNodes, edges]);

  const applyHistoryState = useCallback(
    async (target: BoardStateSnapshot, direction: "undo" | "redo") => {
      if (activeBoardId == null || historyBusy) return;
      const last = lastStateRef.current;
      // Stacks belong to their board; undo right after a switch must not replay onto the new board.
      if (!last || last.boardId !== activeBoardId) return;
      const boardId = activeBoardId;
      setHistoryBusy(true);
      applyingRef.current = { key: boardStateKey(target), until: Date.now() + 8000, };
      try {
        await api.replaceBoardState({
          boardId,
          // Whole-board optimistic lock: refuse if another device edited since this state was observed.
          expectedRev: boardQuery.data?.rev ?? 0,
          nodes: target.nodes.map(nodeToFull),
          edges: target.edges.map((e) => ({ id: e.id, fromId: e.fromId, toId: e.toId, label: e.label ?? "", })),
        });
        const targetIds = new Set(target.nodes.map((n) => n.id));
        setSelection(selectedIds.filter((id) => targetIds.has(id)));
        if (selectedEdgeId != null && !target.edges.some((e) => e.id === selectedEdgeId)) {
          setSelectedEdgeId(null);
        }
        // Full refetch: snapshot may name cards the truncated cache never held.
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
    futureRef.current = pushHistorySnapshot(futureRef.current, last.state, budgetRef.current);
    [pastRef.current, futureRef.current] =
      trimHistoryStacks(pastRef.current, futureRef.current, budgetRef.current);
    bumpHistory();
    void applyHistoryState(target, "undo");
  }, [applyHistoryState, bumpHistory, historyBusy, activeBoardId]);

  const redo = useCallback(() => {
    const target = futureRef.current[futureRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    if (last.boardId !== activeBoardId) return;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = pushHistorySnapshot(pastRef.current, last.state, budgetRef.current);
    [pastRef.current, futureRef.current] =
      trimHistoryStacks(pastRef.current, futureRef.current, budgetRef.current);
    bumpHistory();
    void applyHistoryState(target, "redo");
  }, [applyHistoryState, bumpHistory, historyBusy, activeBoardId]);

  // Toast 撤销： wait until observed state drops the deleted ids, then undo.
  const undoDelete = useCallback(
    (ids: number[]) => {
      const started = Date.now();
      const boardId = lastStateRef.current?.boardId;
      const tick = () => {
        const last = lastStateRef.current;
        // Switched boards while waiting: the toast undo belongs to the old board, never replay it here.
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
