// Inline-SVG rendering of card shape bodies and added overlay layers
// (curved text, shape layers). Canvas graphics, not UI icons.
import { clamp } from "../../lib/primitives";
import { fontPresetOf, shapeStyleOf, type OverlayLayer } from "../../lib/card-layers";
import { strokeColorFor } from "../../lib/text-style";
import type { CanvasNode } from "../../lib/types";

/** Curved overlay text as SVG textPath (bend -100..100). */
export function CurvedTextSvg(props: { layer: OverlayLayer; fontPx: number; widthPx: number }) {
  const l = props.layer;
  const w = Math.max(80, props.widthPx);
  const bend = clamp(l.curve, -100, 100) / 100;
  const lift = Math.abs(bend) * w * 0.28;
  const h = props.fontPx * 1.6 + lift;
  const midY = bend > 0 ? props.fontPx * 0.9 : h - props.fontPx * 0.5;
  const endY = bend > 0 ? midY + lift : midY - lift;
  const id = `curve-${l.id.replace(/[^a-zA-Z0-9-]/g, "")}`;
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${w} ${h}`} className="block" style={{ width: w, height: h, overflow: "visible" }}>
      <defs><path id={id} d={`M 0 ${endY} Q ${w / 2} ${midY - (bend > 0 ? lift : -lift)} ${w} ${endY}`} fill="none" /></defs>
      <text
        fontSize={props.fontPx}
        fontWeight={l.bold ? 700 : 400}
        fontFamily={fontPresetOf(l.font).family}
        fill={l.color}
        stroke={l.strokeTextWidth > 0 ? (l.strokeTextColor || strokeColorFor(l.color)) : l.textStroke ? strokeColorFor(l.color) : "none"}
        strokeWidth={l.strokeTextWidth > 0 ? l.strokeTextWidth : l.textStroke ? Math.max(1, props.fontPx / 9) : 0}
        paintOrder="stroke"
      >
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{l.text.replace(/\n/g, " ")}</textPath>
      </text>
    </svg>
  );
}

/** One added shape layer as inline SVG, sized in card px. */
export function OverlayShapeSvg(props: { layer: OverlayLayer; wPx: number; hPx: number }) {
  const l = props.layer;
  const w = Math.max(8, props.wPx);
  const h = Math.max(8, props.hPx);
  const pad = Math.max(2, l.strokeWidth);
  const fill = l.fill || "none";
  const stroke = l.strokeColor || "none";
  const common = {
    fill, stroke, strokeWidth: l.strokeWidth,
    strokeLinejoin: "round" as const, strokeLinecap: "round" as const,
  };
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block h-full w-full">
      {l.shapeType === "ellipse" ? (
        <ellipse cx={w / 2} cy={h / 2} rx={Math.max(1, w / 2 - pad)} ry={Math.max(1, h / 2 - pad)} {...common} />
      ) : l.shapeType === "triangle" ? (
        <polygon points={`${w / 2},${pad} ${w - pad},${h - pad} ${pad},${h - pad}`} {...common} />
      ) : l.shapeType === "diamond" ? (
        <polygon points={`${w / 2},${pad} ${w - pad},${h / 2} ${w / 2},${h - pad} ${pad},${h / 2}`} {...common} />
      ) : l.shapeType === "line" ? (
        <line x1={pad} y1={h / 2} x2={w - pad} y2={h / 2} stroke={stroke === "none" ? fill : stroke} strokeWidth={Math.max(2, l.strokeWidth)} strokeLinecap="round" />
      ) : l.shapeType === "arrow" ? (
        <>
          <line x1={pad} y1={h / 2} x2={w - pad - 10} y2={h / 2} stroke={stroke === "none" ? fill : stroke} strokeWidth={Math.max(2, l.strokeWidth)} strokeLinecap="round" />
          <polygon points={`${w - pad},${h / 2} ${w - pad - 14},${h / 2 - 7} ${w - pad - 14},${h / 2 + 7}`} fill={stroke === "none" ? fill : stroke} />
        </>
      ) : (
        <rect x={pad / 2} y={pad / 2} width={Math.max(1, w - pad)} height={Math.max(1, h - pad)} rx={Math.min(14, w / 2, h / 2)} {...common} />
      )}
    </svg>
  );
}

/** Shape body as inline SVG (rect/ellipse/triangle/diamond/line/arrow).
 *  mode splits fill （图形 layer) from outline （描边 layer). */
export function ShapeSvg(props: { node: CanvasNode; mode?: "both" | "fill" | "stroke"; opacity?: number }) {
  const st = shapeStyleOf(props.node.data);
  const mode = props.mode ?? "both";
  const w = Math.max(10, props.node.w);
  const h = Math.max(10, props.node.h);
  const pad = Math.max(2, st.strokeWidth);
  const fill = mode === "stroke" ? "none" : st.fill || "none";
  const stroke = mode === "fill" ? "none" : st.stroke || "none";
  const common = {
    fill,
    stroke,
    strokeWidth: st.strokeWidth,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
      style={{ opacity: props.opacity ?? st.opacity }}
    >
      {st.shapeType === "ellipse" ? (
        <ellipse cx={w / 2} cy={h / 2} rx={Math.max(1, w / 2 - pad)} ry={Math.max(1, h / 2 - pad)} {...common} />
      ) : st.shapeType === "triangle" ? (
        <polygon points={`${w / 2},${pad} ${w - pad},${h - pad} ${pad},${h - pad}`} {...common} />
      ) : st.shapeType === "diamond" ? (
        <polygon points={`${w / 2},${pad} ${w - pad},${h / 2} ${w / 2},${h - pad} ${pad},${h / 2}`} {...common} />
      ) : mode === "fill" && (st.shapeType === "line" || st.shapeType === "arrow") ? null
      : st.shapeType === "line" ? (
        <line x1={pad} y1={h / 2} x2={w - pad} y2={h / 2} stroke={stroke === "none" ? fill : stroke} strokeWidth={Math.max(2, st.strokeWidth)} strokeLinecap="round" />
      ) : st.shapeType === "arrow" ? (
        <>
          <defs>
            <marker id={`shape-arrow-${props.node.id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={stroke === "none" ? fill : stroke} />
            </marker>
          </defs>
          <line x1={pad} y1={h / 2} x2={w - pad} y2={h / 2} stroke={stroke === "none" ? fill : stroke} strokeWidth={Math.max(2, st.strokeWidth)} strokeLinecap="round" markerEnd={`url(#shape-arrow-${props.node.id})`} />
        </>
      ) : (
        <rect x={pad / 2} y={pad / 2} width={Math.max(1, w - pad)} height={Math.max(1, h - pad)} rx={Math.min(st.radius, w / 2, h / 2)} {...common} />
      )}
    </svg>
  );
}
