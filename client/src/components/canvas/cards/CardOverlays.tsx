import { type OverlayLayer, blendCss, fontPresetOf, type CardLayer, type BuiltinLayerState } from "../../../lib/card-layers";
import { clamp } from "../../../lib/primitives";
import { colorOf } from "../../../lib/node-utils";
import { CONTENT_BLACK, CONTENT_BRAND } from "../../../lib/tokens";
import { hexToRgba, strokeColorFor, TEXT_LINE_HEIGHT, textStrokeShadow } from "../../../lib/text-style";
import { type NodeCardProps } from "../NodeCard";
import { OverlayShapeSvg, CurvedTextSvg } from "../OverlaySvg";
import { type PointerEvent as ReactPointerEvent, type CSSProperties, type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../../lib/types";

export function CardOverlays(input: {
  cardLayers: CardLayer[];
  isFrame: boolean;
  isShape: boolean;
  layerLocked: boolean;
  node: CanvasNode;
  overlayDrag: { id: string; x: number; y: number; w: number; h: number; } | null;
  overlayDragRef: RefObject<{ id: string; mode: "move" | "resize"; startX: number; startY: number; orig: OverlayLayer; } | null>;
  props: NodeCardProps;
  setOverlayDrag: Dispatch<SetStateAction<{ id: string; x: number; y: number; w: number; h: number; } | null>>;
  strokeLayer: CardLayer | undefined;
  strokeState: BuiltinLayerState;
  zOf: (id: string) => number;
}) {
  const { cardLayers, isFrame, isShape, layerLocked, node, overlayDrag, overlayDragRef, props, setOverlayDrag, strokeLayer, strokeState, zOf } = input;
  return (
    <>
        {/* Added text/shape layers: independent overlays, drag to
            move on the card, double-click opens the layer panel. */}
        {cardLayers
          .filter((l) => l.overlay && !l.hidden)
          .map((layer) => {
            const ov = layer.overlay as OverlayLayer;
            const drag = overlayDrag?.id === ov.id ? overlayDrag : null;
            const x = drag ? drag.x : ov.x;
            const y = drag ? drag.y : ov.y;
            const w = drag ? drag.w : ov.w;
            const h = drag ? drag.h : ov.h;
            const active = props.primary && props.activeLayerId === ov.id;
            const fontPx = Math.max(10, ov.size * node.w);
            const startDrag = (
              e: ReactPointerEvent<HTMLDivElement | HTMLSpanElement>,
              mode: "move" | "resize",
            ) => {
              if (props.readOnly || ov.locked || !props.primary) return;
              e.stopPropagation();
              props.onSelectLayer(ov.id, false);
              overlayDragRef.current = {
                id: ov.id, mode, startX: e.clientX, startY: e.clientY, orig: ov,
              };
              setOverlayDrag({ id: ov.id, x: ov.x, y: ov.y, w: ov.w, h: ov.h });
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            };
            return (
              <div
                key={ov.id}
                role="button"
                aria-label={`图层「${ov.name}」${ov.locked ? "，已锁定" : "，拖动移动，双击打开图层面板"}`}
                tabIndex={props.primary && !ov.locked ? 0 : -1}
                className="absolute select-none"
                style={{
                  left: `${x * 100}%`,
                  top: `${y * 100}%`,
                  transform: "translate(-50%, -50%)",
                  zIndex: zOf(ov.id),
                  opacity: ov.opacity,
                  pointerEvents:
                    props.primary && !props.readOnly && !ov.locked ? "auto" : "none",
                  cursor: "move",
                  touchAction: "none",
                  mixBlendMode: blendCss(ov.blend) as CSSProperties["mixBlendMode"],
                  filter: ov.shadow > 0 ? `drop-shadow(0 ${Math.round(ov.shadow / 3)}px ${ov.shadow}px ${hexToRgba(ov.shadowColor || CONTENT_BLACK, 0.45)})` : undefined,
                  boxShadow: active ? "0 0 0 1.5px var(--selection)" : undefined,
                  borderRadius: ov.type === "text" ? fontPx * 0.32 : 4,
                  ...(ov.type === "text"
                    ? {
                        maxWidth: `${ov.w * 100}%`,
                        padding: ov.bg
                          ? `${fontPx * 0.28}px ${fontPx * 0.45}px`
                          : "2px 4px",
                        background: ov.bg
                          ? hexToRgba(ov.bg, ov.bg === CONTENT_BRAND ? 0.92 : 0.55)
                          : "transparent",
                        color: ov.color,
                        fontSize: fontPx,
                        fontFamily: fontPresetOf(ov.font).family,
                        WebkitTextStroke: ov.strokeTextWidth > 0 ? `${ov.strokeTextWidth}px ${ov.strokeTextColor || strokeColorFor(ov.color)}` : undefined,
                        fontWeight: ov.bold ? 700 : 400,
                        lineHeight: TEXT_LINE_HEIGHT,
                        textAlign: ov.align,
                        whiteSpace: "pre-wrap" as const,
                        wordBreak: "break-word" as const,
                        textShadow: ov.textStroke
                          ? textStrokeShadow(ov.color, fontPx)
                          : undefined,
                      }
                    : { width: `${w * 100}%`, height: `${h * 100}%` }),
                }}
                onPointerDown={(e) => startDrag(e, "move")}
                onPointerMove={(e) => {
                  const d = overlayDragRef.current;
                  if (!d || d.id !== ov.id) return;
                  const dx = (e.clientX - d.startX) / props.viewportK / node.w;
                  const dy = (e.clientY - d.startY) / props.viewportK / node.h;
                  setOverlayDrag(
                    d.mode === "move"
                      ? {
                          id: ov.id,
                          x: clamp(d.orig.x + dx, -0.1, 1.1),
                          y: clamp(d.orig.y + dy, -0.1, 1.1),
                          w: d.orig.w, h: d.orig.h,
                        }
                      : {
                          id: ov.id, x: d.orig.x, y: d.orig.y,
                          w: clamp(d.orig.w + dx * 2, 0.05, 1.2),
                          h: clamp(d.orig.h + dy * 2, 0.03, 1.2),
                        },
                  );
                }}
                onPointerUp={() => {
                  const d = overlayDragRef.current;
                  overlayDragRef.current = null;
                  if (d && d.id === ov.id && overlayDrag) {
                    props.onMoveOverlay(
                      ov.id, overlayDrag.x, overlayDrag.y,
                      overlayDrag.w, overlayDrag.h,
                    );
                  }
                  setOverlayDrag(null);
                }}
                onPointerCancel={() => {
                  overlayDragRef.current = null;
                  setOverlayDrag(null);
                }}
                onDoubleClick={(e) => {
                  if (!props.primary) return;
                  e.stopPropagation();
                  props.onSelectLayer(ov.id, true);
                }}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 0.05 : 0.01;
                  const moves: Record<string, [number, number]> = {
                    ArrowLeft: [-step, 0], ArrowRight: [step, 0],
                    ArrowUp: [0, -step], ArrowDown: [0, step],
                  };
                  const move = moves[e.key];
                  if (!move || ov.locked) return;
                  e.preventDefault();
                  e.stopPropagation();
                  props.onMoveOverlay(
                    ov.id,
                    clamp(ov.x + move[0], -0.1, 1.1),
                    clamp(ov.y + move[1], -0.1, 1.1),
                    ov.w, ov.h,
                  );
                }}
              >
                {ov.type === "shape" ? (
                  <OverlayShapeSvg layer={ov} wPx={w * node.w} hPx={h * node.h} />
                ) : ov.curve ? (
                  <CurvedTextSvg layer={ov} fontPx={fontPx} widthPx={Math.max(90, ov.w * node.w)} />
                ) : (
                  ov.text || "输入文字"
                )}
                {active && ov.type === "shape" && !ov.locked && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-on-solid bg-selection"
                    onPointerDown={(e) => startDrag(e, "resize")}
                  />
                )}
              </div>
            );
          })}
        {/* Stroke layer: card border as its own layer (shape cards
            draw theirs in the SVG above, text cards have none). */}
        {!isShape && strokeLayer && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              borderRadius: "inherit",
              zIndex: zOf("stroke"),
              opacity: strokeLayer.opacity,
              visibility: strokeLayer.hidden ? "hidden" : "visible",
              border: `${strokeState.width ?? (isFrame ? 1.6 : 1)}px ${isFrame ? "dashed" : "solid"} ${
                strokeState.color || (isFrame ? colorOf(node) : "var(--border)")
              }`,
            }}
          />
        )}

        {!props.readOnly && props.primary && props.selectionCount <= 1 && !layerLocked && (
          <div
            role="button"
            tabIndex={0}
            aria-label="调整卡片大小：拖动，或用方向键（Shift 加速）"
            onPointerDown={props.onResizePointerDown}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 40 : 8;
              const d = { ArrowRight: [step, 0], ArrowLeft: [-step, 0], ArrowDown: [0, step], ArrowUp: [0, -step] }[e.key];
              if (!d) return;
              e.preventDefault();
              e.stopPropagation();
              props.onResizeBy(d[0] ?? 0, d[1] ?? 0);
            }}
            className="absolute bottom-0 right-0 z-raised flex cursor-nwse-resize items-end justify-end p-1.5 text-dim"
            style={{
              width: Math.min(120, Math.max(28, 44 / props.viewportK)),
              height: Math.min(120, Math.max(28, 44 / props.viewportK)),
            }}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M11 1 L1 11 M11 6 L6 11" stroke="currentColor" strokeWidth="1.6" fill="none" />
            </svg>
          </div>
        )}
    </>
  );
}
