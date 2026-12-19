// Tag cloud + smart cleanup suggestions （标签云 / 智能清理
// 建议， v1.2.8 split from AssetPanels): cloud tags size by
// card count and toggle the same tag filter as the chips did;
// cleanup rows filter the list to the cards worth a look —
// the user decides what to fix, nothing auto-deletes.
import { Sparkles, X } from "lucide-react";
import {
  tagCloudFontSize,
  type CleanupSuggestion,
  type TagCloudEntry,
} from "../../lib/asset-insights";

export function TagCloud(props: {
  entries: TagCloudEntry[];
  activeTag: string | null;
  onToggleTag: (tag: string) => void;
}) {
  if (props.entries.length === 0) return null;
  return (
    <div
      className="flex w-full flex-wrap items-baseline gap-x-2 gap-y-1 rounded-2xl bg-[var(--surface-2)] px-3 py-2"
      role="group"
      aria-label="标签云：字越大，用这个标签的卡越多"
    >
      <span className="text-[11px] font-medium text-[var(--dim)]">标签云</span>
      {props.entries.map((entry) => (
        <button
          key={entry.tag}
          type="button"
          aria-label={`只看标签 ${entry.tag}，共 ${entry.count} 张卡`}
          aria-pressed={props.activeTag === entry.tag}
          onClick={() => props.onToggleTag(entry.tag)}
          className={`rounded-full px-1.5 py-0.5 font-medium leading-tight ${props.activeTag === entry.tag ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--accent)] hover:bg-[var(--surface)]"}`}
          style={{ fontSize: tagCloudFontSize(entry.weight) }}
        >
          {entry.tag}
          <span className="ml-0.5 text-[10px] tabular-nums opacity-70">
            {entry.count}
          </span>
        </button>
      ))}
    </div>
  );
}

export function CleanupSuggestions(props: {
  suggestions: CleanupSuggestion[];
  activeKey: string | null;
  onPick: (suggestion: CleanupSuggestion | null) => void;
}) {
  if (props.suggestions.length === 0) {
    return (
      <p className="flex w-full items-center gap-1.5 text-xs text-[var(--dim)]">
        <Sparkles size={13} className="shrink-0 text-[var(--accent)]" />
        智能清理：没发现未命名、空内容或重复标题，资产很整齐。
      </p>
    );
  }
  return (
    <div className="w-full space-y-1" role="group" aria-label="智能清理建议">
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--dim)]">
        <Sparkles size={12} className="shrink-0 text-[var(--accent)]" />
        智能清理建议（点一条只看这类卡，不会自动删）
        {props.activeKey && (
          <button
            type="button"
            aria-label="清除清理筛选"
            onClick={() => props.onPick(null)}
            className="flex items-center gap-0.5 rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
          >
            <X size={11} /> 清除
          </button>
        )}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {props.suggestions.map((suggestion) => (
          <button
            key={suggestion.key}
            type="button"
            aria-label={`智能清理：${suggestion.label} ${suggestion.nodeIds.length} 张，${suggestion.hint}`}
            aria-pressed={props.activeKey === suggestion.key}
            title={suggestion.hint}
            onClick={() =>
              props.onPick(
                props.activeKey === suggestion.key ? null : suggestion,
              )
            }
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${props.activeKey === suggestion.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
          >
            {suggestion.label} {suggestion.nodeIds.length}
          </button>
        ))}
      </div>
    </div>
  );
}
