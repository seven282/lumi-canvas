// Presentation mode （演示模式; extracted from App in v1.3.0 hooks archiving): shots in timeline order first, then the
// rest in reading order; chrome hides while presenting.
import { presentationOrder, presentationStep } from "../lib/presentation";
import { sortedShots } from "../lib/node-utils";
import type { CanvasNode } from "../lib/types";

import type { ShowNotice, SetBoolState, NodeFn, Setter, VoidFn } from "../lib/app-shared";

export function usePresentation(props: {
  nodes: CanvasNode[];
  selectedId: number | null;
  presentIndex: number;
  setPresenting: SetBoolState;
  setPresentIndex: Setter<number>;
  setSelectedId: (id: number | null) => void;
  focusNode: NodeFn;
  closeMenus: VoidFn;
  closePanels: VoidFn;
  showNotice: ShowNotice;
}) {
  const presentOrder = presentationOrder(props.nodes, sortedShots(props.nodes));
  const presentAt = (index: number) => {
    const node = presentOrder[index];
    if (!node) return;
    props.setPresentIndex(index);
    // No selection while presenting: the card top bar stays hidden.
    props.setSelectedId(null);
    props.focusNode(node);
  };
  const startPresentation = () => {
    if (presentOrder.length === 0) {
      props.showNotice("画布上还没有可演示的卡片，先加几张卡");
      return;
    }
    props.closeMenus();
    props.closePanels();
    props.setPresenting(true);
    const selectedIndex = presentOrder.findIndex((n) => n.id === props.selectedId,);
    presentAt(selectedIndex >= 0 ? selectedIndex : 0);
  };
  const stepPresentation = (delta: number) => {
    const next = presentationStep(props.presentIndex, delta, presentOrder.length,);
    if (next >= 0) presentAt(next);
  };
  return { presentOrder, startPresentation, stepPresentation };
}
