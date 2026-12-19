// Canvas minimap: card blocks + viewport frame, click/drag to jump.
import { colorOf, isHidden } from "../../lib/node-utils";
import type { CanvasNode, Viewport } from "../../lib/types";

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
  const { viewport: v, nodes } = props;
  const viewW = props.canvasW / v.k;
  const viewH = props.canvasH / v.k;
  const viewX = -v.x / v.k;
  const viewY = -v.y / v.k;
  const pad = 80;
  const minX = Math.min(viewX, ...nodes.map((n) => n.x)) - pad;
  const minY = Math.min(viewY, ...nodes.map((n) => n.y)) - pad;
  const maxX = Math.max(viewX + viewW, ...nodes.map((n) => n.x + n.w)) + pad;
  const maxY = Math.max(viewY + viewH, ...nodes.map((n) => n.y + n.h)) + pad;
  const scale = Math.min(W / (maxX - minX), H / (maxY - minY));
  const ox = (W - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (H - (maxY - minY) * scale) / 2 - minY * scale;
  return (
    <div className="glass-panel absolute bottom-safe-offset-14 left-3 z-30 rounded-xl p-1 opacity-90 transition-opacity hover:opacity-100 sm:bottom-[60px] sm:left-4 sm:opacity-70">
      <button
        type="button"
        aria-label="小地图：点击或拖动跳转到画布位置"
        title="小地图：点击或拖动跳转"
        className="no-press relative block cursor-pointer overflow-hidden rounded-lg bg-[var(--surface-2)]"
        style={{ width: W, height: H, touchAction: "none" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          props.onJump(
            (e.clientX - rect.left - ox) / scale,
            (e.clientY - rect.top - oy) / scale,
          );
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          props.onJump(
            (e.clientX - rect.left - ox) / scale,
            (e.clientY - rect.top - oy) / scale,
          );
        }}
      >
        {nodes.map((n) => (
          <span
            key={n.id}
            aria-hidden="true"
            className="absolute rounded-[3px]"
            style={{
              left: ox + n.x * scale,
              top: oy + n.y * scale,
              width: Math.max(4, n.w * scale),
              height: Math.max(4, n.h * scale),
              background:
                n.kind === "frame" ? "transparent" : colorOf(n),
              border:
                n.kind === "frame"
                  ? `1.5px dashed ${colorOf(n)}`
                  : undefined,
              opacity: isHidden(n)
                ? 0.18
                : n.id === props.selectedId ||
                    props.selectedIds.includes(n.id)
                  ? 1
                  : 0.55,
              boxShadow:
                n.id === props.selectedId || props.selectedIds.includes(n.id)
                  ? "0 0 0 1.5px var(--selection)"
                  : undefined,
            }}
          />
        ))}
        <span
          aria-hidden="true"
          className="absolute rounded-md border border-[var(--dim)]"
          style={{
            left: ox + viewX * scale,
            top: oy + viewY * scale,
            width: viewW * scale,
            height: viewH * scale,
          }}
        />
      </button>
    </div>
  );
}
