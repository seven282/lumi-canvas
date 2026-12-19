// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { boardStateKey, type BoardStateSnapshot } from "../lib/app-shared";
import { type UseQueryResult, type QueryClient } from "@tanstack/react-query";
import { useRef, useEffect, type RefObject } from "react";
import { type CanvasNode, type CanvasEdge } from "../lib/types";

export function useAutoSnapshots(props: {
  activeBoardId: number | null;
  boardQuery: UseQueryResult<{ nodes: CanvasNode[]; edges: CanvasEdge[]; }, Error>;
  edges: CanvasEdge[];
  lastStateRef: RefObject<{ boardId: number; key: string; state: BoardStateSnapshot; } | null>;
  queryClient: QueryClient;
  serverNodes: CanvasNode[];
}) {
  const { activeBoardId, boardQuery, edges, lastStateRef, queryClient, serverNodes } = props;
  // ---- Automatic version snapshots --------------------------------
  // On open (throttled to hourly server-side) and every 5 minutes
  // while the board keeps changing. Manual versions live in the
  // history panel.
  const autoSnapBoardRef = useRef<number | null>(null);
  const autoSnapKeyRef = useRef("");
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) return;
    if (autoSnapBoardRef.current !== activeBoardId) {
      autoSnapBoardRef.current = activeBoardId;
      autoSnapKeyRef.current = boardStateKey({ nodes: serverNodes, edges });
      void api
        .createSnapshot({
          boardId: activeBoardId,
          name: "自动快照",
          kind: "auto",
          minIntervalMinutes: 60,
        })
        .catch(() => undefined);
    }
    const timer = window.setInterval(() => {
      const last = lastStateRef.current;
      if (!last || last.boardId !== activeBoardId) return;
      if (last.key === autoSnapKeyRef.current) return;
      autoSnapKeyRef.current = last.key;
      void api
        .createSnapshot({
          boardId: activeBoardId,
          name: "自动快照",
          kind: "auto",
          minIntervalMinutes: 5,
        })
        .then(() =>
          queryClient.invalidateQueries({
            queryKey: ["snapshots", activeBoardId],
          }),
        )
        .catch(() => undefined);
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending]);

}
