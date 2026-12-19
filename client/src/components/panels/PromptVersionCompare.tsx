// Prompt version comparison （提示词版本对比， v1.3.1 split from
// AiPanels): pick an older instruction from favourites/history and
// diff it against the current one before generating; restore the
// old wording in one tap if the edit made it worse.
import { useState } from "react";
import { GitCompareArrows } from "lucide-react";
import {
comparePromptVersions,
promptVersionCandidates,
} from "../../lib/prompt-versions";
import { AdvancedFold, Chip } from "../ui";

export function PromptVersionCompare(props: {
  instruction: string;
  history: string[];
  favorites: string[];
  onRestore: (entry: string) => void;
}) {
  const candidates = promptVersionCandidates(
    props.history,
    props.favorites,
    props.instruction,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const old = picked && candidates.includes(picked) ? picked : candidates[0];
  if (candidates.length === 0 || !props.instruction.trim()) return null;
  const diff = old ? comparePromptVersions(old, props.instruction) : null;
  return (
    <AdvancedFold label="提示词版本对比" hint="比增删">
      <div className="space-y-2" aria-label="提示词版本对比">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="选一版旧提示词对比">
          <span className="flex items-center gap-1 text-[11px] font-medium text-[var(--dim)]">
            <GitCompareArrows size={12} /> 旧版
          </span>
          {candidates.slice(0, 6).map((entry) => (
            <Chip
              key={entry}
              label={entry.length > 14 ? `${entry.slice(0, 14)}…` : entry}
              ariaLabel={`拿旧版提示词对比：${entry}`}
              pressed={old === entry}
              onClick={() => setPicked(entry)}
            />
          ))}
        </div>
        {old && diff && (
          <div className="rounded-2xl bg-[var(--surface-2)] p-2.5 text-xs leading-relaxed">
            <p className="font-medium">{diff.summary}</p>
            {diff.added.length > 0 && (
              <p className="mt-1">
                <span className="font-semibold text-[var(--success)]">＋新增</span>{" "}
                {diff.added.join("、")}
              </p>
            )}
            {diff.removed.length > 0 && (
              <p className="mt-0.5">
                <span className="font-semibold text-[var(--danger)]">－删掉</span>{" "}
                {diff.removed.join("、")}
              </p>
            )}
            <p className="mt-1 break-words text-[var(--dim)]">旧版：{old}</p>
            <button
              type="button"
              aria-label="恢复旧版提示词到输入框"
              onClick={() => props.onRestore(old)}
              className="mt-2 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--accent)]"
            >
              恢复旧版
            </button>
          </div>
        )}
      </div>
    </AdvancedFold>
  );
}
