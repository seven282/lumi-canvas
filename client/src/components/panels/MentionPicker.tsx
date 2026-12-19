// @引用 picker (v1.4.4): list shown while typing @ in the AI chat
// composer — subjects/characters first, @名 shown for subjects.
import { KIND_META } from "../../lib/kind-meta";
import { mentionNameOf, type MentionCandidate } from "../../lib/at-mention";
import { type CanvasNode } from "../../lib/types";
import { X } from "lucide-react";

export function MentionPicker(props: {
  candidates: MentionCandidate[];
  nodesById: Map<number, CanvasNode>;
  onPick: (candidate: MentionCandidate) => void;
}) {
  if (props.candidates.length === 0) {
    return (
      <p className="mt-2 px-3 text-[13px] text-[var(--dim)]">
        没有匹配的卡，给主体填 @名后再试。
      </p>
    );
  }
  return (
    <div
      role="listbox"
      aria-label="@引用选择"
      className="scroll-fade-y mt-2 max-h-56 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-1.5"
    >
      {props.candidates.map((c) => {
        const node = props.nodesById.get(c.id);
        const name = mentionNameOf(c);
        const meta = KIND_META[c.kind as keyof typeof KIND_META];
        return (
          <button
            key={c.id}
            type="button"
            role="option"
            aria-selected={false}
            aria-label={`引用「${name}」`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => props.onPick(c)}
            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-[var(--surface)]"
          >
            {node?.thumbUrl || node?.imageUrl ? (
              <img
                src={node.thumbUrl ?? node.imageUrl ?? ""}
                alt=""
                className="h-9 w-9 shrink-0 rounded-lg object-cover" loading="lazy" decoding="async"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--dim)]">
                {meta?.icon}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">@{name}</span>
              <span className="block truncate text-xs text-[var(--dim)]">
                {meta?.label}
                {c.alias && c.title ? ` · ${c.title}` : ""}
                {c.kind === "subject" ? " · 带主图+辅助图" : ""}
              </span>
            </span>
          </button>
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
          <span key={`m-${n.id}`} className="flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--accent-soft)] py-1 pl-2.5 pr-1">
            <span className="max-w-[140px] truncate text-[13px] font-medium text-[var(--accent)]">
              @{(n.data.alias ?? "").trim() || n.title || KIND_META[n.kind].label}
            </span>
            <button
              type="button"
              aria-label={`去掉 @引用「${n.title || "未命名"}」`}
              onClick={() => props.onRemove(n.id)}
              className="flex h-6 min-h-0 w-6 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--border)] hover:text-[var(--text)]"
            >
              <X size={13} />
            </button>
          </span>
        ))}
    </>
  );
}
