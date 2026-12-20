// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { MessageSquarePlus } from "lucide-react";
import { memo, type ReactElement } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { type CanvasEdge, type CanvasNode } from "../../lib/types";
import { Button } from "../ui";

// Memoised (fix 283): viewport lives in App state, so pan/zoom
// re-rendered App every frame and this subtree (inspector /
// generate / AI panels) re-rendered with it. chromePropsEqual
// ignores the render* callbacks, so App also passes every data
// value those closures read (nodes/edges/selection/inspector
// node+width/generating/refs/readOnly) as props below — a real
// change to any of them busts the memo, a pan frame does not.
export const RightPanels = memo(function RightPanels(props: {
  // Data the render* closures read (see above); flat props so
  // chromePropsEqual compares each by identity/value.
  activeBoardId: number | null;
  edges: CanvasEdge[];
  generatingId: number | null;
  inspectorFocus: { nodeId: number; section: "frames" | "anim"; nonce: number } | null;
  inspectorNode: CanvasNode | null;
  inspectorWidth: number;
  nodes: CanvasNode[];
  readOnly: boolean;
  selectedIds: number[];
  selectedImageRefs: CanvasNode[];
  addCommentFor: (target: CanvasNode) => Promise<void>;
  aiPresence: { mounted: boolean; leaving: boolean; };
  generatePresence: { mounted: boolean; leaving: boolean; };
  inspectorPresence: { mounted: boolean; leaving: boolean; };
  readOnlyManual: boolean;
  renderAiChat: () => ReactElement;
  renderGeneratePanel: () => ReactElement | null;
  renderInspector: () => ReactElement | null;
  selected: CanvasNode | null;
}) {
  const {
    addCommentFor, aiPresence, generatePresence, inspectorPresence, readOnlyManual,
    renderAiChat, renderGeneratePanel, renderInspector, selected,
  } = props;
  return (
    <>
        {/* On-demand right panels: 属性 / 生成 / AI — each appears
            only when its function is picked, never on selection.
            The sync-conflict banner lives in CanvasBanners' stack
            (review 149), not at its own absolute anchor here. */}
        {inspectorPresence.mounted && renderInspector()}
        {generatePresence.mounted && renderGeneratePanel()}
        {aiPresence.mounted && renderAiChat()}

        {readOnlyManual && selected && (
          <Button
            aria-label={`给选中卡「${selected.title || "未命名"}」加批注评论`}
            onClick={() => void addCommentFor(selected)}
            variant="glass" size="sm" className="absolute -ml-18 gap-1.5 px-4 py-2 text-label"
          >
            <MessageSquarePlus size={15} className="text-accent" /> 给这张卡加批注
          </Button>
        )}
    </>
  );
}, chromePropsEqual);
