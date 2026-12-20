// Canvas minimap: card blocks + viewport frame, click/drag or
// arrow keys to jump （迷你地图点击跳转）. Geometry in lib/minimap.
import { minimapKeyJump, minimapLayout, minimapToWorld } from "../../lib/minimap";
import { colorOf, isHidden } from "../../lib/node-utils";
import type { CanvasNode, Viewport } from "../../lib/types";
import { Pressable } from "../ui";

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
  const layout = minimapLayout({
    width: W, height: H, viewport: props.viewport,
    canvasW: props.canvasW, canvasH: props.canvasH, nodes,
  });
  const { scale, ox, oy, viewX, viewY, viewW, viewH } = layout;
  return (
    <div className="glass-panel absolute bottom-safe-offset-14 left-3 z-30 rounded-xl p-1 opacity-90 transition-opacity hover:opacity-100 sm:bottom-[60px] sm:left-4 sm:opacity-70">
      <Pressable
        aria-label="小地图：点击或拖动跳转到画布位置，方向键步进"
        title="小地图：点击或拖动跳转，方向键步进"
        className="no-press relative block cursor-pointer overflow-hidden rounded-lg bg-[var(--surface-2)]"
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
          const jump = minimapKeyJump(layout, e.key);
          if (!jump) return;
          e.preventDefault();
          props.onJump(jump.x, jump.y);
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
      </Pressable>
    </div>
  );
}
