// @引用 picker (v1.4.4): list shown while typing @ in the AI chat
// composer — subjects/characters first, @名 shown for subjects.
import { KIND_META } from "../../lib/kind-meta";
import { ICON_SIZE } from "../../lib/tokens";
import { mentionNameOf, type MentionCandidate } from "../../lib/at-mention";
import { type CanvasNode } from "../../lib/types";
import { X } from "lucide-react";
import { EmptyState } from "../ui/Feedback";
import { IconButton, RowButton } from "../ui/Button";

export function MentionPicker(props: {
  candidates: MentionCandidate[];
  nodesById: Map<number, CanvasNode>;
  onPick: (candidate: MentionCandidate) => void;
}) {
  if (props.candidates.length === 0) {
    return (
      <div className="mt-2 px-3">
        <EmptyState inline title="没有匹配的卡，给主体填 @名后再试。" />
      </div>
    );
  }
  return (
    <div
      role="listbox"
      aria-label="@引用选择"
      className="scroll-fade-y mt-2 max-h-56 overflow-y-auto rounded-card bg-surface-2 p-1.5"
    >
      {props.candidates.map((c) => {
        const node = props.nodesById.get(c.id);
        const name = mentionNameOf(c);
        const meta = KIND_META[c.kind as keyof typeof KIND_META];
        return (
          <RowButton
            key={c.id}
            role="option"
            aria-selected={false}
            aria-label={`引用「${name}」`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => props.onPick(c)}
            size="sm" className="w-full rounded-xl px-2 py-1.5 hover:bg-surface"
          >
            {node?.thumbUrl || node?.imageUrl ? (
              <img
                src={node.thumbUrl ?? node.imageUrl ?? ""}
                alt=""
                className="h-9 w-9 shrink-0 rounded-lg object-cover" loading="lazy" decoding="async"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-dim">
                {meta?.icon}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium" title={`@${name}`} data-i18n-ignore>@{name}</span>
              <span className="ui-trunc-dim" title={`${meta?.label ?? ""}${c.alias && c.title ? ` · ${c.title}` : ""}${c.kind === "subject" ? " · 带主图+辅助图" : ""}`}>
                {meta?.label}
                {c.alias && c.title ? ` · ${c.title}` : ""}
                {c.kind === "subject" ? " · 带主图+辅助图" : ""}
              </span>
            </span>
          </RowButton>
        );
      })}
    </div>
  );
}

/** Chips for @-mentioned cards, removable before send. */
export function MentionChips(props: {
  mentioned: CanvasNode[];
  excludeIds: number[];
  onRemove: (id: number) => void;
}) {
  return (
    <>
      {props.mentioned
        .filter((n) => !props.excludeIds.includes(n.id))
        .map((n) => (
          <span key={`m-${n.id}`} className="flex min-w-0 items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-2.5 pr-1">
            <span className="max-w-35 truncate text-label font-medium text-accent" title={`@${(n.data.alias ?? "").trim() || n.title || KIND_META[n.kind].label}`} data-i18n-ignore={(n.data.alias ?? "").trim() || n.title ? true : undefined}>
              @{(n.data.alias ?? "").trim() || n.title || KIND_META[n.kind].label}
            </span>
            <IconButton
              aria-label={`去掉 @引用「${n.title || "未命名"}」`}
              onClick={() => props.onRemove(n.id)}
              size={24} className="shrink-0 justify-center min-h-0 hover:bg-border"
            >
              <X size={ICON_SIZE.xs} />
            </IconButton>
          </span>
        ))}
    </>
  );
}
