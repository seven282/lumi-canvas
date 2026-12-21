// Canvas minimap: card blocks + viewport frame, click/drag or
// arrow keys to jump （迷你地图点击跳转）. Geometry in lib/minimap.
// Node blocks paint on one <canvas> (item 16) — the old version
// rendered one DOM span per card (up to 5000) and re-rendered
// them every pan frame. The viewport frame stays a single DOM
// span so panning only moves that layer; the canvas redraws when
// nodes/selection/layout actually change.
import { minimapKeyJump, minimapLayout, minimapToWorld } from "../../lib/minimap";
import { colorOf, isHidden } from "../../lib/node-utils";
import { CONTENT_SHAPE_FILL } from "../../lib/tokens";
import type { CanvasNode, Viewport } from "../../lib/types";
import { useEffect, useMemo, useRef } from "react";
import { Pressable } from "../ui/Button";

export function Minimap(props: {
  nodes: CanvasNode[];
  viewport: Viewport;
  canvasW: number;
  canvasH: number;
  selectedId: number | null;
  selectedIds: number[];
  onJump: (worldX: number, worldY: number) => void;
}) {
  const W = 116;
  const H = 76;
  const { nodes } = props;
  // Scale/origin memoised on nodes; pan moves only the frame.
  const layout = useMemo(
    () => minimapLayout({
      width: W, height: H, viewport: props.viewport,
      canvasW: props.canvasW, canvasH: props.canvasH, nodes,
    }),
    [nodes, props.canvasW, props.canvasH],
  );
  const viewX = -props.viewport.x / props.viewport.k;
  const viewY = -props.viewport.y / props.viewport.k;
  const viewW = props.canvasW / props.viewport.k;
  const viewH = props.canvasH / props.viewport.k;
  const { scale, ox, oy } = layout;
  const selectedSet = useMemo(
    () => new Set(props.selectedIds),
    [props.selectedIds],
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { selectedId } = props;
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const selection =
      getComputedStyle(canvas).getPropertyValue("--selection").trim() ||
      CONTENT_SHAPE_FILL;
    for (const n of nodes) {
      const x = ox + n.x * scale;
      const y = oy + n.y * scale;
      const w = Math.max(4, n.w * scale);
      const h = Math.max(4, n.h * scale);
      const isSel = n.id === selectedId || selectedSet.has(n.id);
      ctx.globalAlpha = isHidden(n) ? 0.18 : isSel ? 1 : 0.55;
      if (n.kind === "frame") {
        ctx.strokeStyle = colorOf(n);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = colorOf(n);
        ctx.fillRect(x, y, w, h);
      }
      if (isSel) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = selection;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 0.75, y - 0.75, w + 1.5, h + 1.5);
      }
    }
    ctx.globalAlpha = 1;
  }, [nodes, selectedId, selectedSet, scale, ox, oy]);
  return (
    <div className="glass-panel absolute bottom-safe-offset-14 left-3 z-rail rounded-xl p-1 opacity-90 trans-opacity hover:opacity-100 sm:bottom-15 sm:left-4 sm:opacity-70">
      <Pressable
        aria-label="小地图：点击或拖动跳转到画布位置，方向键步进"
        title="小地图"
        className="no-press relative block cursor-pointer overflow-hidden rounded-lg bg-surface-2"
        style={{ width: W, height: H, touchAction: "none" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          const w = minimapToWorld(layout, e.clientX - rect.left, e.clientY - rect.top);
          props.onJump(w.x, w.y);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const w = minimapToWorld(layout, e.clientX - rect.left, e.clientY - rect.top);
          props.onJump(w.x, w.y);
        }}
        onKeyDown={(e) => {
          const jump = minimapKeyJump({ ...layout, viewX, viewY, viewW, viewH }, e.key);
          if (!jump) return;
          e.preventDefault();
          props.onJump(jump.x, jump.y);
        }}
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute left-0 top-0"
          style={{ width: W, height: H }}
        />
        <span
          aria-hidden="true"
          className="absolute rounded-md border border-dim"
          style={{
            left: ox + viewX * scale,
            top: oy + viewY * scale,
            width: viewW * scale,
            height: viewH * scale,
          }}
        />
      </Pressable>
    </div>
  );
}
