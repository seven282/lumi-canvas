// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { UiDesignPreview } from "../../panels/UiPreview";
import { parseDesign } from "../../../lib/ui-design-io";
import { type CSSProperties } from "react";
import { type CanvasNode } from "../../../lib/types";

export function UiCardBody(props: {
  layerVis: (id: string) => CSSProperties;
  node: CanvasNode;
}) {
  const { layerVis, node } = props;
  return (
    <>
          <div className="relative min-h-0 flex-1" style={layerVis("image")}>
            <UiDesignPreview design={parseDesign(node.data.uiDesign)} width={node.w} height={node.h} />
          </div>
    </>
  );
}
