// Shot list check-off + subtitle timing tweak （镜头清单核对 /
// 字幕时间轴微调， v1.3.2): two folds in the timeline dock. 核对 is
// the human tick-each-shot pass with seq problems flagged; 微调
// shifts each subtitle cue ±seconds (data.subOffset) for SRT/ASS.
import { useState } from "react";
import { Captions, ClipboardList, Download } from "lucide-react";
import { parseDurationSeconds } from "../../lib/core";
import { shotSeqLabel } from "../../lib/node-utils";
import { buildShotCheckSheet, shotCheck } from "../../lib/shot-check";
import {
  SUB_OFFSET_STEPS,
  serializeSubOffset,
  subOffsetLabel,
  subOffsetOf,
  subTimingSummary,
} from "../../lib/subtitle-timing";
import { formatTimecode, shotTimeRanges } from "../../lib/video";
import { exportFileName, saveNoticeText, saveTextFile } from "../../lib/save-file";
import type { CanvasNode } from "../../lib/types";
import { AdvancedFold } from "../ui";

export function TimelineCheck(props: {
  shots: CanvasNode[];
  boardName: string;
  readOnly: boolean;
  onSelect: (shot: CanvasNode) => void;
  onUpdateShotData: (shot: CanvasNode, patch: Record<string, string>) => void;
  showNotice: (text: string) => void;
}) {
  const [exporting, setExporting] = useState(false);
  if (props.shots.length === 0) return null;
  const check = shotCheck(props.shots);
  const ranges = shotTimeRanges(
    props.shots.map((s) => parseDurationSeconds(s.data.duration)),
  );
  const exportSheet = async () => {
    setExporting(true);
    try {
      const sheet = buildShotCheckSheet(
        props.boardName || "未命名项目",
        props.shots.map((shot) => ({
          ...shot,
          durationSec: parseDurationSeconds(shot.data.duration),
          dialogue: shot.data.dialogue ?? "",
        })),
        new Date().toLocaleDateString("zh-CN"),
      );
      const result = await saveTextFile(
        sheet,
        exportFileName(props.boardName || "未命名项目", "镜头清单核对表", "md"),
        "text/markdown;charset=utf-8",
      );
      props.showNotice(saveNoticeText(result, check.verdict));
    } finally {
      setExporting(false);
    }
  };
  return (
    <div className="px-3.5">
      <AdvancedFold label="镜头清单核对" hint={`${check.checkedCount}/${check.total} 已核对`}>
        <div className="space-y-2" aria-label="镜头清单核对">
          <p className="flex flex-wrap items-center gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
            <ClipboardList size={13} className="shrink-0 text-[var(--accent)]" />
            <span className="min-w-0 flex-1">{check.verdict}。逐镜看过点勾，缺号重号会自动标。</span>
            <button
              type="button"
              aria-label="导出镜头清单核对表 Markdown"
              disabled={exporting}
              onClick={() => void exportSheet()}
              className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
            >
              <Download size={12} /> {exporting ? "导出中…" : "核对表"}
            </button>
            {!props.readOnly && check.checkedCount > 0 && (
              <button
                type="button"
                aria-label="清空全部镜头核对勾选，重新核对"
                className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                onClick={() => {
                  for (const shot of props.shots) {
                    if (shot.data.shotChecked === "1") {
                      props.onUpdateShotData(shot, { shotChecked: "" });
                    }
                  }
                  props.showNotice("核对勾选已清空，可以重新逐镜核对");
                }}
              >
                重新核对
              </button>
            )}
          </p>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]"
            role="progressbar"
            aria-label={`镜头核对进度 ${check.percent}%`}
            aria-valuenow={check.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${check.percent}%` }} />
          </div>
          <ul className="flex max-h-44 flex-col gap-1 overflow-y-auto">
            {check.rows.map((row, i) => {
              const shot = props.shots[i];
              if (!shot) return null;
              return (
                <li key={row.id} className="flex items-center gap-2 rounded-xl bg-[var(--surface-2)] px-2 py-1.5">
                  <input
                    type="checkbox"
                    aria-label={`核对镜 ${row.seqLabel}「${row.title || "未命名镜头"}」已确认`}
                    checked={row.checked}
                    disabled={props.readOnly}
                    onChange={(e) =>
                      props.onUpdateShotData(shot, {
                        shotChecked: e.target.checked ? "1" : "",
                      })
                    }
                    className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                  />
                  <button
                    type="button"
                    aria-label={`定位到镜 ${row.seqLabel}「${row.title || "未命名镜头"}」`}
                    className="min-w-0 flex-1 truncate text-left text-xs"
                    onClick={() => props.onSelect(shot)}
                  >
                    <span className="font-semibold tabular-nums">镜 {row.seqLabel}</span>{" "}
                    {row.title || "未命名镜头"}
                    {row.issues.length > 0 && (
                      <span className="font-medium text-[var(--danger)]"> · {row.issues.join("、")}</span>
                    )}
                  </button>
                  <span className="shrink-0 text-[11px] tabular-nums text-[var(--dim)]">
                    {formatTimecode(ranges[i]?.start ?? 0)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </AdvancedFold>
      <AdvancedFold label="字幕时间轴微调">
        <div className="space-y-2" aria-label="字幕时间轴微调">
          <p className="flex items-center gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
            <Captions size={13} className="shrink-0 text-[var(--accent)]" />
            {subTimingSummary(props.shots)}。微调只移字幕出入点，不改镜头时长。
          </p>
          <ul className="flex max-h-44 flex-col gap-1 overflow-y-auto">
            {props.shots.map((shot, i) => {
              const dialogue = (shot.data.dialogue ?? "").trim();
              if (!dialogue) return null;
              const offset = subOffsetOf(shot.data);
              const range = ranges[i];
              return (
                <li key={shot.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-[var(--surface-2)] px-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-xs">
                    <span className="font-semibold tabular-nums">镜 {shotSeqLabel(shot, i)}</span>{" "}
                    {dialogue}
                    <span className="text-[var(--dim)]">
                      {" "}· {formatTimecode((range?.start ?? 0) + offset)} · {subOffsetLabel(offset)}
                    </span>
                  </span>
                  {!props.readOnly && (
                    <span className="flex shrink-0 items-center gap-1">
                      {SUB_OFFSET_STEPS.map((step) => (
                        <button
                          key={step}
                          type="button"
                          aria-label={`镜 ${shotSeqLabel(shot, i)} 字幕${step > 0 ? "晚" : "早"} ${Math.abs(step)} 秒`}
                          className="rounded-full bg-[var(--surface)] px-2 py-1 text-[11px] font-medium tabular-nums"
                          onClick={() =>
                            props.onUpdateShotData(shot, {
                              subOffset: serializeSubOffset(offset + step),
                            })
                          }
                        >
                          {step > 0 ? `+${step}` : step}
                        </button>
                      ))}
                      {offset !== 0 && (
                        <button
                          type="button"
                          aria-label={`镜 ${shotSeqLabel(shot, i)} 字幕恢复与镜头对齐`}
                          className="rounded-full bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent)]"
                          onClick={() => props.onUpdateShotData(shot, { subOffset: "" })}
                        >
                          对齐
                        </button>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </AdvancedFold>
    </div>
  );
}
