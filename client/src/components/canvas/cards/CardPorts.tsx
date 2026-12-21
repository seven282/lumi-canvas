// Connection ports （连线端口， v1.2.5 split from NodeCard): hidden
// until hover / selection / connecting, so an invisible control
// never sits on the canvas edge.
import { KIND_META } from "../../../lib/kind-meta";
import { colorOf } from "../../../lib/node-utils";
import type { CanvasNode } from "../../../lib/types";
import { Pressable } from "../../ui/Button";

export function CardPorts(props: {
  node: CanvasNode;
  hovered: boolean;
  selected: boolean;
  connectSource: boolean;
  connectTarget: boolean;
  viewportK: number;
  onConnect: () => void;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  // Review11: transparent hit layer counter-scaled so the port
  // stays >=44 screen px at any zoom (visual dot unchanged).
  const hit = Math.min(120, Math.max(14, 44 / props.viewportK));
  return (
    <>
      <span
        aria-hidden="true"
        className={`port ${props.connectTarget ? "port-target port-visible" : ""} ${props.selected ? "port-visible" : ""} absolute top-1/2 z-raised h-3 w-3 rounded-full border-2 bg-surface`}
        style={{
          left: 0,
          borderColor: props.connectTarget ? "var(--accent)" : colorOf(node),
          transform: `translate(-50%, -50%) scale(${props.connectTarget ? 1.5 : 1})`,
        }}
      />
      {props.hovered || props.selected || props.connectSource ? (
        <Pressable
          aria-label={`从「${node.title || meta.label}」拉出连线`}
          title="拉出连线"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={props.onConnect}
          className="port no-press port-visible absolute top-1/2 z-raised flex items-center justify-center rounded-full bg-transparent"
          style={{
            right: 0, width: hit, height: hit, minHeight: 0,
            transform: "translate(50%, -50%)",
          }}
        >
          <span
            aria-hidden="true"
            className="block h-3.5 w-3.5 rounded-full border-2 bg-surface"
            style={{
              borderColor: props.connectSource ? "var(--accent)" : colorOf(node),
              transform: `scale(${props.connectSource ? 1.4 : 1})`,
            }}
          />
        </Pressable>
      ) : (
        <span
          aria-hidden="true"
          className="port absolute top-1/2 z-raised h-3.5 w-3.5 rounded-full border-2 bg-surface"
          style={{
            right: 0,
            borderColor: colorOf(node),
            transform: "translate(50%, -50%)",
          }}
        />
      )}
    </>
  );
}
