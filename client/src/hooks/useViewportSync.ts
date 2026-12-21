// Pan-settle viewport sync (v1.6.55): thin effect shell over
// lib/viewport-merge (policy lives there, behaviour-tested).
// Failures are silent: the sync poll/banner stay the visible
// channel and the next pan retries (lastRect advances only
// on success).
import { api } from "../api";
import {
  fetchViewportSlice,
  mergeViewportSlice,
  shouldFetchViewport,
  visibleWorldRect,
  type WorldRect,
} from "../lib/viewport-merge";
import type { BoardData, Viewport } from "../lib/types";
import { useEffect, useRef } from "react";
import type { QueryClient } from "@tanstack/react-query";


export function useViewportSync(props: {
  activeBoardId: number | null;
  boardLoaded: boolean;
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
    activeBoardId, boardLoaded, canvasSize, hasOverrides, isOnline,
    mutating, panning, queryClient, queuedEdits, viewport,
  } = props;
  const lastRef = useRef<{ boardId: number | null; rect: WorldRect | null }>({
    boardId: null,
    rect: null,
  });
  const boardRef = useRef(activeBoardId);
  boardRef.current = activeBoardId;
  useEffect(() => {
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
            (offset) =>
              api.getBoardViewport({
                boardId,
                ...rect,
                limit: 500,
                offset,
              }),
            500,
          );
          if (boardRef.current !== boardId) return;
          lastRef.current = { boardId, rect };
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
    activeBoardId, boardLoaded, canvasSize, hasOverrides, isOnline,
    mutating, panning, queryClient, queuedEdits, viewport,
  ]);
}
