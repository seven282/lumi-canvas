// Bottom-right dock: minimap + per-shot 图生视频 dialog.
// (The multi-track editor workspace and storyboard preview
// were removed in v1.7.14; shots play on their card face.)
import { memo, useEffect, useMemo, useState } from "react";
import { makeChromePropsEqual } from "../../lib/memo-chrome";
import { sortedShots } from "../../lib/node-utils";
import type { ShowNotice, VoidFn, AnimateViewportFn, CanvasRef, ZoomStepFn } from "../../lib/app-shared";
import type { CanvasEdge, CanvasNode, Viewport, Size } from "../../lib/types";
import { Minimap } from "../panels/Minimap";
import { VideoGenDialog } from "../panels/VideoGenDialog";

export const CanvasDock = memo(function CanvasDock(props: {
  animateViewport: AnimateViewportFn;
  canvasRef: CanvasRef;
  canvasSize: Size;
  edges: CanvasEdge[];
  showNotice: ShowNotice;
  nodes: CanvasNode[];
  selectedId: number | null;
  selectedIds: number[];
  showMinimap: boolean;
  toggleMinimap: VoidFn;
  zoomStep: ZoomStepFn;
  viewport: Viewport;
  videoFocus: { shotId: number; nonce: number } | null;
  aiOpen?: boolean;
}) {
  const {
    animateViewport, canvasRef, canvasSize, edges, showNotice, nodes,
    selectedId, selectedIds, showMinimap, toggleMinimap, zoomStep,
    viewport, videoFocus,
  } = props;
  const shots = useMemo(() => sortedShots(nodes), [nodes]);
  const [showVideoGen, setShowVideoGen] = useState(false);
  useEffect(() => { if (videoFocus) setShowVideoGen(true); }, [videoFocus]);
  return (
    <>
        {showVideoGen && (
          <VideoGenDialog
            focusShotId={videoFocus?.shotId ?? null}
            shots={shots}
            nodes={nodes}
            edges={edges}
            showNotice={showNotice}
            onClose={() => setShowVideoGen(false)}
          />
        )}

        {/* Minimap */}
        {showMinimap && nodes.length > 0 && (
          <Minimap
            raised={props.aiOpen}
            nodes={nodes}
            viewport={viewport}
            canvasW={canvasSize.w}
            canvasH={canvasSize.h}
            selectedId={selectedId}
            selectedIds={selectedIds}
            onZoom={zoomStep}
            onClose={toggleMinimap}
            onJump={(wx, wy) => {
              const el = canvasRef.current;
              if (!el) return;
              animateViewport({
                k: viewport.k,
                x: el.clientWidth / 2 - wx * viewport.k,
                y: el.clientHeight / 2 - wy * viewport.k,
              });
            }}
          />
        )}
    </>
  );
}, makeChromePropsEqual());
