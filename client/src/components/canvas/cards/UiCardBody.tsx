import type { LayerVisFn } from "../../../lib/app-shared";
import { UiDesignPreview } from "../../panels/UiPreview";
import { parseDesign } from "../../../lib/ui-design-io";

import type { CanvasNode } from "../../../lib/types";

export function UiCardBody(props: {
  layerVis: LayerVisFn;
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
