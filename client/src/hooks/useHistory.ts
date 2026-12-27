import { api } from "../api";
import { type BoardStateSnapshot, boardStateKey, nodeToFull, type ShowNotice, type SetIdState, type InvalidateBoard, type SetBoolState, type Setter, type SetSelectionFn, type BoardQuery } from "../lib/app-shared";

import { useRef, useState, useCallback, useEffect } from "react";
import type { CanvasNode, CanvasEdge } from "../lib/types";
import { fetchBoardPaged, wholePullPlan } from "../lib/viewport-merge";

export function historyCapFor(nodeCount: number): number {
  return nodeCount > 1000 ? 15 : nodeCount > 400 ? 30 : 60;
}

export function pushHistoryStep<T>(
  stack: readonly T[],
  state: T,
  nodeCount: number,
): T[] {
  const cap = historyCapFor(nodeCount);
  return [...stack.slice(-(cap - 1)), state];
}

export function snapshotBytes(state: BoardStateSnapshot): number {
  let total = state.edges.length * 48;
  for (const n of state.nodes) {
    total += 160 + (n.title?.length ?? 0);
    for (const v of Object.values(n.data ?? {})) total += String(v ?? "").length + 24;
  }
  return total;
}

export const HISTORY_BYTE_BUDGET = 24_000_000;

export function historyBudgetFor(coarse: boolean, deviceMemory?: number): number {
  return coarse || (deviceMemory != null && deviceMemory <= 4)
    ? 10_000_000 : HISTORY_BYTE_BUDGET;
}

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

/** Coalesce signature (v1.7.24): only a repeat of the same continuous
 *  adjustment (same cards+fields: slider/nudge/resize) may merge into
 *  the previous undo step. Structural/bulk changes return null (own
 *  step), so paste/drop/unlock/alt-save never merge into the prior act. */
export function historyChangeSignature(prev: BoardStateSnapshot, next: BoardStateSnapshot): string | null {
  if (prev.nodes.length !== next.nodes.length || prev.edges.length !== next.edges.length) return null;
  const byId = new Map(prev.nodes.map((n) => [n.id, n]));
  const parts: string[] = [];
  for (const n of next.nodes) {
    const o = byId.get(n.id);
    if (!o || o.kind !== n.kind || o.imageBlobKey !== n.imageBlobKey) return null;
    if (o === n) continue;
    const keys: string[] = [];
    if (o.x !== n.x || o.y !== n.y) keys.push("xy");
    if (o.w !== n.w || o.h !== n.h) keys.push("wh");
    if (o.z !== n.z) keys.push("z");
    if (o.title !== n.title) keys.push("title");
    if (o.color !== n.color) keys.push("color");
    if (o.data !== n.data)
      for (const k of new Set([...Object.keys(o.data ?? {}), ...Object.keys(n.data ?? {})]))
        if ((o.data?.[k] ?? "") !== (n.data?.[k] ?? "")) keys.push(k);
    if (keys.length) parts.push(`${n.id}:${keys.sort().join(",")}`);
    if (parts.length > 64) return null;
  }
  const eById = new Map(prev.edges.map((e) => [e.id, e]));
  for (const e of next.edges) {
    const o = eById.get(e.id);
    if (!o) return null;
    if (o.fromId !== e.fromId || o.toId !== e.toId || (o.label ?? "") !== (e.label ?? "")) parts.push(`e${e.id}`);
  }
  return parts.length ? parts.sort().join("|") : null;
}

export function useHistory(props: {
  activeBoardId: number | null;
  boardQuery: BoardQuery;
  edges: CanvasEdge[];
  historyBusy: boolean;
  invalidateBoard: InvalidateBoard;
  selectedEdgeId: number | null;
  selectedIds: number[];
  serverNodes: CanvasNode[];
  setHistoryBusy: SetBoolState;
  setHistoryVersion: Setter<number>;
  setSelectedEdgeId: SetIdState;
  setSelection: SetSelectionFn;
  showNotice: ShowNotice;
}) {
  const {
    activeBoardId, boardQuery, edges, historyBusy, invalidateBoard, selectedEdgeId,
    selectedIds, serverNodes, setHistoryBusy, setHistoryVersion, setSelectedEdgeId, setSelection,
    showNotice,
  } = props;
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
  const coalesceSigRef = useRef<string | null>(null);
  const applyingRef = useRef<{ key: string; until: number } | null>(null);
  // Viewport undo baseline: paged, non-resident, cancellable.
  const wholeRef = useRef<{ boardId: number; rev: number } | null>(null);
  const firstRevRef = useRef<{ boardId: number; rev: number } | null>(null);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const bumpHistory = useCallback(() => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
    setHistoryVersion((v) => v + 1);
  }, [setHistoryVersion]);

  // Push one undo/redo step, trim to budget, refresh buttons.
  const recordStep = useCallback((which: "past" | "future", state: BoardStateSnapshot) => {
    const ref = which === "past" ? pastRef : futureRef;
    ref.current = pushHistorySnapshot(ref.current, state, budgetRef.current);
    [pastRef.current, futureRef.current] =
      trimHistoryStacks(pastRef.current, futureRef.current, budgetRef.current);
    bumpHistory();
  }, [bumpHistory]);

  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) {
      return;
    }
    if (boardQuery.data?.truncated) {
      const data = boardQuery.data;
      const boardId = activeBoardId;
      if (!firstRevRef.current || firstRevRef.current.boardId !== boardId) {
        // Board switch: old stacks must never replay here.
        firstRevRef.current = { boardId, rev: data.rev };
        pastRef.current = []; futureRef.current = [];
        wholeRef.current = null; lastStateRef.current = null;
        applyingRef.current = null; bumpHistory();
      }
      if (wholePullPlan(data.totalNodes) === "too-big") {
        lastStateRef.current = null; return;
      }
      if (wholeRef.current?.boardId === boardId && wholeRef.current.rev === data.rev) return;
      // Baseline after first selection/rev change, not on open.
      if (selectedIds.length === 0 && data.rev === firstRevRef.current.rev) return;
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => {
        void fetchBoardPaged(
          (offset, excludeEdgeIds) => api.getBoardViewport({ boardId,
            minX: -100_000, minY: -100_000, maxX: 100_000, maxY: 100_000,
            limit: 500, offset, excludeEdgeIds }),
          { signal: ctrl.signal },
        ).then(({ data: whole, complete }) => {
          if (!complete || ctrl.signal.aborted) return;
          const state: BoardStateSnapshot = { nodes: whole.nodes, edges: whole.edges };
          const key = boardStateKey(state);
          const prev = lastStateRef.current;
          const applying = applyingRef.current;
          if (applying && key === applying.key) {
            applyingRef.current = null;
          } else if (prev && prev.boardId === boardId && prev.key !== key &&
              wholeRef.current?.boardId === boardId) {
            futureRef.current = [];
            recordStep("past", prev.state);
          }
          wholeRef.current = { boardId, rev: whole.rev };
          lastStateRef.current = { boardId, key, state };
        }).catch(() => undefined);
      }, 900);
      return () => { window.clearTimeout(timer); ctrl.abort(); };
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
    const sig = historyChangeSignature(last.state, state);
    if (now >= coalesceUntilRef.current || sig == null ||
        sig !== coalesceSigRef.current) {
      futureRef.current = [];
      recordStep("past", last.state);
    } else if (futureRef.current.length > 0) {
      // A coalesced edit still invalidates redo (v1.7.24).
      futureRef.current = [];
      bumpHistory();
    }
    coalesceUntilRef.current = now + 900;
    coalesceSigRef.current = sig;
    lastStateRef.current = { boardId: activeBoardId, key, state };
  }, [activeBoardId, boardQuery.isPending, boardQuery.isError, boardQuery.data, serverNodes, edges, selectedIds.length, bumpHistory, recordStep]);

  const applyHistoryState = useCallback(
    async (target: BoardStateSnapshot, direction: "undo" | "redo") => {
      if (activeBoardId == null || historyBusy) return;
      const last = lastStateRef.current;

      if (!last || last.boardId !== activeBoardId) return;
      const boardId = activeBoardId;
      setHistoryBusy(true);
      applyingRef.current = { key: boardStateKey(target), until: Date.now() + 8000, };
      try {
        await api.replaceBoardState({
          boardId,

          expectedRev: boardQuery.data?.rev ?? 0,
          nodes: target.nodes.map(nodeToFull),
          edges: target.edges.map((e) => ({ id: e.id, fromId: e.fromId, toId: e.toId, label: e.label ?? "", })),
        });
        const targetIds = new Set(target.nodes.map((n) => n.id));
        setSelection(selectedIds.filter((id) => targetIds.has(id)));
        if (selectedEdgeId != null && !target.edges.some((e) => e.id === selectedEdgeId)) {
          setSelectedEdgeId(null);
        }

        invalidateBoard("undo-redo-replace");
        showNotice(direction === "undo" ? "已撤销" : "已重做");
      } catch (err) {
        applyingRef.current = null;
        const message = err instanceof Error ? err.message : "";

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
    recordStep("future", last.state);
    void applyHistoryState(target, "undo");
  }, [applyHistoryState, recordStep, historyBusy, activeBoardId]);

  const redo = useCallback(() => {
    const target = futureRef.current[futureRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    if (last.boardId !== activeBoardId) return;
    futureRef.current = futureRef.current.slice(0, -1);
    recordStep("past", last.state);
    void applyHistoryState(target, "redo");
  }, [applyHistoryState, recordStep, historyBusy, activeBoardId]);

  // Toast 撤销 waits for deletion.
  const undoDelete = useCallback(
    (ids: number[]) => {
      const started = Date.now();
      const boardId = lastStateRef.current?.boardId;
      const tick = () => {
        const last = lastStateRef.current;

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
