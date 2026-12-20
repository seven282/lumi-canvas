// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { type OpsLogEntry, parseOpsLog, appendOpsLog, type OfflineAction, type OfflineQueueEntry, enqueueOffline, isRetryableFailure, retryDelayMs } from "../lib/reliability";
import { MAX_AUTO_RETRIES, SLOW_OP_MS } from "../lib/constants";
import { applyBoardCachePatch, type PatchBoard } from "../lib/board-patch";
import { type QueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useEffect, type RefObject, type Dispatch, type SetStateAction } from "react";

export function useReliability(props: {
  activeBoardId: number | null;
  isOnline: boolean;
  offlineQueueRef: RefObject<OfflineQueueEntry[]>;
  persistQueue: (next: OfflineQueueEntry[]) => void;
  queryClient: QueryClient;
  setFreshNodeId: Dispatch<SetStateAction<number | null>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
}) {
  const { activeBoardId, isOnline, offlineQueueRef, persistQueue, queryClient, setFreshNodeId, showNotice } = props;
  // Whole-board refetch (review 151): reserved for undo/redo,
  // snapshot/trash restore, offline-replay reconciliation and
  // no-cache fallbacks. Every call site names its reason so the
  // remaining sites stay auditable; ordinary mutations patch
  // the cache locally through patchBoard instead.
  const invalidateBoard = useCallback((_reason: string) => {
    void queryClient.invalidateQueries({ queryKey: ["board", activeBoardId] });
    void queryClient.invalidateQueries({ queryKey: ["workspace"] });
  }, [queryClient, activeBoardId]);
  // Project-list-only refetch: board create/rename/delete and
  // import/story creation change the workspace list, not the
  // open board's cards (review 151).
  const invalidateWorkspace = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["workspace"] });
  }, [queryClient]);
  const patchBoard: PatchBoard = useCallback(
    (fn, revDelta = 0) =>
      applyBoardCachePatch(queryClient, activeBoardId, fn, revDelta),
    [queryClient, activeBoardId],
  );

  /* ---- Reliability: offline queue + auto-retry + ops log ----
     Editing existing cards/edges never loses work to a network drop:
     transient failures retry with backoff; if still unreachable the
     edit is persisted to a local queue and replayed on reconnect.
     Creates/generation/uploads need a live round-trip (new ids /
     megabytes) and keep their explicit retry toast instead. */
  const recordOpsLocal = useCallback(
    (
      kind: OpsLogEntry["kind"],
      action: string,
      message: string,
      durationMs = 0,
    ) => {
      try {
        const log = parseOpsLog(window.localStorage.getItem("canvas-ops-log-v1"));
        window.localStorage.setItem(
          "canvas-ops-log-v1",
          JSON.stringify(
            appendOpsLog(log, {
              kind,
              action,
              message,
              durationMs,
              at: Date.now(),
            }),
          ),
        );
      } catch {
        /* best-effort */
      }
      if ((kind === "error" || kind === "slow") && navigator.onLine) {
        void api
          .reportOps({
            kind,
            action,
            message: message.slice(0, 200),
            durationMs: Math.round(durationMs),
            boardId: activeBoardId,
          })
          .catch(() => undefined);
      }
    },
    [activeBoardId],
  );
  const queueEdit = useCallback(
    (action: OfflineAction, args: Record<string, unknown>, label: string) => {
      const entry: OfflineQueueEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        action,
        args,
        queuedAt: Date.now(),
        label,
      };
      persistQueue(enqueueOffline(offlineQueueRef.current, entry));
      recordOpsLocal("offline", action, `${label}已排队待同步`);
    },
    [persistQueue, recordOpsLocal],
  );
  /** Run an edit with backoff retry; on unreachable network, queue it
   *  and resolve with `queuedResult` (marked queued) instead of
   *  throwing the user's work away. */
  const runEdit = useCallback(
    async <T,>(
      action: OfflineAction,
      args: Record<string, unknown>,
      label: string,
      fn: () => Promise<T>,
      queuedResult: T,
    ): Promise<T> => {
      const started = performance.now();
      let lastError: unknown = null;
      for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
        try {
          const result = await fn();
          const duration = performance.now() - started;
          if (duration > SLOW_OP_MS) {
            recordOpsLocal("slow", action, `${label}耗时较长`, duration);
          }
          return result;
        } catch (e) {
          lastError = e;
          const message = e instanceof Error ? e.message : "";
          if (
            attempt < MAX_AUTO_RETRIES &&
            isRetryableFailure(message, navigator.onLine)
          ) {
            await new Promise((r) =>
              window.setTimeout(r, retryDelayMs(attempt)),
            );
            continue;
          }
          break;
        }
      }
      const message =
        lastError instanceof Error ? lastError.message : "操作失败";
      const unreachable =
        !navigator.onLine || isRetryableFailure(message, true);
      if (unreachable && !/已在其他|锁定|太频繁/.test(message)) {
        queueEdit(action, args, label);
        showNotice(`网络不稳，「${label}」已保存在本机，联网后自动同步`, {
          kind: "info",
        });
        return queuedResult;
      }
      if (/已在其他/.test(message)) {
        recordOpsLocal("conflict", action, message);
      } else {
        recordOpsLocal(
          "error",
          action,
          message,
          performance.now() - started,
        );
      }
      throw lastError instanceof Error ? lastError : new Error(message);
    },
    [queueEdit, recordOpsLocal, showNotice],
  );
  const replayingRef = useRef(false);
  const replayQueue = useCallback(async () => {
    if (replayingRef.current || !navigator.onLine) return;
    if (offlineQueueRef.current.length === 0) return;
    replayingRef.current = true;
    let synced = 0;
    try {
      while (offlineQueueRef.current.length > 0 && navigator.onLine) {
        const entry = offlineQueueRef.current[0];
        if (!entry) break;
        try {
          const a = entry.args;
          if (entry.action === "updateNode")
            await api.updateNode(a as Parameters<typeof api.updateNode>[0]);
          else if (entry.action === "batchUpdateNodes")
            await api.batchUpdateNodes(
              a as Parameters<typeof api.batchUpdateNodes>[0],
            );
          else if (entry.action === "deleteNode")
            await api.deleteNode(a as Parameters<typeof api.deleteNode>[0]);
          else if (entry.action === "deleteNodes")
            await api.deleteNodes(a as Parameters<typeof api.deleteNodes>[0]);
          else if (entry.action === "createEdge")
            await api.createEdge(a as Parameters<typeof api.createEdge>[0]);
          else if (entry.action === "deleteEdge")
            await api.deleteEdge(a as Parameters<typeof api.deleteEdge>[0]);
          else if (entry.action === "updateEdgeLabel")
            await api.updateEdgeLabel(
              a as Parameters<typeof api.updateEdgeLabel>[0],
            );
          persistQueue(
            offlineQueueRef.current.filter((e) => e.id !== entry.id),
          );
          synced += 1;
        } catch (e) {
          const message = e instanceof Error ? e.message : "";
          if (!navigator.onLine || isRetryableFailure(message, true)) {
            break; // still unreachable: keep the rest queued
          }
          // Permanent failure (conflict / card gone / validation):
          // drop it, tell the user, keep syncing the rest.
          persistQueue(
            offlineQueueRef.current.filter((x) => x.id !== entry.id),
          );
          recordOpsLocal(
            /已在其他/.test(message) ? "conflict" : "error",
            entry.action,
            `离线「${entry.label}」同步失败：${message}`,
          );
          showNotice(`离线「${entry.label}」没同步上：${message}`, {
            kind: "error",
          });
        }
      }
    } finally {
      replayingRef.current = false;
    }
    if (synced > 0) {
      invalidateBoard("offline-replay-reconcile");
      showNotice(`已同步 ${synced} 项离线编辑`);
    }
  }, [invalidateBoard, persistQueue, recordOpsLocal, showNotice]);
  // Replay on reconnect and once on open (crash/close with a queue).
  useEffect(() => {
    if (isOnline) void replayQueue();
  }, [isOnline, replayQueue]);

  // Newest updatedAt we know per card (own saves included), so the
  // optimistic-lock token never goes stale between autosave bursts.
  const lastSavedUpdatedAtRef = useRef(new Map<number, string>());
  const markFreshNode = useCallback((id: number) => {
    setFreshNodeId(id);
    window.setTimeout(
      () => setFreshNodeId((cur) => (cur === id ? null : cur)),
      460,
    );
  }, []);

  return { invalidateBoard, invalidateWorkspace, patchBoard, runEdit, replayQueue, lastSavedUpdatedAtRef, markFreshNode };
}
