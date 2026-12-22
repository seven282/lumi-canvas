import { memo, useEffect, useMemo, useState, type RefObject } from "react";
import { makeChromePropsEqual } from "../../lib/memo-chrome";
import { sortedShots } from "../../lib/node-utils";
import { planShotGeneration } from "../../lib/shot-pipeline";
import { useFilmExport } from "../../hooks/useFilmExport";
import { ExportPreflight } from "../panels/timeline/ExportPreflight";
import type { ShowNotice, AddNodeFn, LogClient, RunGenerationQueueFn, SetBoolState, NodeFn, VoidFn } from "../../lib/app-shared";
import type { CanvasEdge, CanvasNode, Viewport, StringMap } from "../../lib/types";
import { Minimap } from "../panels/Minimap";
import { TimelinePreview } from "../panels/TimelinePreview";
import { EditorWorkspace } from "./EditorWorkspace";
import type { StudioAction } from "../../lib/studio";
import { VideoGenDialog } from "../panels/VideoGenDialog";

export const TimelineDock = memo(function TimelineDock(props: {
  addNode: AddNodeFn;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  canvasSize: { w: number; h: number; };
  edges: CanvasEdge[];
  exportEditList: () => Promise<void>;
  exportStoryboardBatch: () => Promise<void>;
  showNotice: ShowNotice;
  boardName: string;
  exportSubtitles: () => Promise<void>;
  exportSubtitlesAss: () => Promise<void>;
  updateNode: { mutate: (args: { id: number; data: StringMap }) => void };
  batchUpdateNodes: { mutate: (args: { updates: { id: number; data: StringMap }[] }) => void };
  focusNode: NodeFn;
  nodes: CanvasNode[];
  readOnly: boolean;
  reorderShots: (ordered: CanvasNode[]) => void;
  selectedId: number | null;
  selectedIds: number[];
  setShowTimeline: SetBoolState;
  setTimelinePreview: SetBoolState;
  showMinimap: boolean;
  toggleMinimap: VoidFn;
  zoomStep: (factor: number) => void;
  showTimeline: boolean;
  timelinePreview: boolean;
  viewport: Viewport;
  runGenerationQueue: RunGenerationQueueFn;
  logClient: LogClient;
  videoFocus: { shotId: number; nonce: number } | null;
  mutating: number; canUndo: boolean; canRedo: boolean;
  onUndo: () => void; onRedo: () => void;
  setSelectedId: (id: number) => void;
  onOpenAi: () => void;
  onStudioAction: (a: StudioAction, node: CanvasNode, shot?: CanvasNode, range?: [number, number]) => void;
  editorNode: CanvasNode | null;
  aiOpen?: boolean;
  deleteNodes: { mutate: (ids: number[]) => void };
}) {
  const {
    addNode, animateViewport, canvasRef, canvasSize, edges, exportEditList, exportStoryboardBatch, showNotice,
    exportSubtitles, exportSubtitlesAss, boardName, updateNode, batchUpdateNodes, focusNode, nodes, readOnly, reorderShots,
    selectedId, selectedIds, setShowTimeline, setTimelinePreview, showMinimap, toggleMinimap, zoomStep, showTimeline,
    timelinePreview, viewport, runGenerationQueue, logClient, videoFocus, mutating, canUndo, canRedo, onUndo, onRedo, setSelectedId, onOpenAi, onStudioAction, editorNode, deleteNodes,
  } = props;
  const shots = useMemo(() => sortedShots(nodes), [nodes]);
  const film = useFilmExport({ shots, nodes, edges, boardName, showNotice, logClient, });
  const [showVideoGen, setShowVideoGen] = useState(false);
  useEffect(() => { if (videoFocus) setShowVideoGen(true); }, [videoFocus]);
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
      `逐镜生成完成 ${results.size}/${plan.jobs.length} 镜`,
    );
  };
  return (
    <>
        {showTimeline && (
          <EditorWorkspace
            shots={shots} nodes={nodes} edges={edges}
            boardName={boardName} editorNode={editorNode}
            selectedId={selectedId} readOnly={readOnly}
            mutating={mutating > 0}
            canUndo={canUndo} canRedo={canRedo}
            onUndo={onUndo} onRedo={onRedo}
            onClose={() => setShowTimeline(false)}
            onSelect={(id) => setSelectedId(id)}
            onReorder={(ordered) => reorderShots(ordered)}
            onUpdateShotData={(shot, patch) =>
              updateNode.mutate({ id: shot.id,
                data: { ...shot.data, ...patch } })}
            onUpdateNodeData={(node, patch) =>
              updateNode.mutate({ id: node.id,
                data: { ...node.data, ...patch } })}
            onBatchShotData={(updates) =>
              batchUpdateNodes.mutate({ updates: updates.map(
                ({ shot, patch }) => ({ id: shot.id,
                  data: { ...shot.data, ...patch } })) })}
            onStudioAction={(a, shot, range) => {
              if (editorNode) onStudioAction(a, editorNode, shot, range);
            }}
            onExport={film.openPreflight} onOpenAi={onOpenAi} aiOpen={props.aiOpen}
            showNotice={showNotice}
            tools={{
              edges,
              onExportSrt: () => void exportSubtitles(),
              onExportAss: () => void exportSubtitlesAss(),
              onExportEditList: () => void exportEditList(),
              onExportStoryboardBatch: () => void exportStoryboardBatch(),
              onGenerateShots: () => void generateShots(),
              onVideoGenShots: () => setShowVideoGen(true),
              onAddShot: () => addNode("shot"),
              onPreview: () => setTimelinePreview(true),
              onBatchShotData: (updates) =>
                batchUpdateNodes.mutate({ updates: updates.map(
                  ({ shot, patch }) => ({ id: shot.id,
                    data: { ...shot.data, ...patch } })) }),
              onApplyMusic: (targets, soundLine) => {
                batchUpdateNodes.mutate({ updates: targets.map((s) =>
                  ({ id: s.id, data: { ...s.data, sound: soundLine } })) });
                showNotice(`配乐已写入 ${targets.length} 镜`);
              },
              onCreateFilmShots: (segments) => {
                const baseSeq = shots.reduce((max, shot) =>
                  Math.max(max, Number(shot.data.seq) || 0), shots.length);
                const startX = shots.length
                  ? Math.min(...shots.map((shot) => shot.x)) : 0;
                const startY = shots.length
                  ? Math.max(...shots.map((shot) => shot.y + shot.h)) + 60
                  : 0;
                segments.forEach((segment, i) => {
                  addNode("shot",
                    { x: startX + i * 328 + 144, y: startY + 165 },
                    { title: `镜头 ${String(baseSeq + i + 1).padStart(2, "0")}`,
                      data: { seq: String(baseSeq + i + 1),
                        dialogue: segment.dialogue,
                        duration: `${segment.durationSec} 秒` } });
                });
                showNotice(`图文成片：已生成 ${segments.length} 个镜头`);
              },
              onDeleteClip: (shot) => {
                // Ripple delete: followers close the gap (starts are
                // cumulative), card goes to trash, undo restores it.
                deleteNodes.mutate([shot.id]);
                showNotice("片段已波纹删除，后面的镜已前移");
              },
            }}
          />
        )}
        {film.open && (
          <ExportPreflight
            preflight={film.preflight} mode={film.mode}
            exporting={film.exporting} progress={film.progress}
            finalTitle={film.finalTitle}
            onMode={film.setMode}
            onExport={() => void film.exportFilm()}
            onCancelExport={film.cancelExport}
            onDownloadFinal={() => void film.downloadFinal()}
            onLocate={(shotId) => {
              const shot = shots.find((x) => x.id === shotId);
              if (shot) focusNode(shot);
              film.close();
            }}
            onClose={film.close}
          />
        )}
        {showVideoGen && (
          <VideoGenDialog
            focusShotId={videoFocus?.shotId ?? null}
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
            raised={props.aiOpen}
            nodes={nodes}
            viewport={viewport}
            canvasW={canvasSize.w}
            canvasH={canvasSize.h}
            selectedId={selectedId}
            selectedIds={selectedIds}
            onZoom={zoomStep}
            onClose={toggleMinimap}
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
}, makeChromePropsEqual({ ignoreViewportIf: (p) => p.showTimeline === true, }));
