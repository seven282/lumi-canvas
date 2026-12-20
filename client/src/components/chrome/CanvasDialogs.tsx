// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { boardStateKey, type ExportScope } from "../../lib/app-shared";
import { stableDataHash, type OfflineQueueEntry } from "../../lib/reliability";
import { hasCardImage } from "../../lib/card-layers";
import { referenceNodeFor } from "../../lib/image-tools";
import { isLocked } from "../../lib/node-utils";
import { CardTemplatesPanel } from "../panels/BoardMenu";
import { DataPanel } from "../panels/DataPanel";
import { StoryProjectDialog, VariantPicker, BatchEditDialog, MultiAngleDialog } from "../panels/GenerateDialogs";
import { HistoryPanel, ImagePreview } from "../panels/HistoryPanel";
import { ImageEditor } from "../panels/ImageEditor";
import { ImageRefineDialog } from "../panels/ImageRefineDialog";
import { PngExportDialog } from "../panels/PngExportDialog";
import { UiDesignEditor, serializeDesign, UiGenerateDialog, PrototypePreview, parseDesign } from "../panels/UiDesign";
import { type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";
import { type Dispatch, type SetStateAction } from "react";
import { collectionCounts } from "../../lib/collections";
import { type BatchDialogMode, type CanvasNode, type CanvasEdge } from "../../lib/types";
import type { AutoBackupPrefs } from "../../lib/prefs";
import { applyNodeEdgePatch, type PatchBoard } from "../../lib/board-patch";

export const CanvasDialogs = memo(function CanvasDialogs(props: {
  activeBoard: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; } | null;
  activeBoardId: number | null;
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  angleNodeId: number | null;
  refineNodeId: number | null;
  setRefineNodeId: Dispatch<SetStateAction<number | null>>;
  autoBackup: AutoBackupPrefs;
  batchDialog: BatchDialogMode | null;
  batchUpdateNodes: UseMutationResult<{ ok: true; }, Error, { updates: { id: number; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; title?: string | undefined; color?: "orange" | "lime" | "blue" | "rose" | "violet" | "sand" | "teal" | "indigo" | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }[]; }, unknown>;
  boardOpenMs: number | null;
  centerWorld: () => { x: number; y: number; };
  copyNodePack: (node: CanvasNode) => Promise<void>;
  createAngleSlots: (character: CanvasNode) => Promise<Record<string, string>>;
  createSnapshot: UseMutationResult<{ snapshot: { id: number; boardId: number; name: string; kind: "auto" | "manual" | "before-restore"; nodeCount: number; edgeCount: number; createdAt: string; }; created: boolean; }, Error, string, unknown>;
  dataPanel: "trash" | "activity" | "backup" | "ops" | null;
  deleteSnapshot: UseMutationResult<{ ok: true; deleted: boolean; }, Error, number, unknown>;
  detectDuplicates: () => Promise<void>;
  edges: CanvasEdge[];
  exportBusy: string | null;
  exportZip: (scope?: ExportScope | undefined, opts?: { directDownload?: boolean | undefined; } | undefined) => Promise<boolean>;
  focusNode: (node: CanvasNode) => void;
  imageEditId: number | null;
  imageEditTab: "text" | "crop" | "upscale" | "annotate";
  invalidateBoard: (reason: string) => void;
  invalidateWorkspace: () => void;
  patchBoard: PatchBoard;
  logClient: (action: string, detail: string) => void;
  markFreshNode: (id: number) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  offlineQueue: OfflineQueueEntry[];
  openImageEditor: (id: number, tab?: "text" | "crop" | "upscale" | "annotate") => void;
  openPngExport: (id: number, mode?: "transparent" | "original") => void;
  pngExportId: number | null;
  pngExportMode: "transparent" | "original";
  previewId: number | null;
  prototypeStartId: number | null;
  readOnly: boolean;
  replayQueue: () => Promise<void>;
  restoreSnapshot: UseMutationResult<{ nodeCount: number; edgeCount: number; }, Error, number, unknown>;
  revealSpot: (x: number, y: number, w: number, h: number) => void;
  runMultiAngle: (source: CanvasNode, angleKeys: string[]) => Promise<void>;
  saveAutoBackup: (next: AutoBackupPrefs) => void;
  selectedNodes: CanvasNode[];
  serverNodes: CanvasNode[];
  setAngleNodeId: Dispatch<SetStateAction<number | null>>;
  setBatchDialog: Dispatch<SetStateAction<BatchDialogMode | null>>;
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setDataPanel: Dispatch<SetStateAction<"trash" | "activity" | "backup" | "ops" | null>>;
  setImageEditId: Dispatch<SetStateAction<number | null>>;
  setPngExportId: Dispatch<SetStateAction<number | null>>;
  setPreviewId: Dispatch<SetStateAction<number | null>>;
  setPrototypeStartId: Dispatch<SetStateAction<number | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setShowHistory: Dispatch<SetStateAction<boolean>>;
  setShowStory: Dispatch<SetStateAction<boolean>>;
  setShowTemplates: Dispatch<SetStateAction<boolean>>;
  setShowUiGenerate: Dispatch<SetStateAction<boolean>>;
  setUiEditorId: Dispatch<SetStateAction<number | null>>;
  setVariantNodeId: Dispatch<SetStateAction<number | null>>;
  showHistory: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showStory: boolean;
  showTemplates: boolean;
  smoothMode: boolean;
  showUiGenerate: boolean;
  snapshotsQuery: UseQueryResult<{ snapshots: { id: number; boardId: number; name: string; kind: "auto" | "manual" | "before-restore"; nodeCount: number; edgeCount: number; createdAt: string; }[]; total: number; }, Error>;
  toggleSmoothMode: (on: boolean) => void;
  uiEditorId: number | null;
  updateNode: UseMutationResult<{ ok: true; updatedAt: string; }, Error, { id: number; title?: string | undefined; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; color?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }, unknown>;
  variantInstruction: string;
  variantNodeId: number | null;
  visibleNodes: CanvasNode[];
}) {
  const {
    activeBoard, activeBoardId, addNode, angleNodeId, refineNodeId, setRefineNodeId, autoBackup, batchDialog,
    batchUpdateNodes, boardOpenMs, centerWorld, copyNodePack, createAngleSlots, createSnapshot,
    dataPanel, deleteSnapshot, detectDuplicates, edges, exportBusy, exportZip,
    focusNode, imageEditId, imageEditTab, invalidateBoard, invalidateWorkspace, patchBoard, logClient, markFreshNode,
    nodeById, nodes, offlineQueue, openImageEditor, openPngExport, pngExportId,
    pngExportMode, previewId, prototypeStartId, readOnly, replayQueue, restoreSnapshot,
    revealSpot, runMultiAngle, saveAutoBackup, selectedNodes, serverNodes, setAngleNodeId,
    setBatchDialog, setBoardId, setDataPanel, setImageEditId, setPngExportId, setPreviewId,
    setPrototypeStartId, setSelectedEdgeId, setSelectedId, setShowHistory, setShowStory, setShowTemplates,
    setShowUiGenerate, setUiEditorId, setVariantNodeId, showHistory, showNotice, showStory,
    showTemplates, showUiGenerate, smoothMode, snapshotsQuery, toggleSmoothMode, uiEditorId,
    updateNode, variantInstruction, variantNodeId, visibleNodes,
  } = props;
  return (
    <>
        {/* Version history */}
        {showHistory && (
          <HistoryPanel
            snapshots={snapshotsQuery.data?.snapshots ?? []}
            total={snapshotsQuery.data?.total}
            loading={snapshotsQuery.isPending}
            loadError={snapshotsQuery.isError}
            onRetryLoad={() => void snapshotsQuery.refetch()}
            saving={createSnapshot.isPending}
            restoring={restoreSnapshot.isPending}
            onClose={() => setShowHistory(false)}
            onSaveManual={(name) => createSnapshot.mutate(name)}
            onRestore={(id) => restoreSnapshot.mutate(id)}
            onDelete={(id) => deleteSnapshot.mutate(id)}
            currentNodes={nodes.map((n) => ({
              id: n.id, title: n.title, kind: n.kind,
              x: n.x, y: n.y, w: n.w, h: n.h,
              hash: stableDataHash(n.data), imageBlobKey: n.imageBlobKey,
            }))}
          />
        )}

        {/* Image preview */}
        {previewId != null && (
          <ImagePreview
            nodes={nodes.filter((n) => hasCardImage(n))}
            currentId={previewId}
            onSelect={setPreviewId}
            onClose={() => setPreviewId(null)}
            onCopy={(n) => void copyNodePack(n)}
            onNotice={showNotice}
            onFocus={(n) => {
              setPreviewId(null);
              focusNode(n);
            }}
            onEdit={
              readOnly
                ? undefined
                : (n) => {
                    setPreviewId(null);
                    openImageEditor(n.id);
                  }
            }
            onExportPng={(n) => {
              setPreviewId(null);
              openPngExport(n.id);
            }}
          />
        )}

        {/* One-sentence AI project */}
        {showStory && (
          <StoryProjectDialog
            onClose={() => setShowStory(false)}
            showNotice={showNotice}
            onCreated={(id, name, nodeCount) => {
              setShowStory(false);
              // New board (151): only the project list is stale.
              invalidateWorkspace();
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
              showNotice(
                `AI 已建好「${name}」：人物与分镜卡排好了（${nodeCount} 张），逐张检查改好再生成`,
              );
            }}
          />
        )}

        {/* Multi-variant picker */}
        {variantNodeId != null &&
          (() => {
            const target = nodeById.get(variantNodeId);
            if (!target) return null;
            return (
              <VariantPicker
                node={target}
                referenceNode={referenceNodeFor(target, nodes, edges)}
                initialInstruction={variantInstruction}
                locked={isLocked(target)}
                onClose={() => setVariantNodeId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                patchBoard={patchBoard}
                onPlaced={(id) => setSelectedId(id)}
              />
            );
          })()}

        {batchDialog && selectedNodes.length > 1 && (
          <BatchEditDialog
            mode={batchDialog}
            nodes={selectedNodes}
            collections={collectionCounts(nodes).map((c) => c.name)}
            onClose={() => setBatchDialog(null)}
            onExtended={(created) => {
              if (!patchBoard(
                (old) => applyNodeEdgePatch(old, { nodes: created }),
                1,
              )) invalidateBoard("no-cache-fallback");
              showNotice(`已延展出 ${created.length} 张平台尺寸副本，排在选区右侧`);
              logClient("批量套版/尺寸延展", `${created.length} 张副本`);
            }}
            onApply={(updates) => {
              batchUpdateNodes.mutate({ updates });
              const label = batchDialog === "smart-name" ? "智能命名" : batchDialog === "rename" ? "批量重命名" : batchDialog === "collection" ? "加入收藏夹" : batchDialog === "color" ? "颜色标记" : batchDialog === "resize" ? "尺寸批量调整" : "批量打标签";
              showNotice(batchDialog === "smart-name" ? `已智能命名 ${updates.length} 张卡` : batchDialog === "rename" ? `已重命名 ${updates.length} 张卡` : batchDialog === "collection" ? `已把 ${updates.length} 张卡加入收藏夹` : batchDialog === "color" ? `已给 ${updates.length} 张卡打颜色标记，看卡片标题前的色点` : batchDialog === "resize" ? `已调整 ${updates.length} 张卡的尺寸` : `已更新 ${updates.length} 张卡的标签`);
              logClient(label, `${updates.length} 张卡`);
            }}
          />
        )}
        {angleNodeId != null && (() => {
          const target = nodeById.get(angleNodeId);
          if (!target) return null;
          return (
            <MultiAngleDialog
              node={target}
              referenceNode={referenceNodeFor(target, nodes, edges)}
              onClose={() => setAngleNodeId(null)}
              onCreateSlots={() => void createAngleSlots(target)}
              onRun={(keys) => void runMultiAngle(target, keys)}
            />
          );
        })()}

        {/* 图片精修 (v1.4.2): 反推 / 宫格 / 三视图预设 / 拆图层 */}
        {refineNodeId != null && (() => {
          const target = nodeById.get(refineNodeId);
          if (!target || !target.imageUrl) return null;
          return (
            <ImageRefineDialog
              key={target.id}
              node={target}
              onClose={() => setRefineNodeId(null)}
              showNotice={showNotice}
              invalidate={invalidateBoard}
                patchBoard={patchBoard}
              onSelectNode={(id) => setSelectedId(id)}
              onRunViews={(keys) => void runMultiAngle(target, keys)}
            />
          );
        })()}

        {/* Image editor */}
        {imageEditId != null &&
          (() => {
            const target = nodeById.get(imageEditId);
            if (!target || !target.imageUrl) return null;
            return (
              <ImageEditor
                key={`${target.id}-${imageEditTab}`}
                node={target}
                initialTab={imageEditTab}
                locked={isLocked(target)}
                onClose={() => setImageEditId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                patchBoard={patchBoard}
                onSelectNode={(id) => setSelectedId(id)}
              />
            );
          })()}

        {/* Single-image PNG export / fine cutout */}
        {pngExportId != null &&
          (() => {
            const target = nodeById.get(pngExportId);
            if (!target || !target.imageUrl) return null;
            return (
              <PngExportDialog
                key={`${target.id}-${pngExportMode}`}
                node={target}
                initialMode={pngExportMode}
                canSave={!readOnly}
                onClose={() => setPngExportId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                patchBoard={patchBoard}
                onSelectNode={(id) => setSelectedId(id)}
                onLog={logClient}
              />
            );
          })()}

        {/* Trash / activity / backup */}
        {dataPanel && (
          <DataPanel
            tab={dataPanel}
            onTab={setDataPanel}
            onClose={() => setDataPanel(null)}
            activeBoardId={activeBoardId}
            activeBoardName={activeBoard?.name ?? ""}
            showNotice={showNotice}
            invalidate={invalidateBoard}
            onSwitchBoard={(id) => {
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
            }}
            autoBackup={autoBackup}
            onAutoBackupChange={(patch) =>
              saveAutoBackup({ ...autoBackup, ...patch })
            }
            onBackupNow={() => {
              // Success-only bookkeeping (item 100), same as
              // auto-backup: a failed pack must not read as
              // backed up.
              void exportZip().then((ok) => {
                const now = Date.now();
                if (ok) {
                  saveAutoBackup({
                    ...autoBackup,
                    lastAt: now,
                    lastAttemptAt: now,
                    lastKey:
                      activeBoardId != null
                        ? `${activeBoardId}:${boardStateKey({ nodes: serverNodes, edges })}`
                        : autoBackup.lastKey,
                  });
                  logClient("手动备份", `「${activeBoard?.name ?? "项目"}」资产包 ZIP 已下载到设备`);
                } else {
                  saveAutoBackup({
                    ...autoBackup,
                    lastAttemptAt: now,
                    lastErrorAt: now,
                  });
                  logClient("手动备份失败", `「${activeBoard?.name ?? "项目"}」资产包没打包成功`);
                }
              });
            }}
            backupBusy={exportBusy != null}
            offlineQueueCount={offlineQueue.length}
            onSyncNow={() => void replayQueue()}
            perf={{
              openMs: boardOpenMs,
              nodeCount: nodes.length,
              imageCount: nodes.filter((n) => hasCardImage(n)).length,
              visibleCount: visibleNodes.length,
              smoothMode,
            }}
            onToggleSmoothMode={toggleSmoothMode}
            onDetectDuplicates={() => { setDataPanel(null); void detectDuplicates(); }}
            readOnly={readOnly}
          />
        )}

        {/* Saved card templates （更多工具 → 卡片模板） */}
        {showTemplates && (
          <CardTemplatesPanel
            activeBoardId={activeBoardId}
            templateSpot={() => {
              const c = centerWorld();
              return { x: c.x - 140, y: c.y - 160 };
            }}
            onApplied={(node) => {
              setSelectedId(node.id);
              markFreshNode(node.id);
              revealSpot(node.x, node.y, node.w, node.h);
            }}
            onClose={() => setShowTemplates(false)}
            invalidate={invalidateBoard}
            patchBoard={patchBoard}
            showNotice={showNotice}
          />
        )}

        {/* UI design mode: Figma-style editor + AI generate */}
        {uiEditorId != null && nodeById.get(uiEditorId)?.kind === "ui" && (
          <UiDesignEditor
            nodeId={uiEditorId}
            title={nodeById.get(uiEditorId)?.title ?? "UI 设计"}
            designJson={nodeById.get(uiEditorId)?.data.uiDesign ?? ""}
            readOnly={readOnly}
            flowTargets={nodes
              .filter((n) => n.kind === "ui" && n.id !== uiEditorId)
              .map((n) => ({ nodeId: n.id, title: n.title || "UI 画板", design: parseDesign(n.data.uiDesign ?? "") }))}
            onSave={async (design) => {
              const node = nodeById.get(uiEditorId);
              if (!node) return;
              await updateNode.mutateAsync({
                id: node.id,
                title: design.name.slice(0, 80) || node.title,
                data: { ...node.data, uiDesign: serializeDesign(design) },
                ...(node.w !== design.frame.w || node.h !== design.frame.h
                  ? { w: design.frame.w, h: design.frame.h }
                  : {}),
              });
            }}
            onClose={() => setUiEditorId(null)}
            showNotice={showNotice}
          />
        )}
        {showUiGenerate && (
          <UiGenerateDialog
            onCreated={(title, design) => {
              setShowUiGenerate(false);
              addNode("ui", undefined, {
                title: title.slice(0, 80) || "UI 设计",
                w: design.frame.w,
                h: design.frame.h,
                data: { uiDesign: serializeDesign(design) },
              });
              showNotice("UI 已生成，点顶栏打开编辑器");
            }}
            onClose={() => setShowUiGenerate(false)}
            showNotice={showNotice}
          />
        )}

        {/* Prototype preview: multi-board flow, tap to jump */}
        {prototypeStartId != null && (
          <PrototypePreview
            screens={nodes
              .filter((n) => n.kind === "ui")
              .map((n) => ({
                nodeId: n.id,
                title: n.title || "UI 画板",
                design: parseDesign(n.data.uiDesign),
              }))}
            startNodeId={prototypeStartId}
            flowEdges={edges
              .filter((e) =>
                nodeById.get(e.fromId)?.kind === "ui" &&
                nodeById.get(e.toId)?.kind === "ui",
              )
              .map((e) => ({ fromId: e.fromId, toId: e.toId, label: e.label ?? "" }))}
            onClose={() => setPrototypeStartId(null)}
            onLocate={(id) => {
              setPrototypeStartId(null);
              const target = nodeById.get(id);
              if (target) focusNode(target);
            }}
          />
        )}
    </>
  );
}, chromePropsEqual);
