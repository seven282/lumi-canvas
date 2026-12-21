// Pan-settle viewport sync: thin effect shell over
import { api } from "../api";
import { fetchViewportSlice, mergeViewportSlice, nextViewportSeed, shouldFetchViewport, visibleWorldRect, type ViewportSeed } from "../lib/viewport-merge";
import type { BoardData, Viewport } from "../lib/types";
import { useEffect, useRef } from "react";
import type { QueryClient } from "@tanstack/react-query";


export function useViewportSync(props: {
  activeBoardId: number | null;
  boardLoaded: boolean;
  boardRev: number;
  boardTruncated: boolean;
  canvasSize: { w: number; h: number };
  hasOverrides: boolean;
  isOnline: boolean;
  mutating: number;
  panning: boolean;
  queryClient: QueryClient;
  queuedEdits: number;
  viewport: Viewport;
}) {
  const {
    activeBoardId, boardLoaded, boardRev, boardTruncated, canvasSize, hasOverrides, isOnline,
    mutating, panning, queryClient, queuedEdits, viewport,
  } = props;
  const lastRef = useRef<ViewportSeed>({ boardId: null, rect: null, seededRev: null });
  const boardRef = useRef(activeBoardId);
  boardRef.current = activeBoardId;
  useEffect(() => {
    // 473: seed from the whole-board load instead of re-fetching its slice.
    if (activeBoardId != null && boardLoaded)
      lastRef.current = nextViewportSeed(lastRef.current, {
        boardId: activeBoardId, boardRev, wholeBoard: !boardTruncated,
        expandedRect: visibleWorldRect(viewport, canvasSize),
      });
    const visibleRect = visibleWorldRect(viewport, canvasSize, 0);
    if (
      !shouldFetchViewport({
        boardId: activeBoardId,
        lastBoardId: lastRef.current.boardId,
        lastRect: lastRef.current.rect,
        visibleRect,
        panning,
        mutating,
        online: isOnline,
        boardLoaded,
        queuedEdits,
        hasOverrides,
      })
    ) {
      return;
    }
    const boardId = activeBoardId as number;
    const rect = visibleWorldRect(viewport, canvasSize);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { slice, complete } = await fetchViewportSlice(
            (offset, excludeEdgeIds) =>
              api.getBoardViewport({ boardId, ...rect, limit: 500, offset, excludeEdgeIds }),
            500,
          );
          if (boardRef.current !== boardId) return;
          lastRef.current = { boardId, rect, seededRev: null };
          queryClient.setQueryData<BoardData>(["board", boardId], (old) =>
            old ? mergeViewportSlice(old, slice, rect, complete) : old,
          );
        } catch {
          /* background sync: next pan retries (see header) */
        }
      })();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [
    activeBoardId, boardLoaded, boardRev, boardTruncated, canvasSize, hasOverrides, isOnline,
    mutating, panning, queryClient, queuedEdits, viewport,
  ]);
}
