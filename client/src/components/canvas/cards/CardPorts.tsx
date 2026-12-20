// Connection ports （连线端口， v1.2.5 split from NodeCard): hidden
// until hover / selection / connecting, so an invisible control
// never sits on the canvas edge.
import { KIND_META } from "../../../lib/kind-meta";
import { colorOf } from "../../../lib/node-utils";
import type { CanvasNode } from "../../../lib/types";
import { Pressable } from "../../ui";

export function CardPorts(props: {
  node: CanvasNode;
  hovered: boolean;
  selected: boolean;
  connectSource: boolean;
  connectTarget: boolean;
  onConnect: () => void;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  return (
    <>
      <span
        aria-hidden="true"
        className={`port ${props.connectTarget ? "port-target port-visible" : ""} ${props.selected ? "port-visible" : ""} absolute top-1/2 z-raised h-3 w-3 rounded-full border-2 bg-[var(--surface)]`}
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
          className={`port no-press port-visible ${props.connectSource ? "port-source" : ""} absolute top-1/2 z-raised h-3.5 w-3.5 rounded-full border-2 bg-[var(--surface)]`}
          style={{
            right: 0,
            borderColor: props.connectSource ? "var(--accent)" : colorOf(node),
            transform: `translate(50%, -50%) scale(${props.connectSource ? 1.4 : 1})`,
            minHeight: 0,
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="port absolute top-1/2 z-raised h-3.5 w-3.5 rounded-full border-2 bg-[var(--surface)]"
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
