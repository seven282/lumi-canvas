// Dialogue stats + printable shot list （台词字数统计 / 镜头清单
// 打印版， v1.2.9 split from TimelinePanel): word counts with
// speaking-time estimates and over-duration flags, plus a
// standalone print-ready HTML export with thumbnails embedded.
import { localeTag } from "../../lib/i18n";
import { useState } from "react";
import { MessageSquareText, Printer } from "lucide-react";
import type { CanvasEdge, CanvasNode } from "../../lib/types";
import { parseDurationSeconds } from "../../lib/primitives";
import { shotSeqLabel, shotThumbUrl } from "../../lib/node-utils";
import { dialogueStats } from "../../lib/dialogue-stats";
import { buildShotListHtml } from "../../lib/shot-list-print";
import { cardStatusOf } from "../../lib/card-status";
import { exportFileName, saveNoticeText, saveTextFile } from "../../lib/save-file";
import { Button } from "../ui";

async function thumbDataUrl(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (blob.size > 1_500_000) return null;
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function TimelineDialogue(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  boardName: string;
  showNotice: (text: string) => void;
}) {
  const [printing, setPrinting] = useState(false);
  if (props.shots.length === 0) return null;
  const stats = dialogueStats(props.shots, (s) =>
    parseDurationSeconds(s.data.duration),
  );
  const printList = async () => {
    setPrinting(true);
    try {
      const shots = await Promise.all(
        props.shots.map(async (shot, i) => ({
          seq: shotSeqLabel(shot, i),
          title: shot.title,
          scene: shot.data.scene ?? "",
          action: shot.data.action ?? "",
          camera: [shot.data.shotSize, shot.data.angle, shot.data.camera]
            .filter(Boolean)
            .join(" · "),
          dialogue: shot.data.dialogue ?? "",
          sound: shot.data.sound ?? "",
          duration: shot.data.duration ?? "",
          status: cardStatusOf(shot.data)?.label ?? "",
          thumbDataUrl: await thumbDataUrl(
            shotThumbUrl(shot, props.nodes, props.edges),
          ),
        })),
      );
      const html = buildShotListHtml(
        props.boardName || "未命名项目",
        shots,
        new Date().toLocaleDateString(localeTag()),
      );
      const result = await saveTextFile(
        html,
        exportFileName(props.boardName || "未命名项目", "镜头清单打印版", "html"),
        "text/html;charset=utf-8",
      );
      props.showNotice(
        saveNoticeText(result, "打开后可直接打印或存 PDF"),
      );
    } finally {
      setPrinting(false);
    }
  };
  return (
    <div className="px-3.5 pt-2" role="group" aria-label="台词字数统计">
      <p className="flex flex-wrap items-center gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
        <MessageSquareText size={13} className="shrink-0 text-[var(--accent)]" />
        <span className="min-w-0 flex-1">台词统计：{stats.summary}</span>
        <Button variant="ghost" size="sm" className="shrink-0 gap-1 text-[var(--accent)]"
          aria-label="导出镜头清单打印版 HTML"
          disabled={printing}
          onClick={() => void printList()}
        >
          <Printer size={13} />
          {printing ? "生成中…" : "镜头清单打印版"}
        </Button>
      </p>
      {stats.totalChars > 0 && (
        <div className="flex flex-wrap gap-x-2 gap-y-0.5 pt-1 text-caption tabular-nums text-[var(--dim)]">
          {stats.perShot
            .filter((s) => s.chars > 0)
            .map((s) => (
              <span
                key={s.index}
                className={s.over ? "font-semibold text-[var(--warning)]" : undefined}
                title={
                  s.over
                    ? `台词约 ${s.seconds.toFixed(1)} 秒，超过镜头 ${s.durationSec} 秒`
                    : undefined
                }
              >
                {s.index + 1}镜 {s.chars}字≈{s.seconds.toFixed(1)}s
                {s.over ? " 超时" : ""}
              </span>
            ))}
        </div>
      )}
    </div>
  );
}
