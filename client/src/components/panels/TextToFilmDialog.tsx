// 图文成片 (v1.4.5, researched batch 3): paste a script (or pick
// a text card already on the board) and it becomes a row of shot
// cards with dialogue + reading-time durations, appended to the
// timeline. Opened only from the timeline header.
import { Clapperboard } from "lucide-react";
import { useMemo, useState } from "react";
import type { CanvasNode } from "../../lib/types";
import {
  filmSummary,
  splitScriptToShots,
  type FilmSegment,
} from "../../lib/video-batch";
import { Chip, DialogHeader, DialogPanel, DialogShell } from "../ui";

export function TextToFilmDialog(props: {
  nodes: CanvasNode[];
  existingShots: number;
  onCreate: (segments: FilmSegment[]) => void;
  onClose: () => void;
}) {
  const [script, setScript] = useState("");
  const segments = useMemo(() => splitScriptToShots(script), [script]);
  const sources = props.nodes.filter(
    (n) =>
      (n.kind === "text" || n.kind === "note" || n.kind === "prompt") &&
      ((n.data.text ?? n.data.prompt ?? n.data.body ?? "").trim().length >= 8),
  );
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="图文成片" size="lg" scroll maxHeight="86%">
        <DialogHeader
          title={
            <>
              <Clapperboard size={17} className="text-[var(--accent)]" />
              图文成片
            </>
          }
          subtitle="文案拆成镜头，台词与时长自动对齐"
          closeLabel="关闭图文成片"
          onClose={props.onClose}
        />
        {sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-3" role="group" aria-label="从画布文本卡取文案">
            <span className="text-[11px] font-medium text-[var(--dim)]">取自画布</span>
            {sources.slice(0, 8).map((node) => (
              <Chip
                key={node.id}
                label={node.title || "文本卡"}
                pressed={false}
                ariaLabel={`用文本卡「${node.title || "文本卡"}」的文案拆镜头`}
                onClick={() =>
                  setScript(
                    (node.data.text ?? node.data.prompt ?? node.data.body ?? "").trim(),
                  )
                }
              />
            ))}
          </div>
        )}
        <label className="block pt-3 text-xs font-medium text-[var(--dim)]" htmlFor="text-to-film-script">
          文案（空行分段，每段一镜；长段按句拆）
        </label>
        <textarea
          id="text-to-film-script"
          aria-label="图文成片文案"
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={7}
          placeholder={"小鹿推开木门，探出头来。\n\n等我一下，马上就好！"}
          className="mt-1.5 w-full resize-y rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-[var(--accent)]"
        />
        <p aria-label="拆镜预览摘要" className="pt-2 text-xs text-[var(--dim)]">
          {filmSummary(segments)}
          {segments.length > 0 && props.existingShots > 0
            ? `，接在现有 ${props.existingShots} 镜之后`
            : ""}
        </p>
        {segments.length > 0 && (
          <ol aria-label="拆镜预览" className="space-y-1 pt-2">
            {segments.slice(0, 8).map((segment, i) => (
              <li
                key={i}
                className="flex items-baseline gap-2 rounded-xl bg-[var(--surface-2)] px-2.5 py-1.5 text-xs"
              >
                <span className="shrink-0 font-semibold tabular-nums text-[var(--dim)]">
                  镜 {props.existingShots + i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{segment.dialogue}</span>
                <span className="shrink-0 tabular-nums text-[var(--dim)]">
                  {segment.durationSec} 秒
                </span>
              </li>
            ))}
            {segments.length > 8 && (
              <li className="px-2.5 text-[11px] text-[var(--dim)]">
                还有 {segments.length - 8} 镜…
              </li>
            )}
          </ol>
        )}
        <div className="flex justify-end gap-2 pt-4">
          <button
            type="button"
            aria-label="取消图文成片"
            onClick={props.onClose}
            className="rounded-full bg-[var(--surface-2)] px-4 py-2 text-sm font-medium"
          >
            取消
          </button>
          <button
            type="button"
            aria-label={`生成 ${segments.length} 个镜头卡到画布`}
            disabled={segments.length === 0}
            onClick={() => props.onCreate(segments)}
            className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-40"
          >
            生成镜头（{segments.length}）
          </button>
        </div>
      </DialogPanel>
    </DialogShell>
  );
}
