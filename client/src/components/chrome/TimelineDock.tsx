// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { sortedShots } from "../../lib/node-utils";
import { type CanvasEdge, type CanvasNode, type Viewport } from "../../lib/types";
import { Minimap } from "../panels/Minimap";
import { TimelinePanel, TimelinePreview } from "../panels/TimelinePanel";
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
}) {
  const {
    addNode, animateViewport, canvasRef, canvasSize, edges, exportEditList, exportStoryboardBatch, showNotice,
    exportSubtitles, exportSubtitlesAss, boardName, updateNode, batchUpdateNodes, focusNode, moveShotInTimeline, nodes, readOnly, reorderShots,
    selectedId, selectedIds, setShowTimeline, setTimelinePreview, showMinimap, showTimeline,
    timelinePreview, viewport,
  } = props;
  return (
    <>
        {showTimeline && (
          <TimelinePanel
            shots={sortedShots(nodes)}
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
                updates: sortedShots(nodes).map((s) => ({
                  id: s.id,
                  data: { ...s.data, subtitleStyle: styleKey },
                })),
              })}
            onApplySubtitleSize={(sizeKey) =>
              batchUpdateNodes.mutate({
                updates: sortedShots(nodes).map((s) => ({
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
              const shots = sortedShots(nodes);
              const baseSeq = shots.reduce(
                (max, shot) => Math.max(max, Number(shot.data.seq) || 0),
                shots.length,
              );
              const startX = shots.length
                ? Math.min(...shots.map((shot) => shot.x))
                : 0;
              const startY = shots.length
                ? Math.max(...shots.map((shot) => shot.y + shot.h)) + 60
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
        {timelinePreview && sortedShots(nodes).length > 0 && (
          <TimelinePreview
            shots={sortedShots(nodes)}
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
}, chromePropsEqual);
