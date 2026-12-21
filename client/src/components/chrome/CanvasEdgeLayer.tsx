// Canvas edge layer (v1.3.9 review split): edge paths, relation
// labels and the "+" insert menu, split verbatim out of
// CanvasWorld.tsx so every source file stays under the 700-line cap.
import { memo } from "react";
import { makeChromePropsEqual } from "../../lib/memo-chrome";
import { clamp } from "../../lib/primitives";
import { KIND_META } from "../../lib/kind-meta";
import { edgeDisplayLabel } from "../../lib/node-utils";
import { type Kind } from "../../lib/types";
import { CANVAS_Z, ICON_SIZE } from "../../lib/tokens";
import { MenuItem } from "../ui/Menu";
import { IconButton, ToggleChip } from "../ui/Button";
import { Plus } from "lucide-react";
import type { CanvasWorldProps } from "./canvas-world-props";

export const CanvasEdgeLayer = memo(function CanvasEdgeLayer(props: CanvasWorldProps) {
  const {
    connectPreview, edgeInsertId, edgePath, freshEdgeId, handToolRef, insertOnEdge, nodeById, readOnly, screenToWorld, selectedEdgeId, selectedId, setContextMenu, setEdgeInsertId, setSelectedEdgeId, setSelectedId, spaceDownRef, viewport, visibleEdges,
  } = props;
  return (
    <>
  {/* Edges */}
  <svg
    className="pointer-events-none absolute left-0 top-0 overflow-visible"
    width={1}
    height={1}
    aria-hidden="true"
  >
    <defs>
      <marker
        id="edge-arrow"
        viewBox="0 0 10 10"
        refX="8"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--edge)" />
      </marker>
    </defs>
    {visibleEdges.map((edge) => {
      const g = edgePath(edge);
      if (!g) return null;
      const isSel = edge.id === selectedEdgeId;
      return (
        <g key={edge.id}>
          <path
            d={g.d}
            fill="none"
            stroke="transparent"
            strokeWidth={18 / viewport.k}
            className="pointer-events-auto cursor-pointer"
            onPointerDown={(e) => {
              if (
                handToolRef.current ||
                spaceDownRef.current ||
                e.button === 1
              )
                return; // bubble to canvas: pan, don't select
              e.stopPropagation();
              setSelectedEdgeId(edge.id);
              setSelectedId(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (readOnly) {
                setSelectedEdgeId(edge.id);
                setSelectedId(null);
                return;
              }
              const w = screenToWorld(e.clientX, e.clientY);
              setSelectedEdgeId(edge.id);
              setSelectedId(null);
              setContextMenu({
                x: e.clientX,
                y: e.clientY,
                worldX: w.x,
                worldY: w.y,
                nodeId: null,
                edgeId: edge.id,
                createOnly: false,
              });
            }}
          />
          <path
            d={g.d}
            fill="none"
            stroke={isSel ? "var(--accent)" : "var(--edge)"}
            strokeWidth={(isSel ? 2.4 : 1.6) / Math.sqrt(viewport.k)}
            strokeDasharray={isSel ? "6 6" : undefined}
            pathLength={edge.id === freshEdgeId ? 1 : undefined}
            className={
              isSel
                ? "edge-flow"
                : edge.id === freshEdgeId
                  ? "edge-draw"
                  : undefined
            }
            markerEnd="url(#edge-arrow)"
          />
        </g>
      );
    })}
    {connectPreview && (
      <g>
        <path
          d={connectPreview.d}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2 / Math.sqrt(viewport.k)}
          strokeDasharray="6 6"
          className="edge-flow"
        />
        <circle
          cx={connectPreview.x2}
          cy={connectPreview.y2}
          r={5 / viewport.k}
          fill="var(--surface)"
          stroke="var(--accent)"
          strokeWidth={2 / viewport.k}
        />
      </g>
    )}
  </svg>

  {/* Edge relation labels */}
  {visibleEdges.map((edge) => {
    const g = edgePath(edge);
    if (!g || edge.id === selectedEdgeId) return null;
    const label = edgeDisplayLabel(
      edge,
      nodeById.get(edge.fromId),
      nodeById.get(edge.toId),
    );
    if (!label) return null;
    return (
      <ToggleChip
        key={`label-${edge.id}`}
        aria-label={`连线标签：${label}，点击编辑`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          setSelectedEdgeId(edge.id);
          setSelectedId(null);
        }}
        inactive="surface" size="xs" className="absolute px-2 py-0.5 border shadow-sm whitespace-nowrap text-xs"
        style={{
          zIndex: CANVAS_Z.edge,
          left: g.midX,
          top: g.midY,
          transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
        }}
      >
        {label}
      </ToggleChip>
    );
  })}

  {/* Edge "+" insert (Jimeng): on the selected edge or an
      edge touching the selected card, a plus at the
      midpoint inserts a new card between the two ends. */}
  {!readOnly &&
    visibleEdges.map((edge) => {
      const active =
        edge.id === selectedEdgeId ||
        edge.fromId === selectedId ||
        edge.toId === selectedId;
      if (!active) return null;
      const g = edgePath(edge);
      if (!g) return null;
      const label = edgeDisplayLabel(
        edge,
        nodeById.get(edge.fromId),
        nodeById.get(edge.toId),
      );
      const counter = clamp(1 / viewport.k, 0.4, 3.5);
      return (
        <div
          key={`insert-${edge.id}`}
          className="absolute"
          style={{
            zIndex: CANVAS_Z.selection,
            left: g.midX,
            top: g.midY + (label ? 20 / viewport.k : 0),
            transform: `translate(-50%, -50%) scale(${counter})`,
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <IconButton
            aria-label="在连线中间插入新卡片"
            aria-haspopup="menu"
            aria-expanded={edgeInsertId === edge.id}
            title="在连线中间插入新卡"
            onClick={() =>
              setEdgeInsertId((cur) =>
                cur === edge.id ? null : edge.id,
              )
            }
            variant="bordered" size={24} className="min-h-0"
          >
            <Plus size={ICON_SIZE.sm} />
          </IconButton>
          {edgeInsertId === edge.id && (
            <div
              role="menu"
              aria-label="插入卡片类型"
              className="dark-menu menu-in absolute left-1/2 top-full z-panel -ml-20 mt-1.5 w-40 origin-top rounded-card p-1.5"
            >
              {(
                [
                  ["prompt", "提示词卡"],
                  ["shot", "镜头卡"],
                  ["image", "参考图卡"],
                  ["note", "便签卡"],
                ] as [Kind, string][]
              ).map(([kind, label2]) => (
                <MenuItem
                  key={kind}
                  type="button"
                  role="menuitem"
                  aria-label={`插入${label2}到连线中间`}

                  onClick={() => void insertOnEdge(edge, kind)}
                >
                  {KIND_META[kind].icon} {label2}
                </MenuItem>
              ))}
            </div>
          )}
        </div>
      );
    })}

    </>
  );
}, makeChromePropsEqual({ viewportBucket: { k: 0.05, xy: 24 } }));
