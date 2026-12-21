// Current-shot summary (v1.6.67): media state, duration and
// role in one row — the shot tab's default content, replacing
// the stacked analysis blocks that buried the tracks.
import { Play } from "lucide-react";
import { Button } from "../../ui/Button";
import type { CanvasNode } from "../../../lib/types";
import { shotSeqLabel } from "../../../lib/node-utils";
import {
  resolveShotMedia, shotRoleOf, SHOT_ROLE_LABEL,
} from "../../../lib/shot-media";

export function TimelineInspector(props: {
  shot: CanvasNode | null;
  index: number;
  thumb: string | null;
  readOnly: boolean;
  onUpdateShotData: (shot: CanvasNode, patch: Record<string, string>) => void;
}) {
  const { shot } = props;
  if (!shot) {
    return (
      <p className="px-3.5 pt-1 text-xs text-dim">
        点下方轨道片段选中一镜，这里显示它的媒体状态。
      </p>
    );
  }
  const media = resolveShotMedia(shot, props.thumb);
  const role = shotRoleOf(shot);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 pt-1 text-xs"
      aria-label="当前镜摘要">
      <span className="font-semibold">
        镜 {shotSeqLabel(shot, props.index)}
      </span>
      <span className="min-w-0 max-w-56 truncate" data-i18n-ignore
        title={shot.title || "未命名镜头"}>
        {shot.title || "未命名镜头"}
      </span>
      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
        media.hasVideo ? "bg-success-soft text-success"
        : media.status === "failed" ? "bg-danger-soft text-danger"
        : "bg-surface-2 text-dim"}`}>
        {media.hasVideo && <Play size={10} />}
        {media.label}
      </span>
      <span className="shrink-0 tabular-nums text-dim">
        {media.durationSec} 秒 · {SHOT_ROLE_LABEL[role]}
        {shot.data.genError ? ` · ${shot.data.genError}` : ""}
      </span>
      {!props.readOnly && role === "timeline" && (
        <Button variant="ghost" size="sm" className="shrink-0"
          aria-label="把当前镜设为参考，不进时间线"
          onClick={() => props.onUpdateShotData(shot, { shotRole: "reference" })}>
          设为参考
        </Button>
      )}
    </div>
  );
}
