// Shot list check-off + subtitle timing tweak （镜头清单核对 /
import { localeTag } from "../../lib/i18n";
import { ICON_SIZE } from "../../lib/tokens";
import { useState } from "react";
import { Captions, ClipboardList, Download } from "lucide-react";
import { clipSeconds } from "../../lib/primitives";
import { shotSeqLabel } from "../../lib/node-utils";
import { buildShotCheckSheet, shotCheck } from "../../lib/shot-check";
import { SUB_OFFSET_STEPS, serializeSubOffset, subOffsetLabel, subOffsetOf, subTimingSummary } from "../../lib/subtitle-timing";
import { formatTimecode, shotTimeRanges } from "../../lib/video";
import { exportFileName, saveNoticeText, saveTextFile } from "../../lib/save-file";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button, RowButton } from "../ui/Button";
import { AdvancedFold } from "../ui/Controls";
import { Checkbox } from "../ui/Toggles";
import type { ShowNotice } from "../../lib/app-shared";

export function TimelineCheck(props: {
  shots: CanvasNode[];
  boardName: string;
  readOnly: boolean;
  onSelect: (shot: CanvasNode) => void;
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
  showNotice: ShowNotice;
  /** Segmented timeline: checklist lives in the 镜头 tab, subtitle tweak in the 字幕 tab — one at a time. */
  section?: "check" | "subtitle";
}) {
  const [exporting, setExporting] = useState(false);
  if (props.shots.length === 0) return null;
  const check = shotCheck(props.shots);
  const ranges = shotTimeRanges(props.shots.map((s) => clipSeconds(s.data)),);
  const exportSheet = async () => {
    setExporting(true);
    try {
      const sheet = buildShotCheckSheet(
        props.boardName || "未命名项目",
        props.shots.map((shot) => ({
          ...shot,
          durationSec: clipSeconds(shot.data),
          dialogue: shot.data.dialogue ?? "",
        })),
        new Date().toLocaleDateString(localeTag()),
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
      {props.section !== "subtitle" && (
      <AdvancedFold label="镜头清单核对" hint={`${check.checkedCount}/${check.total} 已核对`}>
        <div className="space-y-2" aria-label="镜头清单核对">
          <p className="flex flex-wrap items-center gap-1.5 text-xs leading-relaxed text-dim">
            <ClipboardList size={ICON_SIZE.xs} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1">{check.verdict}。逐镜看过点勾，缺号重号会自动标。</span>
            <Button variant="ghost" size="sm" className="shrink-0 gap-1 text-accent"
              aria-label="导出镜头清单核对表 Markdown"
              disabled={exporting}
              onClick={() => void exportSheet()}
            >
              <Download size={ICON_SIZE.xs} /> {exporting ? "导出中…" : "核对表"}
            </Button>
            {!props.readOnly && check.checkedCount > 0 && (
              <Button variant="ghost" size="sm" className="shrink-0"
                aria-label="清空全部镜头核对勾选，重新核对"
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
              </Button>
            )}
          </p>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-label={`镜头核对进度 ${check.percent}%`}
            aria-valuenow={check.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${check.percent}%` }} />
          </div>
          <ul className="scroll-fade-y flex max-h-44 flex-col gap-1 overflow-y-auto">
            {check.rows.map((row, i) => {
              const shot = props.shots[i];
              if (!shot) return null;
              return (
                <li key={row.id} className="flex items-center gap-2 rounded-xl bg-surface-2 px-2 py-1.5">
                  <Checkbox
                    label={`核对镜 ${row.seqLabel}「${row.title || "未命名镜头"}」已确认`}
                    checked={row.checked}
                    disabled={props.readOnly}
                    onChange={(checked) =>
                      props.onUpdateShotData(shot, { shotChecked: checked ? "1" : "", })
                    }
                    className="-my-1.5 shrink-0"
                  />
                  <RowButton
                    aria-label={`定位到镜 ${row.seqLabel}「${row.title || "未命名镜头"}」`}
                    variant="bare" size="xs" title={`镜 ${row.seqLabel} ${row.title || "未命名镜头"}${row.issues.length > 0 ? ` · ${row.issues.join("、")}` : ""}`} data-tooltip-text={`镜 ${row.seqLabel} ${row.title || "未命名镜头"}${row.issues.length > 0 ? ` · ${row.issues.join("、")}` : ""}`} className="flex-1 min-w-0 truncate text-xs"
                    onClick={() => props.onSelect(shot)}
                  >
                    <span className="ui-num">镜 {row.seqLabel}</span>{" "}
                    {row.title || "未命名镜头"}
                    {row.issues.length > 0 && (
                      <span className="font-medium text-danger"> · {row.issues.join("、")}</span>
                    )}
                  </RowButton>
                  <span className="shrink-0 text-xs tabular-nums text-dim">
                    {formatTimecode(ranges[i]?.start ?? 0)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </AdvancedFold>
      )}
      {props.section !== "check" && (
      <AdvancedFold label="字幕时间轴微调">
        <div className="space-y-2" aria-label="字幕时间轴微调">
          <p className="flex items-center gap-1.5 text-xs leading-relaxed text-dim">
            <Captions size={ICON_SIZE.xs} className="shrink-0 text-accent" />
            {subTimingSummary(props.shots)}。微调只移字幕出入点，不改镜头时长。
          </p>
          <ul className="scroll-fade-y flex max-h-44 flex-col gap-1 overflow-y-auto">
            {props.shots.map((shot, i) => {
              const dialogue = (shot.data.dialogue ?? "").trim();
              if (!dialogue) return null;
              const offset = subOffsetOf(shot.data);
              const range = ranges[i];
              return (
                <li key={shot.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-surface-2 px-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-xs" title={`镜 ${shotSeqLabel(shot, i)} ${dialogue} · ${formatTimecode((range?.start ?? 0) + offset)} · ${subOffsetLabel(offset)}`} data-tooltip-text={`镜 ${shotSeqLabel(shot, i)} ${dialogue} · ${formatTimecode((range?.start ?? 0) + offset)} · ${subOffsetLabel(offset)}`}>
                    <span className="ui-num">镜 {shotSeqLabel(shot, i)}</span>{" "}
                    {dialogue}
                    <span className="text-dim">
                      {" "}· {formatTimecode((range?.start ?? 0) + offset)} · {subOffsetLabel(offset)}
                    </span>
                  </span>
                  {!props.readOnly && (
                    <span className="flex shrink-0 items-center gap-1">
                      {SUB_OFFSET_STEPS.map((step) => (
                        <Button variant="surface" size="sm" className="tabular-nums"
                          key={step}
                          aria-label={`镜 ${shotSeqLabel(shot, i)} 字幕${step > 0 ? "晚" : "早"} ${Math.abs(step)} 秒`}
                          onClick={() =>
                            props.onUpdateShotData(shot, { subOffset: serializeSubOffset(offset + step), })
                          }
                        >
                          {step > 0 ? `+${step}` : step}
                        </Button>
                      ))}
                      {offset !== 0 && (
                        <Button variant="surface" size="sm" className="text-accent"
                          aria-label={`镜 ${shotSeqLabel(shot, i)} 字幕恢复与镜头对齐`}
                          onClick={() => props.onUpdateShotData(shot, { subOffset: "" })}
                        >
                          对齐
                        </Button>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </AdvancedFold>
      )}
    </div>
  );
}
