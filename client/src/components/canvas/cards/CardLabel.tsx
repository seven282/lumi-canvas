// Card title label （卡片标题 + 颜色标记色点， v1.2.5 split from
// NodeCard): the name above the card's top-left corner, with the
// colour-mark dot so batch colour marks read at a glance.
import { clamp } from "../../../lib/primitives";
import { KIND_META } from "../../../lib/kind-meta";
import { colorOf } from "../../../lib/node-utils";
import { colorMarkLabel } from "../../../lib/batch-edit";
import { cardStatusOf } from "../../../lib/card-status";
import { DUE_STATE_COLORS, dueLabel, dueState } from "../../../lib/card-due";
import type { CanvasNode } from "../../../lib/types";

export function CardLabel(props: {
  node: CanvasNode;
  primary: boolean;
  viewportK: number;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const fontSize = Math.min(30, 12 / props.viewportK);
  return (
    <div
      aria-hidden="true"
      title={`颜色标记：${colorMarkLabel(node.color)}`}
      className={`pointer-events-none absolute bottom-full left-0 flex max-w-full items-center truncate ${
        props.primary
          ? "font-semibold text-[var(--text)]"
          : "font-medium text-[var(--dim)]"
      }`}
      style={{
        fontSize,
        marginBottom: 6 / clamp(props.viewportK, 0.35, 2.5),
        gap: 5 / clamp(props.viewportK, 0.35, 2.5),
      }}
    >
      <span
        className="shrink-0 rounded-full"
        style={{
          width: fontSize * 0.62,
          height: fontSize * 0.62,
          background: colorOf(node),
        }}
      />
      <span
        className="flex shrink-0 items-center"
        style={{ transform: `scale(${fontSize / 12})` }}
      >
        {meta.icon}
      </span>
      <span className="truncate" title={node.title || meta.label} data-i18n-ignore={node.title ? true : undefined}>{node.title || meta.label}</span>
      {cardStatusOf(node.data) && (
        <span
          className="shrink-0 rounded-full px-1.5 font-semibold text-[var(--on-solid)]"
          style={{
            background: cardStatusOf(node.data)?.color,
            fontSize: Math.max(9, fontSize * 0.82),
            lineHeight: 1.5,
          }}
        >
          {cardStatusOf(node.data)?.label}
        </span>
      )}
      {dueLabel(node.data) && node.data.status !== "done" && (
        <span
          className="shrink-0 rounded-full px-1.5 font-semibold text-[var(--on-solid)]"
          style={{
            background:
              dueState(node.data) === "none"
                ? "var(--status-todo)"
                : DUE_STATE_COLORS[dueState(node.data) as keyof typeof DUE_STATE_COLORS],
            fontSize: Math.max(9, fontSize * 0.82),
            lineHeight: 1.5,
          }}
        >
          {dueLabel(node.data)}
        </span>
      )}
    </div>
  );
}
