// Timeline shell (v1.6.67): bottom editor panel — fixed
// header/toolbar, tab content scrolls in the middle, tracks
// pinned at the bottom and always visible. Header/Inspector/
// Tracks/ExportPreflight live in panels/timeline/.
import { animLabel, animSettingsOf } from "../../lib/animation";
import { ICON_SIZE } from "../../lib/tokens";
import { parseDurationSeconds } from "../../lib/primitives";
import { buildAdjacency, linkedFromAdjacency } from "../../lib/node-utils";
import { hasCardImage } from "../../lib/card-layers";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { type CanvasEdge, type CanvasNode } from "../../lib/types";
import { shotTimeRanges } from "../../lib/video";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/Feedback";
import { AdvancedFold } from "../ui/Controls";
import { trackWindow } from "../../lib/timeline-window";
import { clipWidths } from "../../lib/timeline-geometry";
import {
  resolveShotMedia, summarizeShotMedia,
} from "../../lib/shot-media";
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
import { TimelineSmooth } from "./TimelineSmooth";
import {
  TimelineHeader, type TimelineHeight, type TimelineTab,
} from "./timeline/TimelineHeader";
import { TimelineInspector } from "./timeline/TimelineInspector";
import { TimelineTracks } from "./timeline/TimelineTracks";
import { Clapperboard, Plus } from "lucide-react";
import { memo, useMemo, useState } from "react";

export function ChevronUpIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

const HEIGHT_CLASS: Record<TimelineHeight, string> = {
  collapsed: "max-h-[46%]",
  half: "max-h-[64%]",
  full: "max-h-[94%]",
};

export const TimelinePanel = memo(function TimelinePanel(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedId: number | null;
  readOnly: boolean;
  onSelect: (shot: CanvasNode) => void;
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
  const [trackWin, setTrackWin] = useState({ left: 0, width: 0 });
  const [showFilm, setShowFilm] = useState(false);
  const [tab, setTab] = useState<TimelineTab>("shot");
  const [height, setHeight] = useState<TimelineHeight>("half");
  const durations = props.shots.map((s) =>
    parseDurationSeconds(s.data.duration) || 3);
  const ranges = shotTimeRanges(durations);
  const widths = clipWidths(durations);
  const win = props.shots.length > 36
    ? trackWindow(widths, 8, trackWin.left, trackWin.width)
    : { start: 0, end: props.shots.length, leftSpacer: 0, rightSpacer: 0 };
  const unchecked = props.shots.filter(
    (x) => !x.data.qcVerdict || x.data.qcVerdict === "未检").length;
  const needsFix = props.shots.filter(
    (x) => x.data.qcVerdict === "需修复").length;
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
        imageUrl: src?.imageUrl ?? null,
        src,
        subjects: linkedFromAdjacency(adj, shot.id, ["subject", "character"]),
        audios: linkedFromAdjacency(adj, shot.id, ["audio"]),
      }];
    }));
  }, [props.shots, props.nodes, props.edges]);
  const media = props.shots.map((shot) => resolveShotMedia(
    shot, shotLinks.get(shot.id)?.imageUrl ?? null));
  const summary = summarizeShotMedia(media);
  const shown = props.shots.slice(win.start, win.end).map((shot, j) => {
    const i = win.start + j;
    const link = shotLinks.get(shot.id);
    const src = link?.src ?? null;
    const anim = src ? animLabel(animSettingsOf(src.data)) : null;
    return {
      shot, i,
      thumb: link?.thumb ?? null,
      media: media[i]!,
      meta: [
        shot.data.shotSize, shot.data.camera,
        (link?.subjects ?? []).map((x) => x.title || "主体").join("、"),
        anim ? `动画 ${anim}` : "",
      ].filter(Boolean).join(" · ") || shot.data.scene || "还没填内容",
    };
  });
  const selIndex = props.shots.findIndex((s) => s.id === props.selectedId);
  const selShot = selIndex >= 0 ? props.shots[selIndex]! : null;
  return (
    <>
    <section aria-label="时间线"
      className={`chrome-timeline glass-panel banner-in absolute inset-x-2 z-rail flex ${HEIGHT_CLASS[height]} flex-col overflow-hidden r-lg sm:inset-x-4`}>
      <TimelineHeader
        shotCount={props.shots.length} summary={summary}
        unchecked={unchecked} needsFix={needsFix}
        tab={tab} height={height} onTab={setTab} onHeight={setHeight}
        onPreview={props.onPreview} onClose={props.onClose} />
      {height !== "collapsed" && (
      <div className="scroll-fade-y min-h-0 overflow-y-auto">
      {tab === "shot" && (<>
      {!props.readOnly && (
        <div className="flex flex-wrap gap-1.5 px-3.5 pt-1" role="group" aria-label="镜头生成">
          {props.shots.length > 0 && (<>
          <Button variant="ghost" size="sm" className="shrink-0"
            aria-label="逐镜单独生成：每镜独立排队生成，已通过的跳过，只重出未检和需修复的镜"
            onClick={props.onGenerateShots}>逐镜生成</Button>
          <Button variant="ghost" size="sm" className="shrink-0"
            aria-label="图生视频：用自己的视频模型逐镜生成，首帧加主体参考图真通道"
            onClick={props.onVideoGenShots}>图生视频</Button>
          </>)}
          <Button variant="ghost" size="sm" className="shrink-0" aria-label="图文成片：文案拆成镜头" onClick={() => setShowFilm(true)}>
            <Clapperboard size={ICON_SIZE.xs} /> 图文成片
          </Button>
          <Button variant="ghost" size="sm" className="shrink-0" aria-label="在时间线末尾新建镜头" onClick={props.onAddShot}>
            <Plus size={ICON_SIZE.xs} /> 镜头
          </Button>
        </div>
      )}
      <TimelineInspector shot={selShot} index={Math.max(0, selIndex)}
        thumb={selShot ? shotLinks.get(selShot.id)?.thumb ?? null : null}
        readOnly={props.readOnly}
        onUpdateShotData={props.onUpdateShotData} />
      {props.shots.length > 0 && (
        <div className="px-3.5">
          <AdvancedFold label="质检" hint="节奏 · 配乐 · 情绪 · 依赖 · 检查">
            {props.shots.length >= 2 && (() => {
              const rhythm = analyzeShotRhythm(durations);
              return (
                <p aria-label="镜头节奏分析" className="pt-1 text-xs leading-relaxed text-dim">
                  节奏分析：平均 {rhythm.avgSec}s · 中位 {rhythm.medianSec}s · 最长第 {rhythm.longestIndex + 1} 镜 {rhythm.longestSec}s · 最短 {rhythm.shortestSec}s — {rhythm.verdict}
                </p>
              );
            })()}
            {(() => {
              const music = suggestMusic(props.shots, durations);
              const emptySound = props.shots.filter((s) => !(s.data.sound ?? "").trim());
              return (
                <div aria-label="配乐建议" className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs leading-relaxed text-dim">
                  <span className="min-w-0">
                    配乐建议：{music.mood} · {music.style} · {music.bpm} BPM · {music.instruments}（{music.reason}）
                  </span>
                  {!props.readOnly && emptySound.length > 0 && (
                    <Button variant="ghost" size="sm" className="shrink-0 text-accent"
                      aria-label={`把配乐建议写入 ${emptySound.length} 个还没填音效配乐的镜头`}
                      onClick={() => props.onApplyMusic(emptySound, music.soundLine)}>
                      写入空缺镜（{emptySound.length}）
                    </Button>
                  )}
                </div>
              );
            })()}
            <EmotionCurve shots={props.shots} selectedId={props.selectedId} onSelect={props.onSelect} />
            <TimelineDeps shots={props.shots} nodes={props.nodes} edges={props.edges} onSelect={props.onSelect} />
            <TimelineCheck section="check" shots={props.shots} boardName={props.boardName} readOnly={props.readOnly} onSelect={props.onSelect} onUpdateShotData={props.onUpdateShotData} showNotice={props.showNotice} />
          </AdvancedFold>
        </div>
      )}
      {!props.readOnly && props.shots.length > 0 && (
        <TimelineShotControls section="shot" shots={props.shots} selectedId={props.selectedId}
          onUpdateShotData={props.onUpdateShotData} onApplySubtitleStyle={props.onApplySubtitleStyle}
          onApplySubtitleSize={props.onApplySubtitleSize} onBatchShotData={props.onBatchShotData}
          showNotice={props.showNotice} />
      )}
      </>)}
      {tab === "subtitle" && (<>
        <TimelineDialogue shots={props.shots} nodes={props.nodes} edges={props.edges} boardName={props.boardName} showNotice={props.showNotice} />
        <TimelineVoice shots={props.shots} boardName={props.boardName} showNotice={props.showNotice} />
        <TimelineCheck section="subtitle" shots={props.shots} boardName={props.boardName} readOnly={props.readOnly} onSelect={props.onSelect} onUpdateShotData={props.onUpdateShotData} showNotice={props.showNotice} />
        {!props.readOnly && props.shots.length > 0 && (
          <TimelineShotControls section="subtitle" shots={props.shots} selectedId={props.selectedId}
            onUpdateShotData={props.onUpdateShotData} onApplySubtitleStyle={props.onApplySubtitleStyle}
            onApplySubtitleSize={props.onApplySubtitleSize} onBatchShotData={props.onBatchShotData}
            showNotice={props.showNotice} />
        )}
      </>)}
      {tab === "smooth" && props.shots.length > 0 && (
        <TimelineSmooth shots={props.shots} selectedId={props.selectedId} readOnly={props.readOnly}
          onUpdateShotData={props.onUpdateShotData} onBatchShotData={props.onBatchShotData}
          showNotice={props.showNotice} />
      )}
      {tab === "export" && props.shots.length > 0 && (<>
        <div className="flex flex-wrap gap-1.5 px-3.5 pt-1" role="group" aria-label="导出">
          <Button variant="primary" size="sm" className="shrink-0"
            aria-label="合并导出成片：先预检逐镜来源，再按所选模式导出"
            disabled={props.filmExporting} onClick={props.onExportFilm}>
            {props.filmExporting ? "合并导出中…" : "合并导出成片"}
          </Button>
          <Button variant="ghost" size="sm" className="shrink-0" aria-label="导出字幕 SRT" onClick={props.onExportSrt}>字幕 SRT</Button>
          <Button variant="ghost" size="sm" className="shrink-0" aria-label="导出带样式字幕 ASS" onClick={props.onExportAss}>字幕 ASS</Button>
          <Button variant="ghost" size="sm" className="shrink-0" aria-label="导出剪辑清单" onClick={props.onExportEditList}>剪辑清单</Button>
          <Button variant="ghost" size="sm" className="shrink-0"
            aria-label="分镜批量导出 ZIP：分镜表、提示词包、说明和分镜图打包"
            onClick={props.onExportStoryboardBatch}>分镜批量导出</Button>
        </div>
        <p className="px-3.5 pt-1.5 text-xs tabular-nums text-dim">
          真视频 {summary.video} 镜 · 图片动画 {summary.image} 镜
          {summary.missing > 0 ? ` · 缺失 ${summary.missing} 镜` : ""}
          ，点合并导出先看逐镜预检。
        </p>
        <div className="px-3.5">
          <AdvancedFold label="导出设置" hint="命名规则，默认一种即可">
            <ExportNamingPicker boardName={props.boardName} showNotice={props.showNotice} />
          </AdvancedFold>
        </div>
      </>)}
      </div>
      )}
      <div className="shrink-0 border-t border-border">
      {props.shots.length === 0 ? (
        <EmptyState compact title="还没有镜头卡" hint="先建一张。" />
      ) : (
        <TimelineTracks
          shown={shown} shots={props.shots} widths={widths}
          durations={durations}
          starts={ranges.map((r) => r.start)}
          leftSpacer={win.leftSpacer} rightSpacer={win.rightSpacer}
          selectedId={props.selectedId} readOnly={props.readOnly}
          audiosByShot={new Map(props.shots.map(
            (s) => [s.id, shotLinks.get(s.id)?.audios ?? []]))}
          onSelect={props.onSelect} onReorder={props.onReorder}
          onWindow={(left, width) => setTrackWin({ left, width })} />
      )}
      </div>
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
