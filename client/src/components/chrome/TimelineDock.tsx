import { memo, useMemo, useState } from "react";
import { makeChromePropsEqual } from "../../lib/memo-chrome";
import { buildAdjacency, linkedFromAdjacency, shotImageNode, sortedShots } from "../../lib/node-utils";
import { planShotGeneration } from "../../lib/shot-pipeline";
import { exportMergedFilm } from "../../lib/film-export";
import { api } from "../../api";
import { exportFileName, requestSaveTarget, saveBlob, saveNoticeText } from "../../lib/save-file";
import type { GenJob } from "../../lib/app-shared";
import { type CanvasEdge, type CanvasNode, type Viewport } from "../../lib/types";
import { Minimap } from "../panels/Minimap";
import { TimelinePanel, TimelinePreview } from "../panels/TimelinePanel";
import { VideoGenDialog } from "../panels/VideoGenDialog";
import { type RefObject, type Dispatch, type SetStateAction } from "react";

export const TimelineDock = memo(function TimelineDock(props: {
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  canvasSize: { w: number; h: number; };
  edges: CanvasEdge[];
  exportEditList: () => Promise<void>;
  exportStoryboardBatch: () => Promise<void>;
  showNotice: (t: string) => void;
  boardName: string;
  exportSubtitles: () => Promise<void>;
  exportSubtitlesAss: () => Promise<void>;
  updateNode: { mutate: (args: { id: number; data: Record<string, string> }) => void };
  batchUpdateNodes: { mutate: (args: { updates: { id: number; data: Record<string, string> }[] }) => void };
  focusNode: (node: CanvasNode) => void;
  moveShotInTimeline: (shot: CanvasNode, dir: 1 | -1) => void;
  nodes: CanvasNode[];
  readOnly: boolean;
  reorderShots: (ordered: CanvasNode[]) => void;
  selectedId: number | null;
  selectedIds: number[];
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  setTimelinePreview: Dispatch<SetStateAction<boolean>>;
  showMinimap: boolean;
  showTimeline: boolean;
  timelinePreview: boolean;
  viewport: Viewport;
  runGenerationQueue: (label: string, jobs: GenJob[]) => Promise<Map<string, number> | null>;
  logClient: (action: string, detail: string) => void;
}) {
  const {
    addNode, animateViewport, canvasRef, canvasSize, edges, exportEditList, exportStoryboardBatch, showNotice,
    exportSubtitles, exportSubtitlesAss, boardName, updateNode, batchUpdateNodes, focusNode, moveShotInTimeline, nodes, readOnly, reorderShots,
    selectedId, selectedIds, setShowTimeline, setTimelinePreview, showMinimap, showTimeline,
    timelinePreview, viewport, runGenerationQueue, logClient,
  } = props;
  const shots = useMemo(() => sortedShots(nodes), [nodes]);
  const [filmExporting, setFilmExporting] = useState(false);
  const [showVideoGen, setShowVideoGen] = useState(false);
  // Pipeline: per-shot generation queue (accepted shots skip,
  // only unchecked / needs-fix re-run — never whole-film).
  const generateShots = async () => {
    const plan = planShotGeneration(shots);
    if (plan.jobs.length === 0) {
      showNotice(`逐镜生成：${plan.skippedPassed} 镜已质检通过，无需重出`);
      return;
    }
    const results = await runGenerationQueue("逐镜生成", plan.jobs);
    if (!results) return;
    logClient("逐镜生成", `${plan.jobs.length} 镜单独生成，成功 ${results.size}，跳过已通过 ${plan.skippedPassed}`);
    showNotice(
      `逐镜生成完成 ${results.size}/${plan.jobs.length} 镜${plan.skippedPassed ? `，已通过的 ${plan.skippedPassed} 镜跳过` : ""}；逐镜验收后标质检结论，需修复的只重出该镜`,
    );
  };
  // Pipeline: merged export with transitions/subtitles/audio mix.
  const exportFilm = async () => {
    if (filmExporting || shots.length === 0) return;
    const filename = exportFileName(boardName || "画布", "成片", "mp4");
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setFilmExporting(true);
    try {
      const adj = buildAdjacency(nodes, edges);
      const audios = shots.flatMap((shot) =>
        linkedFromAdjacency(adj, shot.id, ["audio"]).map((audio) => ({
          id: audio.id, title: audio.title, data: audio.data,
          shotId: shot.id, url: audio.imageUrl,
        })));
      const film = await exportMergedFilm(
        await Promise.all(shots.map(async (shot) => ({
          id: shot.id, title: shot.title, data: shot.data,
          imageUrl: shotImageNode(shot, nodes, edges)?.imageUrl ?? null,
          videoUrl: shot.data.genVideoKey
            ? (await api.getShotVideoUrl({ nodeId: shot.id }).catch(() => ({ url: "" }))).url || null
            : null,
        }))),
        audios,
      );
      const actualName = filename.replace(/\.mp4$/, `.${film.ext}`);
      const result = await saveBlob(film.blob, actualName, target);
      logClient("合并导出成片", `${shots.length} 镜 · ${film.totalSec} 秒 · ${result.filename}`);
      showNotice(saveNoticeText(result, `${shots.length} 镜合并 · ${film.totalSec} 秒 · 转场字幕配乐音效已混音`));
    } catch (e) {
      showNotice(e instanceof Error ? e.message : "合并导出失败，请再试一次");
    } finally {
      setFilmExporting(false);
    }
  };
  return (
    <>
        {showTimeline && (
          <TimelinePanel
            shots={shots}
            nodes={nodes}
            edges={edges}
            selectedId={selectedId}
            readOnly={readOnly}
            onSelect={(shot) => focusNode(shot)}
            onMove={(shot, dir) => moveShotInTimeline(shot, dir)}
            onReorder={(ordered) => reorderShots(ordered)}
            onPreview={() => setTimelinePreview(true)}
            onExportSrt={() => void exportSubtitles()}
            onExportAss={() => void exportSubtitlesAss()}
            onUpdateShotData={(shot, patch) =>
              updateNode.mutate({ id: shot.id, data: { ...shot.data, ...patch } })}
            onApplySubtitleStyle={(styleKey) =>
              batchUpdateNodes.mutate({
                updates: shots.map((s) => ({
                  id: s.id,
                  data: { ...s.data, subtitleStyle: styleKey },
                })),
              })}
            onApplySubtitleSize={(sizeKey) =>
              batchUpdateNodes.mutate({
                updates: shots.map((s) => ({
                  id: s.id,
                  data: { ...s.data, subtitleSize: sizeKey },
                })),
              })}
            onExportEditList={() => void exportEditList()}
            onExportStoryboardBatch={() => void exportStoryboardBatch()}
            onApplyMusic={(targets, soundLine) => {
              batchUpdateNodes.mutate({
                updates: targets.map((s) => ({ id: s.id, data: { ...s.data, sound: soundLine } })),
              });
              showNotice(`配乐建议已写入 ${targets.length} 个镜头的音效/配乐，分镜导出会带上`);
            }}
            onGenerateShots={() => void generateShots()}
            onVideoGenShots={() => setShowVideoGen(true)}
            onExportFilm={() => void exportFilm()}
            filmExporting={filmExporting}
            boardName={boardName}
            showNotice={showNotice}
            onAddShot={() => addNode("shot")}
            onBatchShotData={(updates) =>
              batchUpdateNodes.mutate({
                updates: updates.map(({ shot, patch }) => ({
                  id: shot.id,
                  data: { ...shot.data, ...patch },
                })),
              })}
            onCreateFilmShots={(segments) => {
              const shotsNow = shots;
              const baseSeq = shotsNow.reduce(
                (max, shot) => Math.max(max, Number(shot.data.seq) || 0),
                shotsNow.length,
              );
              const startX = shotsNow.length
                ? Math.min(...shotsNow.map((shot) => shot.x))
                : 0;
              const startY = shotsNow.length
                ? Math.max(...shotsNow.map((shot) => shot.y + shot.h)) + 60
                : 0;
              segments.forEach((segment, i) => {
                addNode(
                  "shot",
                  { x: startX + i * 328 + 144, y: startY + 165 },
                  {
                    title: `镜头 ${String(baseSeq + i + 1).padStart(2, "0")}`,
                    data: {
                      seq: String(baseSeq + i + 1),
                      dialogue: segment.dialogue,
                      duration: `${segment.durationSec} 秒`,
                    },
                  },
                );
              });
              showNotice(
                `图文成片：已生成 ${segments.length} 个镜头接在时间线末尾，补画面和主体就能生成`,
              );
            }}
            onClose={() => setShowTimeline(false)}
          />
        )}
        {showVideoGen && (
          <VideoGenDialog
            shots={shots}
            nodes={nodes}
            edges={edges}
            showNotice={showNotice}
            onClose={() => setShowVideoGen(false)}
          />
        )}
        {timelinePreview && shots.length > 0 && (
          <TimelinePreview
            shots={shots}
            nodes={nodes}
            edges={edges}
            onSelect={(shot) => focusNode(shot)}
            onClose={() => setTimelinePreview(false)}
          />
        )}

        {/* Minimap */}
        {showMinimap && !showTimeline && nodes.length > 0 && (
          <Minimap
            nodes={nodes}
            viewport={viewport}
            canvasW={canvasSize.w}
            canvasH={canvasSize.h}
            selectedId={selectedId}
            selectedIds={selectedIds}
            onJump={(wx, wy) => {
              const el = canvasRef.current;
              if (!el) return;
              animateViewport({
                k: viewport.k,
                x: el.clientWidth / 2 - wx * viewport.k,
                y: el.clientHeight / 2 - wy * viewport.k,
              });
            }}
          />
        )}
    </>
  );
}, makeChromePropsEqual({
  ignoreViewportIf: (p) => p.showTimeline === true,
}));
