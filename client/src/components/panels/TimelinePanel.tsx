import { animLabel, animSettingsOf } from "../../lib/animation";
import { clamp, parseDurationSeconds } from "../../lib/primitives";
import { buildAdjacency, linkedFromAdjacency, shotSeqLabel, waveformPeaks } from "../../lib/node-utils";
import { hasCardImage } from "../../lib/card-layers";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { type CanvasEdge, type CanvasNode } from "../../lib/types";
import { audioMixHint, dialogueFit, formatTimecode, parseVolumeDb, shotTimeRanges } from "../../lib/video";
import { SafeImage } from "../canvas/SafeImage";
import { Button, IconButton, TileButton } from "../ui/Button";
import { EmptyState } from "../ui/Feedback";
import { ScrollRow } from "../ui/ScrollRow";
import { parseKeyframes, resamplePeaks } from "../../lib/timeline-keyframes";
import { trackWindow } from "../../lib/timeline-window";
import type { FilmSegment } from "../../lib/video-batch";
import { TimelineShotControls } from "./TimelineShotControls";
import { TextToFilmDialog } from "./TextToFilmDialog";
import { analyzeShotRhythm } from "../../lib/video-rhythm";
import { suggestMusic } from "../../lib/music-suggest";
import { EmotionCurve, ExportNamingPicker } from "./TimelineInsights";
import { TimelineDialogue } from "./TimelineDialogue";
import { TimelineDeps } from "./TimelineDeps";
import { TimelineVoice } from "./TimelineVoice";
import { TimelineCheck } from "./TimelineCheck";
import { AudioLines, ChevronLeft, ChevronRight, Clapperboard, Film, Play, Plus, X } from "lucide-react";
import { memo, useMemo, useState } from "react";

export function ChevronUpIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

/** The card whose picture represents a shot on the timeline: the
 *  shot's own image, else its first frame, else a linked subject /
 *  character / image card. Its animation settings ride along. */
export const TimelinePanel = memo(function TimelinePanel(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedId: number | null;
  readOnly: boolean;
  onSelect: (shot: CanvasNode) => void;
  onMove: (shot: CanvasNode, dir: -1 | 1) => void;
  onReorder: (ordered: CanvasNode[]) => void;
  onPreview: () => void;
  onExportSrt: () => void;
  onExportAss: () => void;
  onUpdateShotData: (shot: CanvasNode, patch: Record<string, string>) => void;
  onApplySubtitleStyle: (styleKey: string) => void;
  onApplySubtitleSize: (sizeKey: string) => void;
  onExportEditList: () => void;
  onExportStoryboardBatch: () => void;
  onApplyMusic: (targets: CanvasNode[], soundLine: string) => void;
  onGenerateShots: () => void;
  onVideoGenShots: () => void;
  onExportFilm: () => void;
  filmExporting: boolean;
  boardName: string;
  showNotice: (t: string) => void;
  onAddShot: () => void;
  onCreateFilmShots: (segments: FilmSegment[]) => void;
  onBatchShotData: (updates: { shot: CanvasNode; patch: Record<string, string> }[]) => void;
  onClose: () => void;
}) {
  const [dragId, setDragId] = useState<number | null>(null);
  // Track windowing (review #365): above 36 shots only the
  // scroll window (+overscan) renders in all three tracks.
  const [trackWin, setTrackWin] = useState({ left: 0, width: 0 });
  const [showFilm, setShowFilm] = useState(false);
  const totalSec = props.shots.reduce((sum, s) => sum + parseDurationSeconds(s.data.duration), 0);
  const ranges = shotTimeRanges(props.shots.map((x) => parseDurationSeconds(x.data.duration)));
  const widths = props.shots.map((shot) =>
    Math.round(clamp(104 + parseDurationSeconds(shot.data.duration) * 22, 112, 240)),
  );
  const win = props.shots.length > 36
    ? trackWindow(widths, 8, trackWin.left, trackWin.width)
    : { start: 0, end: props.shots.length, leftSpacer: 0, rightSpacer: 0 };
  const shownShots = props.shots
    .slice(win.start, win.end)
    .map((shot, j) => ({ shot, i: win.start + j }));
  const unchecked = props.shots.filter((x) => !x.data.qcVerdict || x.data.qcVerdict === "未检").length;
  const needsFix = props.shots.filter((x) => x.data.qcVerdict === "需修复").length;
  // Review11: one adjacency index for all three tracks.
  const shotLinks = useMemo(() => {
    const adj = buildAdjacency(props.nodes, props.edges);
    const byId = new Map(props.nodes.map((n) => [n.id, n]));
    return new Map(props.shots.map((shot) => {
      const frame = byId.get(Number(shot.data.firstFrameId));
      const src = hasCardImage(shot) ? shot
        : frame && hasCardImage(frame) ? frame
        : linkedFromAdjacency(adj, shot.id, ["subject", "character", "image"])
            .find((n) => hasCardImage(n)) ?? null;
      return [shot.id, {
        thumb: src ? (src.thumbUrl ?? src.imageUrl) : null,
        src,
        subjects: linkedFromAdjacency(adj, shot.id, ["subject", "character"]),
        audios: linkedFromAdjacency(adj, shot.id, ["audio"]),
      }];
    }));
  }, [props.shots, props.nodes, props.edges]);
  return (
    <>
    <section
      aria-label="时间线"
      className="glass-panel banner-in scroll-fade-y absolute inset-x-2 bottom-safe-offset-20 z-rail max-h-[64%] overflow-y-auto r-lg sm:inset-x-4 sm:bottom-16"
    >
      <div className="flex flex-wrap items-center gap-1.5 px-3 sm:gap-2 sm:px-3.5 pt-2.5">
        <Film size={15} className="shrink-0 text-accent" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold" title="时间线">
          时间线
          <span className="ml-2 text-xs font-normal tabular-nums text-dim">
            {props.shots.length} 镜{totalSec > 0 ? ` · 约 ${formatTimecode(totalSec)}` : ""}
            {props.shots.length > 0 && unchecked > 0 ? ` · 未质检 ${unchecked}` : ""}
            {needsFix > 0 ? ` · 需修复 ${needsFix}` : ""}
          </span>
        </h2>
        {props.shots.length > 0 && (
          <>
            <Button variant="ghost" size="sm" className="shrink-0 gap-1"
              aria-label="导出字幕 SRT"
              onClick={props.onExportSrt}
            >
              字幕 SRT
            </Button>
            <Button variant="ghost" size="sm" className="shrink-0 gap-1"
              aria-label="导出带样式字幕 ASS"
              onClick={props.onExportAss}
            >
              字幕 ASS
            </Button>
            <Button variant="ghost" size="sm" className="shrink-0 gap-1"
              aria-label="导出剪辑清单"
              onClick={props.onExportEditList}
            >
              剪辑清单
            </Button>
            <Button variant="ghost" size="sm" className="shrink-0 gap-1"
              aria-label="分镜批量导出 ZIP：分镜表、提示词包、说明和分镜图打包"
              onClick={props.onExportStoryboardBatch}
            >
              分镜批量导出
            </Button>
            {!props.readOnly && (
              <Button variant="ghost" size="sm" className="shrink-0 gap-1"
                aria-label="逐镜单独生成：每镜独立排队生成，已通过的跳过，只重出未检和需修复的镜"
                onClick={props.onGenerateShots}
              >
                逐镜生成
              </Button>
            )}
            {!props.readOnly && (
              <Button variant="ghost" size="sm" className="shrink-0 gap-1"
                aria-label="图生视频：用自己的视频模型逐镜生成，首帧加主体参考图真通道"
                onClick={props.onVideoGenShots}
              >
                图生视频
              </Button>
            )}
            <Button variant="ghost" size="sm" className="shrink-0 gap-1"
              aria-label="合并导出成片：转场字幕配乐音效混音导出"
              disabled={props.filmExporting}
              onClick={props.onExportFilm}
            >
              {props.filmExporting ? "合并导出中…" : "合并导出成片"}
            </Button>
            <Button variant="primary" size="sm" className="shrink-0 gap-1"
              aria-label="预览播放时间线"
              onClick={props.onPreview}
            >
              <Play size={13} /> 预览
            </Button>
          </>
        )}
        {!props.readOnly && (
          <Button variant="ghost" size="sm" className="shrink-0 gap-1"  aria-label="图文成片：文案拆成镜头" onClick={() => setShowFilm(true)} >
            <Clapperboard size={13} /> 图文成片
          </Button>
        )}
        {!props.readOnly && (
          <Button variant="ghost" size="sm" className="shrink-0 gap-1"  aria-label="在时间线末尾新建镜头" onClick={props.onAddShot} >
            <Plus size={13} /> 镜头
          </Button>
        )}
        <IconButton aria-label="关闭时间线" onClick={props.onClose} variant="plain" size={32} className="shrink-0 justify-center">
          <X size={15} />
        </IconButton>
      </div>
      {props.shots.length >= 2 && (() => {
        const rhythm = analyzeShotRhythm(props.shots.map((s) => parseDurationSeconds(s.data.duration)));
        return (
          <p aria-label="镜头节奏分析" className="px-3.5 pt-1 text-xs leading-relaxed text-dim">
            节奏分析：平均 {rhythm.avgSec}s · 中位 {rhythm.medianSec}s · 最长第 {rhythm.longestIndex + 1} 镜 {rhythm.longestSec}s · 最短 {rhythm.shortestSec}s — {rhythm.verdict}
          </p>
        );
      })()}
      {props.shots.length > 0 && (() => {
        const music = suggestMusic(props.shots, props.shots.map((s) => parseDurationSeconds(s.data.duration)));
        const emptySound = props.shots.filter((s) => !(s.data.sound ?? "").trim());
        return (
          <div aria-label="配乐建议" className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 pt-1 text-xs leading-relaxed text-dim">
            <span className="min-w-0">
              配乐建议：{music.mood} · {music.style} · {music.bpm} BPM · {music.instruments}（{music.reason}）
            </span>
            {!props.readOnly && emptySound.length > 0 && (
              <Button variant="ghost" size="sm" className="shrink-0 text-accent"
                aria-label={`把配乐建议写入 ${emptySound.length} 个还没填音效配乐的镜头`}
                onClick={() => props.onApplyMusic(emptySound, music.soundLine)}
                >
                写入空缺镜（{emptySound.length}）
              </Button>
            )}
          </div>
        );
      })()}
      <EmotionCurve shots={props.shots} selectedId={props.selectedId} onSelect={props.onSelect} />
      <TimelineDialogue shots={props.shots} nodes={props.nodes} edges={props.edges} boardName={props.boardName} showNotice={props.showNotice} />
      <TimelineDeps shots={props.shots} nodes={props.nodes} edges={props.edges} onSelect={props.onSelect} />
      <TimelineVoice shots={props.shots} boardName={props.boardName} showNotice={props.showNotice} />
      <TimelineCheck shots={props.shots} boardName={props.boardName} readOnly={props.readOnly} onSelect={props.onSelect} onUpdateShotData={props.onUpdateShotData} showNotice={props.showNotice} />
      {props.shots.length > 0 && (
        <ExportNamingPicker boardName={props.boardName} showNotice={props.showNotice} />
      )}
      {props.shots.length === 0 ? (
        <EmptyState compact title="还没有镜头卡" hint="先建一张。" />
      ) : (
        <ScrollRow label="视频轨" arrows={false} contentClassName="px-3.5 pb-3 pt-2"
          onWindow={(left, width) => setTrackWin({ left, width })}>
          <div className="flex gap-2" role="group" aria-label="视频轨">
            {win.leftSpacer > 0 && <div aria-hidden="true" className="shrink-0" style={{ width: Math.max(0, win.leftSpacer - 8) }} />}
            {shownShots.map(({ shot, i }) => {
              const dur = parseDurationSeconds(shot.data.duration);
              const thumb = shotLinks.get(shot.id)?.thumb ?? null;
              const subjects = shotLinks.get(shot.id)?.subjects ?? [];
              const active = props.selectedId === shot.id;
              const verdict = shot.data.qcVerdict;
              const shotMeta = [
                shot.data.shotSize,
                shot.data.camera,
                subjects.map((x) => x.title || "主体").join("、"),
                (() => {
                  const src = shotLinks.get(shot.id)?.src ?? null;
                  const label = src ? animLabel(animSettingsOf(src.data)) : null;
                  return label ? `动画 ${label}` : "";
                })(),
              ]
                .filter(Boolean)
                .join(" · ") || shot.data.scene || "还没填内容";
              return (
                <div
                  key={shot.id}
                  draggable={!props.readOnly}
                  onDragStart={(e) => { setDragId(shot.id); e.dataTransfer.effectAllowed = "move"; }}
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
                  className={`shrink-0 overflow-hidden rounded-card border ${active ? "border-selection" : "border-border"} bg-surface ${dragId === shot.id ? "opacity-50" : ""}`}
                  style={{ width: widths[i] }}
                >
                  <TileButton
                    aria-label={`定位到镜 ${shotSeqLabel(shot, i)}「${shot.title || "未命名镜头"}」`}
                    onClick={() => props.onSelect(shot)}
                    className="w-full rounded-none overflow-visible"
                  >
                    <span className="relative block h-10 bg-surface-2 sm:h-15.5">
                      {thumb ? (
                        <SafeImage src={thumb} alt="" compact className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-dim"><Clapperboard size={22} /></span>
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-overlay px-1.5 py-0.5 text-caption font-semibold tabular-nums text-on-solid">
                        镜 {shotSeqLabel(shot, i)}
                      </span>
                      {verdict && verdict !== "未检" && (
                        <span className={`absolute right-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-caption font-semibold text-on-solid ${verdict === "通过" ? "bg-success" : verdict === "需修复" ? "bg-warning" : "bg-danger"}`}>
                          {verdict}
                        </span>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-overlay px-1.5 py-0.5 text-caption tabular-nums text-on-solid">
                        {formatTimecode(ranges[i]?.start ?? 0)}
                      </span>
                      {dur > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 rounded-full bg-overlay px-1.5 py-0.5 text-caption tabular-nums text-on-solid">{shot.data.duration}</span>
                      )}
                      {parseKeyframes(shot.data.keyframes).map((stop) => (
                        <span
                          key={stop}
                          aria-hidden="true"
                          title={`关键帧 ${stop}%`}
                          className="absolute bottom-1 h-2 w-2 rotate-45 bg-accent ring-1 ring-on-solid"
                          style={{ left: `calc(${stop}% - 4px)` }}
                        />
                      ))}
                    </span>
                    <span className="block truncate px-2 pt-1.5 text-xs font-semibold" title={shot.title || "未命名镜头"} data-i18n-ignore={shot.title ? true : undefined}>{shot.title || "未命名镜头"}</span>
                    <span className="block truncate px-2 pb-1 text-xs text-dim" title={shotMeta}>
                      {shotMeta}
                    </span>
                  </TileButton>
                  {!props.readOnly && (
                    <div className="flex items-center justify-between border-t border-border px-1 py-0.5">
                      <IconButton aria-label={`把镜 ${shotSeqLabel(shot, i)} 前移`} disabled={i === 0} onClick={() => props.onMove(shot, -1)} size={28} width={32} shape="square" className="justify-center">
                        <ChevronLeft size={15} />
                      </IconButton>
                      <span aria-hidden="true" className="truncate text-xs text-dim" title={i < props.shots.length - 1 ? `转场 ${shot.data.transition || "硬切"}` : `${i + 1}/${props.shots.length}`}>
                        {i < props.shots.length - 1 ? `转场 ${shot.data.transition || "硬切"}` : `${i + 1}/${props.shots.length}`}
                      </span>
                      <IconButton aria-label={`把镜 ${shotSeqLabel(shot, i)} 后移`} disabled={i === props.shots.length - 1} onClick={() => props.onMove(shot, 1)} size={28} width={32} shape="square" className="justify-center">
                        <ChevronRight size={15} />
                      </IconButton>
                    </div>
                  )}
                </div>
              );
            })}
            {win.rightSpacer > 0 && <div aria-hidden="true" className="shrink-0" style={{ width: Math.max(0, win.rightSpacer - 8) }} />}
          </div>
          <div className="mt-1.5 flex gap-2" role="group" aria-label="字幕轨">
            {win.leftSpacer > 0 && <div aria-hidden="true" className="shrink-0" style={{ width: Math.max(0, win.leftSpacer - 8) }} />}
            {shownShots.map(({ shot, i }) => {
              const fit = dialogueFit(shot.data.dialogue ?? "", parseDurationSeconds(shot.data.duration));
              return (
                <div
                  key={shot.id}
                  style={{ width: widths[i] }}
                  className={`flex h-6 shrink-0 items-center overflow-hidden rounded-lg px-2 text-xs leading-tight ${
                    shot.data.dialogue
                      ? fit.level === "over"
                        ? "bg-danger-soft text-danger"
                        : "bg-surface-2 text-text"
                      : "bg-surface-2 text-dim opacity-60"
                  }`}
                  title={shot.data.dialogue ? `${shot.data.dialogue}（${fit.hint}）` : "无台词"}
                >
                  <span className="truncate">{shot.data.dialogue ? `「${shot.data.dialogue}」` : "字幕 · 无台词"}</span>
                </div>
              );
            })}
            {win.rightSpacer > 0 && <div aria-hidden="true" className="shrink-0" style={{ width: Math.max(0, win.rightSpacer - 8) }} />}
          </div>
          <div className="mt-1.5 flex gap-2" role="group" aria-label="音频轨">
            {win.leftSpacer > 0 && <div aria-hidden="true" className="shrink-0" style={{ width: Math.max(0, win.leftSpacer - 8) }} />}
            {shownShots.map(({ shot, i }) => {
              const audios = shotLinks.get(shot.id)?.audios ?? [];
              return (
                <div
                  key={shot.id}
                  style={{ width: widths[i] }}
                  className={`flex h-6 shrink-0 items-center gap-1 overflow-hidden rounded-lg px-2 text-xs leading-tight ${
                    audios.length
                      ? "bg-success-soft text-text"
                      : "bg-surface-2 text-dim opacity-60"
                  }`}
                  title={audios.length ? audios.map((a) => audioMixHint(a.data)).join("；") : "还没连音频卡"}
                >
                  <AudioLines size={11} className="shrink-0" />
                  {audios[0] && (audios[0].data.waveform ?? "").split(",").filter(Boolean).length >= 8 && (
                    <span aria-hidden="true" className="flex h-4 shrink-0 items-center gap-px" title={`音频波形：${audios[0].title || "音频"}`}>
                      {resamplePeaks(waveformPeaks(audios[0]), 18).map((peak, bi) => (
                        <span key={bi} className="w-0.5 rounded-full bg-accent" style={{ height: `${Math.max(18, peak)}%` }} />
                      ))}
                    </span>
                  )}
                  <span className="truncate">
                    {audios.length
                      ? audios
                          .map((a) => {
                            const db = parseVolumeDb(a.data.volume);
                            return `${a.title || "音频"}${db != null ? ` ${db > 0 ? "+" : ""}${db}dB` : ""}`;
                          })
                          .join("、")
                      : shot.data.sound || "音频 · 未连"}
                  </span>
                </div>
              );
            })}
            {win.rightSpacer > 0 && <div aria-hidden="true" className="shrink-0" style={{ width: Math.max(0, win.rightSpacer - 8) }} />}
          </div>
          {!props.readOnly && (
            <TimelineShotControls
              shots={props.shots}
              selectedId={props.selectedId}
              onUpdateShotData={props.onUpdateShotData}
              onApplySubtitleStyle={props.onApplySubtitleStyle}
              onApplySubtitleSize={props.onApplySubtitleSize}
              onBatchShotData={props.onBatchShotData}
              showNotice={props.showNotice}
            />
          )}
        </ScrollRow>
      )}
    </section>
    {showFilm && (
      <TextToFilmDialog
        nodes={props.nodes}
        existingShots={props.shots.length}
        onCreate={(segments) => {
          setShowFilm(false);
          props.onCreateFilmShots(segments);
        }}
        onClose={() => setShowFilm(false)}
      />
    )}
    </>
  );
}, chromePropsEqual);

export { TimelinePreview } from "./TimelinePreview";
export { SubjectPanel } from "./SubjectPanel";
