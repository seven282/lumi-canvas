// Timeline header + tab toolbar (v1.6.67 split): fixed 44px
// bar with shot count, total time, media summary, preview,
// panel-height cycle and close; tabs stay one row below.
import { ChevronDown, ChevronUp, Film, Maximize, Play, X } from "lucide-react";
import { ICON_SIZE } from "../../../lib/tokens";
import { Button, IconButton, ToggleChip } from "../../ui/Button";
import { formatTimecode } from "../../../lib/video";
import type { ShotMediaSummary } from "../../../lib/shot-media";

export type TimelineTab = "shot" | "subtitle" | "smooth" | "export";
export type TimelineHeight = "collapsed" | "half" | "full";

export const TIMELINE_TABS: [TimelineTab, string][] = [
  ["shot", "镜头"], ["subtitle", "字幕"],
  ["smooth", "流畅"], ["export", "导出"],
];

const HEIGHT_LABEL: Record<TimelineHeight, string> = {
  collapsed: "收起", half: "半屏", full: "全屏",
};
const HEIGHT_NEXT: Record<TimelineHeight, TimelineHeight> = {
  collapsed: "half", half: "full", full: "collapsed",
};

export function TimelineHeader(props: {
  shotCount: number;
  summary: ShotMediaSummary;
  unchecked: number;
  needsFix: number;
  tab: TimelineTab;
  height: TimelineHeight;
  onTab: (tab: TimelineTab) => void;
  onHeight: (height: TimelineHeight) => void;
  onPreview: () => void;
  onClose: () => void;
}) {
  const { summary } = props;
  return (
    <>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 px-3 sm:gap-2 sm:px-3.5">
        <Film size={ICON_SIZE.sm} className="shrink-0 text-accent" />
        <h2 className="min-w-0 flex-1 text-sm font-semibold" title="时间线">
          时间线
          <span className="block truncate text-xs font-normal tabular-nums text-dim sm:ml-2 sm:inline">
            {props.shotCount} 镜
            {summary.totalSec > 0 ? ` · ${formatTimecode(summary.totalSec)}` : ""}
            {props.shotCount > 0
              ? ` · 真视频 ${summary.video} · 图片 ${summary.image}` +
                (summary.missing > 0 ? ` · 缺失 ${summary.missing}` : "")
              : ""}
            {props.unchecked > 0 ? ` · 未质检 ${props.unchecked}` : ""}
            {props.needsFix > 0 ? ` · 需修复 ${props.needsFix}` : ""}
          </span>
        </h2>
        {props.shotCount > 0 && (
          <Button variant="primary" size="sm" className="shrink-0 gap-1"
            aria-label="预览播放时间线" onClick={props.onPreview}>
            <Play size={ICON_SIZE.xs} /> 预览
          </Button>
        )}
        <IconButton
          aria-label={`时间线面板高度：${HEIGHT_LABEL[props.height]}，点按切换`}
          onClick={() => props.onHeight(HEIGHT_NEXT[props.height])}
          variant="plain" size={32} className="shrink-0 justify-center">
          {props.height === "collapsed" ? <ChevronUp size={ICON_SIZE.sm} />
            : props.height === "half" ? <Maximize size={14} />
            : <ChevronDown size={ICON_SIZE.sm} />}
        </IconButton>
        <IconButton aria-label="关闭时间线" onClick={props.onClose}
          variant="plain" size={32} className="shrink-0 justify-center">
          <X size={ICON_SIZE.sm} />
        </IconButton>
      </div>
      {props.height !== "collapsed" && (
        <div className="flex shrink-0 gap-1 px-3 pb-1.5 sm:px-3.5"
          role="group" aria-label="时间线页签">
          {TIMELINE_TABS.map(([key, label]) => (
            <ToggleChip key={key} active={props.tab === key} size="xs"
              aria-label={`时间线页签：${label}`}
              aria-pressed={props.tab === key}
              className="min-w-0 flex-1 truncate" title={label}
              onClick={() => props.onTab(key)}>
              {label}
            </ToggleChip>
          ))}
        </div>
      )}
    </>
  );
}
