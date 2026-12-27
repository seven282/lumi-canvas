import { memo, type RefObject } from "react";
import { Divider } from "../ui/Feedback";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { type ContextMenuState, type ExportScope, type ShowNotice, type AddNodeFn, type SetSelectedId, type SetIdState, type ExportZipFn, type SetBoolState, type SetStringState, type NodeFn, type Setter, type VoidFn, type SetSelectionFn, type OpenPngExportFn, type OpenImageEditorFn, type SetContextMenuFn, type DataPanelKind, type CanvasRef, type MoveLayerFn, type DeleteEdgeMutation, type TidyLayoutFn, type RunBatchGenerateFn, type CopyNodePackFn, type PickForFn, type NodesFn, type SetCardStatusFn, type SetCardDueFn, type FitAllFn, type AsyncVoidFn } from "../../lib/app-shared";
import { clamp } from "../../lib/primitives";
import { CONNECT_HINT_NOTICE } from "../../lib/constants";
import { hasCardImage } from "../../lib/card-layers";
import { referencePayloadFor, referenceNodeFor } from "../../lib/image-tools";
import { KIND_META } from "../../lib/kind-meta";
import { CARD_ACTION, CARD_LAYER_ACTIONS, generateGate, layerGate, layerPositionOf, pasteGate } from "../../lib/card-actions";
import { isFavorite, isPinned } from "../../lib/node-utils";
import { cardStatusOf, nextCardStatus } from "../../lib/card-status";
import { dueLabel, duePresets } from "../../lib/card-due";
import { ContextMenuItem, MenuPanel } from "../ui/Menu";
import type { UseMutationResult } from "@tanstack/react-query";
import type { CanvasNode, CanvasEdge, NodeMap, Point, Size } from "../../lib/types";

export const ContextMenu = memo(function ContextMenu(props: {
  addCommentFor: (target: CanvasNode) => Promise<void>;
  addNode: AddNodeFn;
  canvasRef: CanvasRef;
  canvasSize: Size;
  contextMenu: ContextMenuState | null;
  copyNodePack: CopyNodePackFn;
  createFrameAround: NodesFn;
  deleteEdge: DeleteEdgeMutation;
  deleteSelection: VoidFn;
  detectDuplicates: AsyncVoidFn;
  duplicateSelection: VoidFn;
  edges: CanvasEdge[];
  exportTransparentZip: (targets: CanvasNode[]) => Promise<void>;
  exportZip: ExportZipFn;
  fitAll: FitAllFn;
  generatingId: number | null;
  clipboardEmpty: boolean;
  generateFromCard: UseMutationResult<{ node: CanvasNode; generationId: number; referenceUsed: boolean; }, Error, { sourceNodeId: number; instruction?: string | undefined; orientation?: "square" | "landscape" | "portrait" | undefined; reference?: { dataBase64: string; mimeType: "image/png" | "image/jpeg"; title?: string | undefined; } | undefined; styleReference?: { dataBase64: string; mimeType: "image/png" | "image/jpeg"; title?: string | undefined; } | undefined; styleRefWeight?: number | undefined; titleOverride?: string | undefined; }, void>;
  groupScopeOf: (frame: CanvasNode) => ExportScope;
  lockGuidesFor: NodeFn;
  clearLockedGuides: VoidFn;
  lockedGuideCount: number;
  moveLayer: MoveLayerFn;
  nodeById: NodeMap;
  nodes: CanvasNode[];
  openImageEditor: OpenImageEditorFn;
  openPngExport: OpenPngExportFn;
  pasteClipboard: VoidFn;
  pickImageFor: PickForFn;
  runBatchGenerate: RunBatchGenerateFn;
  selectedIds: number[];
  selectAllWhole: VoidFn;
  selectedNodes: CanvasNode[];
  setConnectFromId: SetIdState;
  setContextMenu: SetContextMenuFn;
  setDataPanel: Setter<DataPanelKind | null>;
  setPreviewId: SetIdState;
  setSelectedEdgeId: SetIdState;
  setSelectedId: SetSelectedId;
  setSelection: SetSelectionFn;
  setShowStory: SetBoolState;
  setVariantInstruction: SetStringState;
  setVariantNodeId: SetIdState;
  showNotice: ShowNotice;
  tidyLayout: TidyLayoutFn;
  toggleFavorite: NodesFn;
  toggleLayerLock: NodeFn;
  togglePin: NodesFn;
  setCardStatus: SetCardStatusFn;
  setCardDue: SetCardDueFn;
  uploadSpotRef: RefObject<Point | null>;
}) {
  const {
    addCommentFor, addNode, canvasRef, canvasSize, clipboardEmpty, contextMenu, generatingId,
    createFrameAround, deleteEdge, deleteSelection, duplicateSelection, edges,
    clearLockedGuides, fitAll, generateFromCard, lockGuidesFor, lockedGuideCount, moveLayer,
    nodeById, nodes, openImageEditor, pasteClipboard, pickImageFor,
    selectedIds, selectedNodes, setConnectFromId, setContextMenu,
    setPreviewId, setSelectedEdgeId, setSelectedId, setVariantInstruction,
    setVariantNodeId, showNotice, toggleFavorite, togglePin, setCardStatus, setCardDue,
    uploadSpotRef,
  } = props;
  return (
    <>
        {/* Context menu (right-click / double-click blank) */}
        {contextMenu && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 z-panel"
              onPointerDown={() => setContextMenu(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu(null);
              }}
            />
            <MenuPanel
              role="menu"
              aria-label="画布菜单"
              scroll className="max-h-context overflow-y-auto scroll-fade-y"
              style={{
                left: clamp(
                  contextMenu.x - (canvasRef.current?.getBoundingClientRect().left ?? 0),
                  8,
                  Math.max(8, canvasSize.w - 280),
                ),
                top: clamp(
                  contextMenu.y - (canvasRef.current?.getBoundingClientRect().top ?? 0),
                  8,
                  Math.max(8, canvasSize.h - 360),
                ),
                transformOrigin: "0 0",
              }}
            >
              {(() => {
                const targetNode =
                  contextMenu.nodeId != null ? (nodeById.get(contextMenu.nodeId) ?? null) : null;
                const close = () => setContextMenu(null);
                const at = { x: contextMenu.worldX, y: contextMenu.worldY };
                if (contextMenu.edgeId != null) {
                  return (
                    <>
                      <ContextMenuItem
                        label="编辑连线标签"
                        onClick={() => {
                          setSelectedEdgeId(contextMenu.edgeId);
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label="删除这条连线"
                        danger
                        onClick={() => {
                          if (contextMenu.edgeId != null) {
                            deleteEdge.mutate(contextMenu.edgeId);
                          }
                          close();
                        }}
                      />
                    </>
                  );
                }
                if (targetNode) {
                  const multi = selectedIds.length > 1;
                  return (
                    <>
                      <p className="truncate px-3 pb-1 pt-2 text-xs font-medium text-dim" title={multi ? `已选 ${selectedIds.length} 张卡` : `${KIND_META[targetNode.kind].label}：${targetNode.title || "未命名"}`} data-tooltip-text={multi ? `已选 ${selectedIds.length} 张卡` : `${KIND_META[targetNode.kind].label}：${targetNode.title || "未命名"}`}>
                        {multi
                          ? `已选 ${selectedIds.length} 张卡`
                          : `${KIND_META[targetNode.kind].label}：${targetNode.title || "未命名"}`}
                      </p>
                      {hasCardImage(targetNode) && !multi && (
                        <ContextMenuItem label={CARD_ACTION.preview.ariaLabel} onClick={() => { setPreviewId(targetNode.id); close(); }} />
                      )}
                      {!multi && generateGate(targetNode.kind, generatingId === targetNode.id).visible && (
                          <ContextMenuItem
                            disabled={generateGate(targetNode.kind, generatingId === targetNode.id).disabled}
                            hint={generatingId === targetNode.id ? "生成中" : undefined}
                            label={
                              targetNode.kind === "shot"
                                ? "一键生成分镜图"
                                : "AI 生成新图"
                            }
                            onClick={() => {
                              void (async () => {
                                generateFromCard.mutate({
                                  sourceNodeId: targetNode.id,
                                  instruction: "",
                                  reference: await referencePayloadFor(referenceNodeFor(targetNode, nodes, edges)),
                                });
                              })();
                              close();
                            }}
                          />
                        )}
                      {!multi && generateGate(targetNode.kind, generatingId === targetNode.id).visible && (
                          <ContextMenuItem
                            disabled={generateGate(targetNode.kind, generatingId === targetNode.id).disabled}
                            hint={generatingId === targetNode.id ? "生成中" : undefined}
                            label="多版本生成，九宫格挑选"
                            onClick={() => {
                              setVariantInstruction("");
                              setVariantNodeId(targetNode.id);
                              close();
                            }}
                          />
                        )}
                      {!multi && hasCardImage(targetNode) && (
                        <ContextMenuItem
                          label="编辑图片（裁剪 / 文字 / 圈注）"
                          onClick={() => {
                            openImageEditor(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {!multi && targetNode.kind !== "comment" && (
                        <ContextMenuItem label="加批注" onClick={() => { void addCommentFor(targetNode); close(); }} />
                      )}
                      {multi ? (
                        <ContextMenuItem
                          label="取消多选（批量操作在多选栏）"
                          onClick={() => { props.setSelection([]); close(); }}
                        />
                      ) : (
                        <>
                      <ContextMenuItem
                        label={CARD_ACTION.duplicate.label}
                        hint={CARD_ACTION.duplicate.hint}
                        onClick={() => {
                          duplicateSelection();
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label={
                          selectedNodes.some((n) => !isFavorite(n))
                            ? "收藏"
                            : "取消收藏"
                        }
                        onClick={() => {
                          toggleFavorite([targetNode]);
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label={
                          selectedNodes.some((n) => !isPinned(n))
                            ? "置顶（始终在最上面）"
                            : "取消置顶"
                        }
                        onClick={() => {
                          togglePin([targetNode]);
                          close();
                        }}
                      />
                      {(
                        <ContextMenuItem
                          label="框成一组"
                          hint="F"
                          onClick={() => {
                            createFrameAround([targetNode]);
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <ContextMenuItem
                          label="锁定参考线（此卡四边）"
                          onClick={() => { lockGuidesFor(targetNode); close(); }}
                        />
                      )}
                      {!multi && targetNode.kind !== "frame" && (
                        <ContextMenuItem
                          label={CARD_ACTION.connect.ariaLabel}
                          onClick={() => {
                            setConnectFromId(targetNode.id);
                            setSelectedId(targetNode.id);
                            showNotice(CONNECT_HINT_NOTICE);
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <>
                          {CARD_LAYER_ACTIONS.map((a) => {
                            const pos = layerPositionOf(nodes, targetNode.id);
                            const gate = layerGate(a.mode, pos.index, pos.total);
                            return (
                              <ContextMenuItem key={a.key} label={a.label} disabled={gate.disabled} hint={gate.disabled ? (a.mode === "top" || a.mode === "up" ? "已在最上层" : "已在最下层") : undefined} onClick={() => { moveLayer(targetNode, a.mode); close(); }} />
                            );
                          })}
                        </>
                      )}
                      <ContextMenuItem
                        label={`状态标记：${cardStatusOf(targetNode.data)?.label ?? "未标记"}（点按切换）`}
                        onClick={() => {
                          setCardStatus([targetNode], nextCardStatus(targetNode.data));
                          close();
                        }}
                      />
                      <p className="px-3 pb-0.5 pt-1.5 text-xs font-medium text-dim">
                        截止日期{dueLabel(targetNode.data) ? `：${dueLabel(targetNode.data)}` : ""}
                      </p>
                      {duePresets().map((preset) => (
                        <ContextMenuItem
                          key={preset.key}
                          label={`截止：${preset.label}（${preset.due}）`}
                          onClick={() => {
                            setCardDue([targetNode], preset.due);
                            close();
                          }}
                        />
                      ))}
                      {dueLabel(targetNode.data) && (
                        <ContextMenuItem
                          label="清除截止日期"
                          onClick={() => {
                            setCardDue([targetNode], "");
                            close();
                          }}
                        />
                      )}
                      <ContextMenuItem
                        label="删除这张卡"
                        hint="Del"
                        danger
                        onClick={() => {
                          deleteSelection();
                          close();
                        }}
                      />
                        </>
                      )}
                    </>
                  );
                }
                return (
                  <>
                    <p className="px-3 pb-1 pt-2 text-xs font-medium text-dim">
                      {contextMenu.createOnly ? "在这里新建" : "新建卡片"}
                    </p>
                    <ContextMenuItem label="文字" hint="T" onClick={() => { addNode("text", at); close(); }} />
                    <ContextMenuItem label="图形（矩形）" onClick={() => { addNode("shape", at); close(); }} />
                    <ContextMenuItem label="UI 设计画板" onClick={() => { addNode("ui", at); close(); }} />
                    <ContextMenuItem
                      label="上传参考图"
                      onClick={() => {
                        uploadSpotRef.current = at;
                        pickImageFor(null);
                        close();
                      }}
                    />
                    <ContextMenuItem label="镜头卡" onClick={() => { addNode("shot", at); close(); }} />
                    <ContextMenuItem label="提示词卡" onClick={() => { addNode("prompt", at); close(); }} />
                    {!contextMenu.createOnly && (
                      <>
                        <Divider className="mx-2" />
                        <ContextMenuItem
                          label="粘贴"
                          disabled={pasteGate(clipboardEmpty ? 0 : 1).disabled}
                          hint={clipboardEmpty ? "剪贴板为空" : "Ctrl+V"}
                          onClick={() => {
                            pasteClipboard();
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="全选"
                          hint="Ctrl+A"
                          onClick={() => {
                            props.selectAllWhole();
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="适应全部卡片"
                          hint="0"
                          onClick={() => {
                            fitAll();
                            close();
                          }}
                        />
                        {lockedGuideCount > 0 && (
                          <ContextMenuItem
                            label={`清除锁定参考线（${lockedGuideCount} 条）`}
                            onClick={() => { clearLockedGuides(); close(); }}
                          />
                        )}
                      </>
                    )}
                  </>
                );
              })()}
            </MenuPanel>
          </>
        )}
    </>
  );
}, chromePropsEqual);
