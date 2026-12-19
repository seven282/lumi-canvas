// Prompt favourites + history + preset comparison （提示词收藏 /
// 模型参数对比， v1.2.8 split from AiPanels): favourites are
// starred instructions kept apart from history; comparison puts
// two saved parameter presets side by side with differences
// highlighted before either is applied.
import { useState } from "react";
import { Star } from "lucide-react";
import { Chip } from "../ui";
import { isPromptFavorite } from "../../lib/prompt-history";
import {
  compareGenPresets,
  type GenPreset,
} from "../../lib/generation-presets";

const short = (entry: string) =>
  entry.length > 14 ? `${entry.slice(0, 14)}…` : entry;

export function PromptHistoryFavorites(props: {
  instruction: string;
  history: string[];
  favorites: string[];
  onPick: (entry: string) => void;
  onToggleFavorite: (entry: string) => void;
}) {
  const current = props.instruction.trim();
  const starred = isPromptFavorite(props.favorites, current);
  if (props.history.length === 0 && props.favorites.length === 0 && !current) {
    return null;
  }
  return (
    <div className="mt-2 space-y-1.5">
      {props.favorites.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="提示词收藏"
        >
          <span className="flex items-center gap-0.5 text-[11px] font-medium text-[var(--dim)]">
            <Star size={11} fill="#f59e0b" color="#f59e0b" /> 收藏
          </span>
          {props.favorites.slice(0, 8).map((entry) => (
            <Chip
              key={entry}
              label={short(entry)}
              ariaLabel={`用收藏提示词：${entry}`}
              pressed={current === entry}
              onClick={() => props.onPick(entry)}
            />
          ))}
        </div>
      )}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="提示词历史"
      >
        {props.history.length > 0 && (
          <span className="text-[11px] font-medium text-[var(--dim)]">历史</span>
        )}
        {props.history.slice(0, 6).map((entry) => (
          <Chip
            key={entry}
            label={short(entry)}
            ariaLabel={`用历史提示词：${entry}`}
            pressed={current === entry}
            onClick={() => props.onPick(entry)}
          />
        ))}
        {current && (
          <button
            type="button"
            aria-label={starred ? "取消收藏当前提示词" : "收藏当前提示词"}
            aria-pressed={starred}
            onClick={() => props.onToggleFavorite(current)}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${starred ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
          >
            <Star
              size={12}
              fill={starred ? "#f59e0b" : "none"}
              color={starred ? "#f59e0b" : "currentColor"}
            />
            {starred ? "已收藏" : "收藏这句"}
          </button>
        )}
      </div>
    </div>
  );
}

export function PresetCompare(props: { presets: GenPreset[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  if (props.presets.length < 2) return null;
  const chosen = picked
    .map((name) => props.presets.find((p) => p.name === name))
    .filter((p): p is GenPreset => p != null);
  const toggle = (name: string) =>
    setPicked((cur) =>
      cur.includes(name)
        ? cur.filter((n) => n !== name)
        : [...cur.slice(-1), name],
    );
  return (
    <div className="space-y-1.5">
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="模型参数对比：选两个预设"
      >
        <span className="text-[11px] font-medium text-[var(--dim)]">
          参数对比（选两个）
        </span>
        {props.presets.map((preset) => (
          <Chip
            key={preset.name}
            label={preset.name}
            ariaLabel={`${picked.includes(preset.name) ? "取消对比" : "加入对比"}参数预设：${preset.name}`}
            pressed={picked.includes(preset.name)}
            onClick={() => toggle(preset.name)}
          />
        ))}
      </div>
      {chosen.length === 2 && chosen[0] && chosen[1] && (
        <div
          aria-label={`参数对比：${chosen[0].name} 与 ${chosen[1].name}`}
          className="overflow-hidden rounded-2xl bg-[var(--surface-2)] text-xs"
        >
          <div className="grid grid-cols-[64px_1fr_1fr] gap-2 px-2.5 py-1.5 font-semibold">
            <span className="text-[var(--dim)]">参数</span>
            <span className="min-w-0 truncate">{chosen[0].name}</span>
            <span className="min-w-0 truncate">{chosen[1].name}</span>
          </div>
          {compareGenPresets(chosen[0], chosen[1]).map((row) => (
            <div
              key={row.key}
              className={`grid grid-cols-[64px_1fr_1fr] gap-2 px-2.5 py-1.5 ${row.differs ? "bg-[var(--accent-soft)] font-medium" : "text-[var(--dim)]"}`}
            >
              <span>{row.label}</span>
              <span className="min-w-0 break-words">{row.a}</span>
              <span className="min-w-0 break-words">{row.b}</span>
            </div>
          ))}
          <p className="px-2.5 py-1.5 text-[11px] text-[var(--dim)]">
            高亮行是两个配方不一样的地方，套用前先看这里。
          </p>
        </div>
      )}
    </div>
  );
}
