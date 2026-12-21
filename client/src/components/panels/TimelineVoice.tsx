// Shot duration distribution + voice script export （镜头时长分布 / 配音稿导出): bucket bars over the timeline's durations and
// a readable 配音稿 (txt / Markdown) in shot order.
import { localeTag } from "../../lib/i18n";
import { ICON_SIZE } from "../../lib/tokens";
import { useState } from "react";
import { AudioLines, BarChart3 } from "lucide-react";
import { parseDurationSeconds } from "../../lib/primitives";
import { shotSeqLabel } from "../../lib/node-utils";
import { durationDistribution } from "../../lib/shot-duration";
import { buildVoiceScript } from "../../lib/voice-script";
import { exportFileName, saveNoticeText, saveTextFile } from "../../lib/save-file";
import type { CanvasNode } from "../../lib/types";
import { Button } from "../ui/Button";
import type { ShowNotice } from "../../lib/app-shared";

export function TimelineVoice(props: {
  shots: CanvasNode[];
  boardName: string;
  showNotice: ShowNotice;
}) {
  const [exporting, setExporting] = useState<string | null>(null);
  if (props.shots.length === 0) return null;
  const dist = durationDistribution(props.shots.map((s) => parseDurationSeconds(s.data.duration)),);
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
        new Date().toLocaleDateString(localeTag()),
      );
      if (script.lineCount === 0) {
        props.showNotice("先填台词再导出");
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
      <p className="flex flex-wrap items-center gap-1.5 text-xs leading-relaxed text-dim">
        <BarChart3 size={ICON_SIZE.xs} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1">
          时长分布：{dist.verdict}
          {dist.unsetCount > 0 ? `（${dist.unsetCount} 镜没填时长）` : ""}
        </span>
        <Button variant="ghost" size="sm" className="shrink-0 gap-1 text-accent"
          aria-label="导出配音稿 TXT"
          disabled={exporting != null}
          onClick={() => void exportScript("txt")}
        >
          <AudioLines size={ICON_SIZE.xs} />
          {exporting === "txt" ? "导出中…" : "配音稿 TXT"}
        </Button>
        <Button variant="ghost" size="sm" className="shrink-0 text-accent"
          aria-label="导出配音稿 Markdown"
          disabled={exporting != null}
          onClick={() => void exportScript("md")}
        >
          {exporting === "md" ? "导出中…" : "配音稿 MD"}
        </Button>
      </p>
      <div className="mt-1.5 flex items-end gap-2" aria-label="各时长区间镜头数">
        {dist.buckets.map((bucket) => (
          <div key={bucket.label} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
            <span className="ui-num-dim">
              {bucket.count} 镜
            </span>
            <div
              aria-hidden="true"
              className="w-full rounded-t-md bg-accent"
              style={{
                height: `${6 + (bucket.count / maxCount) * 30}px`,
                opacity: bucket.count ? 0.45 + bucket.share * 0.55 : 0.15,
              }}
            />
            <span className="w-full truncate text-center text-xs text-dim" title={bucket.label}>
              {bucket.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
