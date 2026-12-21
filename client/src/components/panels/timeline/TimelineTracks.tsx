// Timeline tracks (v1.6.67): ruler + playhead, video clips
// with media badges, join chips between clips, then
// subtitle/audio/join rows — all on the shared
// timeline-geometry widths. Drag to reorder; no arrow buttons
// or repeated join text inside clips.
import { useState, type ReactNode } from "react";
import { ICON_SIZE } from "../../../lib/tokens";
import { Clapperboard, Play } from "lucide-react";
import { TileButton } from "../../ui/Button";
import { ScrollRow } from "../../ui/ScrollRow";
import { SafeImage } from "../../canvas/SafeImage";
import { TimelineTrackRows } from "../TimelineTrackRows";
import type { CanvasNode } from "../../../lib/types";
import { shotSeqLabel } from "../../../lib/node-utils";
import { formatTimecode } from "../../../lib/video";
import { parseKeyframes } from "../../../lib/timeline-keyframes";
import { parsePropKeyframes } from "../../../lib/keyframe-motion";
import { clipOffsets, playheadX, rulerTicks } from "../../../lib/timeline-geometry";
import type { ShotMedia } from "../../../lib/shot-media";

/** Windowing spacer + absolute-position primitive: the only
 *  inline geometry in the tracks (dynamic px from geometry). */
function Spacer(props: { width: number }) {
  if (props.width <= 0) return null;
  return <div aria-hidden="true" className="shrink-0"
    style={{ width: Math.max(0, props.width - 8) }} />;
}
function At(props: {
  className: string; left: number; top?: number;
  title?: string; children?: ReactNode;
}) {
  return <span className={props.className} title={props.title}
    style={{ left: props.left, top: props.top }}>{props.children}</span>;
}

export interface TrackShot {
  shot: CanvasNode;
  i: number;
  thumb: string | null;
  meta: string;
  media: ShotMedia;
}

export function TimelineTracks(props: {
  shown: TrackShot[];
  shots: CanvasNode[];
  widths: number[];
  durations: number[];
  starts: number[];
  leftSpacer: number;
  rightSpacer: number;
  selectedId: number | null;
  readOnly: boolean;
  audiosByShot: Map<number, CanvasNode[]>;
  onSelect: (shot: CanvasNode) => void;
  onReorder: (ordered: CanvasNode[]) => void;
  onWindow: (left: number, width: number) => void;
}) {
  const [dragId, setDragId] = useState<number | null>(null);
  const shownWidths = props.shown.map(({ i }) => props.widths[i] ?? 112);
  const shownDurations = props.shown.map(({ i }) => props.durations[i] ?? 3);
  const offsets = clipOffsets(shownWidths);
  const ticks = rulerTicks(shownDurations, shownWidths);
  const selIdx = props.shown.findIndex(({ shot }) => shot.id === props.selectedId);
  const playhead = selIdx >= 0
    ? playheadX(shownDurations, shownWidths,
        (props.starts[props.shown[selIdx]!.i] ?? 0) -
        (props.starts[props.shown[0]?.i ?? 0] ?? 0))
    : null;
  return (
    <ScrollRow label="视频轨" arrows={false}
      contentClassName="px-3.5 pb-2.5 pt-1" onWindow={props.onWindow}>
      <div className="flex">
        <Spacer width={props.leftSpacer} />
        <div className="relative shrink-0">
          <div className="tl-ruler" aria-hidden="true">
            {ticks.map((tick, ti) => (
              <At key={ti} className="tl-tick" left={tick.x}>
                {formatTimecode((props.starts[props.shown[0]?.i ?? 0] ?? 0) + tick.sec)}
              </At>
            ))}
          </div>
          {playhead !== null && (
            <At className="tl-playhead" left={playhead} />
          )}
          <div className="relative flex gap-2" role="group" aria-label="视频轨">
            {props.shown.map(({ shot, i, thumb, meta, media }) => {
              const active = props.selectedId === shot.id;
              const verdict = shot.data.qcVerdict;
              return (
                <div key={shot.id}
                  draggable={!props.readOnly}
                  onDragStart={(e) => {
                    setDragId(shot.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => setDragId(null)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId == null || dragId === shot.id) return;
                    const list = [...props.shots];
                    const from = list.findIndex((x) => x.id === dragId);
                    const to = list.findIndex((x) => x.id === shot.id);
                    if (from < 0 || to < 0) return;
                    const [moved] = list.splice(from, 1);
                    if (!moved) return;
                    list.splice(to, 0, moved);
                    props.onReorder(list);
                    setDragId(null);
                  }}
                  className={`shrink-0 overflow-hidden rounded-card border ${
                    active ? "border-selection" : "border-border"
                  } bg-surface ${dragId === shot.id ? "opacity-50" : ""}`}
                  style={{ width: props.widths[i] }}>
                  <TileButton
                    aria-label={`定位到镜 ${shotSeqLabel(shot, i)}「${shot.title || "未命名镜头"}」${media.label}`}
                    onClick={() => props.onSelect(shot)}
                    className="w-full rounded-none overflow-visible">
                    <span className="relative block h-10 bg-surface-2 sm:h-15.5">
                      {thumb ? (
                        <SafeImage src={thumb} alt="" compact
                          className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-dim">
                          <Clapperboard size={ICON_SIZE.lg} />
                        </span>
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-overlay px-1.5 py-0.5 text-caption font-semibold tabular-nums text-on-solid">
                        镜 {shotSeqLabel(shot, i)}
                      </span>
                      {verdict && verdict !== "未检" && verdict !== "通过" && (
                        <span className={`absolute right-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-caption font-semibold text-on-solid ${
                          verdict === "通过" ? "bg-success"
                          : verdict === "需修复" ? "bg-warning" : "bg-danger"}`}>
                          {verdict}
                        </span>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-overlay px-1.5 py-0.5 text-caption tabular-nums text-on-solid">
                        {formatTimecode(props.starts[i] ?? 0)}
                      </span>
                      <span className="tl-media-badge"
                        data-video={media.hasVideo ? "1" : "0"}
                        data-status={media.status}>
                        {media.hasVideo && <Play size={10} />}
                        {media.label}
                      </span>
                    </span>
                    <span className="relative block h-3 bg-surface-2" aria-hidden="true">
                      {[...parseKeyframes(shot.data.keyframes),
                        ...parsePropKeyframes(shot.data.propKeyframes).map((f) => f.t),
                      ].map((stop, di) => (
                        <span key={`${stop}-${di}`} title={`关键帧 ${stop}%`}
                          className="absolute top-0.5 h-2 w-2 rotate-45 bg-accent"
                          style={{ left: `calc(${stop}% - 4px)` }} />
                      ))}
                    </span>
                    <span className="block truncate px-2 pt-1.5 text-xs font-semibold"
                      title={shot.title || "未命名镜头"}
                      data-i18n-ignore={shot.title ? true : undefined}>
                      {shot.title || "未命名镜头"}
                    </span>
                    <span className="block truncate px-2 pb-1.5 text-xs text-dim" title={meta}>
                      {meta}
                    </span>
                  </TileButton>
                </div>
              );
            })}
            {props.shown.slice(0, -1).map(({ shot }, si) => (
              <At key={`trans-${shot.id}`} className="tl-trans-chip"
                left={(offsets[si] ?? 0) + (shownWidths[si] ?? 0) + 4} top={34}
                title={`转场到下一镜：${shot.data.transition || shot.data.trans || "硬切"}`}>
                {shot.data.trans || "硬切"}
              </At>
            ))}
          </div>
          <TimelineTrackRows
            shownShots={props.shown.map(({ shot, i }) => ({ shot, i }))}
            widths={props.widths} leftSpacer={0} rightSpacer={0}
            total={props.shots.length}
            audiosByShot={props.audiosByShot} />
        </div>
        <Spacer width={props.rightSpacer} />
      </div>
    </ScrollRow>
  );
}
