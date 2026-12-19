// Shot duration distribution + voice script export （镜头时长分布 /
// 配音稿导出， v1.3.1): bucket bars over the timeline's durations
// and a readable 配音稿 (txt / Markdown) in shot order.
import { useState } from "react";
import { AudioLines, BarChart3 } from "lucide-react";
import { parseDurationSeconds } from "../../lib/core";
import { shotSeqLabel } from "../../lib/node-utils";
import { durationDistribution } from "../../lib/shot-duration";
import { buildVoiceScript } from "../../lib/voice-script";
import { exportFileName, saveNoticeText, saveTextFile } from "../../lib/save-file";
import type { CanvasNode } from "../../lib/types";

export function TimelineVoice(props: {
  shots: CanvasNode[];
  boardName: string;
  showNotice: (text: string) => void;
}) {
  const [exporting, setExporting] = useState<string | null>(null);
  if (props.shots.length === 0) return null;
  const dist = durationDistribution(
    props.shots.map((s) => parseDurationSeconds(s.data.duration)),
  );
  const maxCount = Math.max(1, ...dist.buckets.map((b) => b.count));
  const exportScript = async (format: "txt" | "md") => {
    setExporting(format);
    try {
      const script = buildVoiceScript(
        props.boardName || "未命名项目",
        props.shots.map((shot, i) => ({
          seq: shotSeqLabel(shot, i),
          title: shot.title,
          dialogue: shot.data.dialogue ?? "",
          sound: shot.data.sound ?? "",
          durationSec: parseDurationSeconds(shot.data.duration),
        })),
        new Date().toLocaleDateString("zh-CN"),
      );
      if (script.lineCount === 0) {
        props.showNotice("还没有台词，先给镜头填台词再导出配音稿");
        return;
      }
      const result = await saveTextFile(
        format === "md" ? script.markdown : script.text,
        exportFileName(props.boardName || "未命名项目", "配音稿", format),
        format === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
      );
      props.showNotice(
        saveNoticeText(
          result,
          `${script.lineCount} 句台词${script.overCount ? `，${script.overCount} 句超时已标注` : ""}`,
        ),
      );
    } finally {
      setExporting(null);
    }
  };
  return (
    <div className="px-3.5 pt-2" role="group" aria-label="镜头时长分布与配音稿导出">
      <p className="flex flex-wrap items-center gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
        <BarChart3 size={13} className="shrink-0 text-[var(--accent)]" />
        <span className="min-w-0 flex-1">
          时长分布：{dist.verdict}
          {dist.unsetCount > 0 ? `（${dist.unsetCount} 镜没填时长）` : ""}
        </span>
        <button
          type="button"
          aria-label="导出配音稿 TXT"
          disabled={exporting != null}
          onClick={() => void exportScript("txt")}
          className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
        >
          <AudioLines size={12} />
          {exporting === "txt" ? "导出中…" : "配音稿 TXT"}
        </button>
        <button
          type="button"
          aria-label="导出配音稿 Markdown"
          disabled={exporting != null}
          onClick={() => void exportScript("md")}
          className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
        >
          {exporting === "md" ? "导出中…" : "配音稿 MD"}
        </button>
      </p>
      <div className="mt-1.5 flex items-end gap-2" aria-label="各时长区间镜头数">
        {dist.buckets.map((bucket) => (
          <div key={bucket.label} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
            <span className="text-[11px] tabular-nums text-[var(--dim)]">
              {bucket.count} 镜
            </span>
            <div
              aria-hidden="true"
              className="w-full rounded-t-md bg-[var(--accent)]"
              style={{
                height: `${6 + (bucket.count / maxCount) * 30}px`,
                opacity: bucket.count ? 0.45 + bucket.share * 0.55 : 0.15,
              }}
            />
            <span className="w-full truncate text-center text-[10px] text-[var(--dim)]">
              {bucket.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
