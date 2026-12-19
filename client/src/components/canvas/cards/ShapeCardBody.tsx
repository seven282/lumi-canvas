// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ShapeStyle } from "../../../lib/core";
import { ShapeSvg } from "../OverlaySvg";
import { type CardLayer } from "../../../lib/core";
import { type CanvasNode } from "../../../lib/types";

export function ShapeCardBody(props: {
  layerMap: Map<string, CardLayer>;
  node: CanvasNode;
  shapeStyle: ShapeStyle;
  strokeLayer: any;
  zOf: (id: string) => number;
}) {
  const { layerMap, node, shapeStyle, strokeLayer, zOf } = props;
  return (
    <>
          <div className="relative h-full w-full">
            {!layerMap.get("shape")?.hidden && (
              <div aria-hidden="true" className="absolute inset-0" style={{ zIndex: zOf("shape") }}>
                <ShapeSvg node={node} mode="fill" opacity={(layerMap.get("shape")?.opacity ?? 1) * shapeStyle.opacity} />
              </div>
            )}
            {(node.data.label ?? "").trim() && shapeStyle.shapeType !== "line" && shapeStyle.shapeType !== "arrow" && (
              <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center px-4 text-center text-[15px] font-semibold" style={{ color: "var(--text)", zIndex: zOf("text"), opacity: layerMap.get("text")?.opacity ?? 1, visibility: layerMap.get("text")?.hidden ? "hidden" : "visible" }}>
                {node.data.label}
              </div>
            )}
            {!strokeLayer?.hidden && (
              <div aria-hidden="true" className="absolute inset-0" style={{ zIndex: zOf("stroke") }}>
                <ShapeSvg node={node} mode="stroke" opacity={(strokeLayer?.opacity ?? 1) * shapeStyle.opacity} />
              </div>
            )}
          </div>
    </>
  );
}
