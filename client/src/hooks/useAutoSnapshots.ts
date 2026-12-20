// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { boardStateKey, type BoardStateSnapshot } from "../lib/app-shared";
import { t } from "../lib/i18n";
import { errorMessageOf } from "../lib/observability";
import { type UseQueryResult, type QueryClient } from "@tanstack/react-query";
import { useRef, useEffect, type RefObject } from "react";
import { type CanvasNode, type CanvasEdge } from "../lib/types";

/** Consecutive failures before the user is told (one transient
 *  network blip retries silently next cycle instead of alarming). */
export const AUTO_SNAPSHOT_FAIL_NOTICE_AT = 3;

export function useAutoSnapshots(props: {
  activeBoardId: number | null;
  boardQuery: UseQueryResult<{ nodes: CanvasNode[]; edges: CanvasEdge[]; }, Error>;
  edges: CanvasEdge[];
  lastStateRef: RefObject<{ boardId: number; key: string; state: BoardStateSnapshot; } | null>;
  logClient: (action: string, detail: string) => void;
  queryClient: QueryClient;
  serverNodes: CanvasNode[];
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; } | undefined) => void;
}) {
  const { activeBoardId, boardQuery, edges, lastStateRef, logClient, queryClient, serverNodes, showNotice } = props;
  // ---- Automatic version snapshots --------------------------------
  // On open (throttled to hourly server-side) and every 5 minutes
  // while the board keeps changing. Manual versions live in the
  // history panel.
  // The key is only advanced after the server confirms: a failed
  // snapshot leaves the key untouched, so the next 5-minute cycle
  // retries the same state instead of skipping it forever. Every
  // failure lands in the client activity log; the user is told
  // once per failure streak, after AUTO_SNAPSHOT_FAIL_NOTICE_AT
  // consecutive failures.
  const autoSnapBoardRef = useRef<number | null>(null);
  const autoSnapKeyRef = useRef("");
  const failStreakRef = useRef(0);
  const notifiedRef = useRef(false);
  const inFlightRef = useRef(false);
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) return;
    const attempt = (key: string, minIntervalMinutes: number) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      void api
        .createSnapshot({
          boardId: activeBoardId,
          name: "自动快照",
          kind: "auto",
          minIntervalMinutes,
        })
        .then(() => {
          // Advance only to the state this attempt covered; edits
          // made while it was in flight still snapshot next cycle.
          autoSnapKeyRef.current = key;
          failStreakRef.current = 0;
          notifiedRef.current = false;
          // List refresh only: a failure here leaves a stale list
          // until the panel reopens, it does not lose the snapshot,
          // so it must not count toward the failure streak.
          void queryClient
            .invalidateQueries({ queryKey: ["snapshots", activeBoardId] })
            .catch(() => undefined);
        })
        .catch((e: unknown) => {
          failStreakRef.current += 1;
          logClient(
            "自动快照失败",
            `连续第 ${failStreakRef.current} 次 · ${errorMessageOf(e)}`,
          );
          if (
            failStreakRef.current >= AUTO_SNAPSHOT_FAIL_NOTICE_AT &&
            !notifiedRef.current
          ) {
            notifiedRef.current = true;
            showNotice(t("autoSnapshotFailed"), { kind: "error" });
          }
        })
        .finally(() => {
          inFlightRef.current = false;
        });
    };
    if (autoSnapBoardRef.current !== activeBoardId) {
      autoSnapBoardRef.current = activeBoardId;
      autoSnapKeyRef.current = "";
      failStreakRef.current = 0;
      notifiedRef.current = false;
      attempt(boardStateKey({ nodes: serverNodes, edges }), 60);
    }
    const timer = window.setInterval(() => {
      const last = lastStateRef.current;
      if (!last || last.boardId !== activeBoardId) return;
      if (last.key === autoSnapKeyRef.current) return;
      attempt(last.key, 5);
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
    // edges/serverNodes are read only for the opening snapshot key;
    // re-running on every board change would reset the 5-minute
    // timer and starve it. logClient/showNotice are stable enough
    // (board-scoped / useCallback) and listed for correctness.
  }, [activeBoardId, boardQuery.isPending, boardQuery.isError, logClient, showNotice]);

}
