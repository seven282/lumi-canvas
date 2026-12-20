// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { GENERATABLE_KINDS, type ContextMenuState, type ExportScope } from "../../lib/app-shared";
import { clamp } from "../../lib/primitives";
import { hasCardImage } from "../../lib/card-layers";
import { referencePayloadFor, referenceNodeFor } from "../../lib/image-tools";
import { KIND_META } from "../../lib/kind-meta";
import { isFavorite, isPinned, isLayerLocked } from "../../lib/node-utils";
import { cardStatusOf, nextCardStatus, type CardStatusKey } from "../../lib/card-status";
import { dueLabel, duePresets } from "../../lib/card-due";
import { ContextMenuItem } from "../ui";
import { type UseMutationResult } from "@tanstack/react-query";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode, type CanvasEdge } from "../../lib/types";

export const ContextMenu = memo(function ContextMenu(props: {
  addCommentFor: (target: CanvasNode) => Promise<void>;
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  canvasRef: RefObject<HTMLDivElement | null>;
  canvasSize: { w: number; h: number; };
  contextMenu: ContextMenuState | null;
  copyNodePack: (node: CanvasNode) => Promise<void>;
  createFrameAround: (targets: CanvasNode[]) => void;
  deleteEdge: UseMutationResult<{ ok: true; }, Error, number, unknown>;
  deleteSelection: () => void;
  detectDuplicates: () => Promise<void>;
  duplicateSelection: () => void;
  edges: CanvasEdge[];
  exportTransparentZip: (targets: CanvasNode[]) => Promise<void>;
  exportZip: (scope?: ExportScope | undefined, opts?: { directDownload?: boolean | undefined; } | undefined) => Promise<boolean>;
  fitAll: (animate?: boolean) => void;
  generateFromCard: UseMutationResult<{ node: CanvasNode; generationId: number; referenceUsed: boolean; }, Error, { sourceNodeId: number; instruction?: string | undefined; orientation?: "square" | "landscape" | "portrait" | undefined; reference?: { dataBase64: string; mimeType: "image/png" | "image/jpeg"; title?: string | undefined; } | undefined; styleReference?: { dataBase64: string; mimeType: "image/png" | "image/jpeg"; title?: string | undefined; } | undefined; styleRefWeight?: number | undefined; titleOverride?: string | undefined; }, void>;
  groupScopeOf: (frame: CanvasNode) => ExportScope;
  lockGuidesFor: (node: CanvasNode) => void;
  clearLockedGuides: () => void;
  lockedGuideCount: number;
  moveLayer: (node: CanvasNode, mode: "top" | "up" | "down" | "bottom") => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  openImageEditor: (id: number, tab?: "text" | "crop" | "upscale" | "annotate") => void;
  openPngExport: (id: number, mode?: "transparent" | "original") => void;
  pasteClipboard: () => void;
  pickImageFor: (nodeId: number | null) => void;
  runBatchGenerate: (targets: CanvasNode[]) => Promise<void>;
  selectedIds: number[];
  selectedNodes: CanvasNode[];
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setDataPanel: Dispatch<SetStateAction<"trash" | "activity" | "backup" | "ops" | null>>;
  setPreviewId: Dispatch<SetStateAction<number | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelection: (ids: number[], primary?: number | null | undefined) => void;
  setShowStory: Dispatch<SetStateAction<boolean>>;
  setVariantInstruction: Dispatch<SetStateAction<string>>;
  setVariantNodeId: Dispatch<SetStateAction<number | null>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  tidyLayout: (mode?: "type" | "grid" | "rows") => void;
  toggleFavorite: (targets: CanvasNode[]) => void;
  toggleLayerLock: (node: CanvasNode) => void;
  togglePin: (targets: CanvasNode[]) => void;
  setCardStatus: (targets: CanvasNode[], status: CardStatusKey | "") => void;
  setCardDue: (targets: CanvasNode[], due: string) => void;
  uploadSpotRef: RefObject<{ x: number; y: number; } | null>;
}) {
  const {
    addCommentFor, addNode, canvasRef, canvasSize, contextMenu, copyNodePack,
    createFrameAround, deleteEdge, deleteSelection, detectDuplicates, duplicateSelection, edges,
    clearLockedGuides, exportTransparentZip, exportZip, fitAll, generateFromCard, groupScopeOf, lockGuidesFor, lockedGuideCount, moveLayer,
    nodeById, nodes, openImageEditor, openPngExport, pasteClipboard, pickImageFor,
    runBatchGenerate, selectedIds, selectedNodes, setConnectFromId, setContextMenu, setDataPanel,
    setPreviewId, setSelectedEdgeId, setSelectedId, setSelection, setShowStory, setVariantInstruction,
    setVariantNodeId, showNotice, tidyLayout, toggleFavorite, toggleLayerLock, togglePin, setCardStatus, setCardDue,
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
            <div
              role="menu"
              aria-label="画布菜单"
              className="glass-panel menu-panel scroll-fade-y menu-in absolute z-menu max-h-context overflow-y-auto"
              style={{
                left: clamp(
                  contextMenu.x -
                    (canvasRef.current?.getBoundingClientRect().left ?? 0),
                  8,
                  Math.max(8, canvasSize.w - 280),
                ),
                top: clamp(
                  contextMenu.y -
                    (canvasRef.current?.getBoundingClientRect().top ?? 0),
                  8,
                  Math.max(8, canvasSize.h - 360),
                ),
                transformOrigin: "0 0",
              }}
            >
              {(() => {
                const targetNode =
                  contextMenu.nodeId != null
                    ? (nodeById.get(contextMenu.nodeId) ?? null)
                    : null;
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
                      <p className="truncate px-3 pb-1 pt-2 text-xs font-medium text-[var(--dim)]" title={multi ? `已选 ${selectedIds.length} 张卡` : `${KIND_META[targetNode.kind].label}：${targetNode.title || "未命名"}`}>
                        {multi
                          ? `已选 ${selectedIds.length} 张卡`
                          : `${KIND_META[targetNode.kind].label}：${targetNode.title || "未命名"}`}
                      </p>
                      {hasCardImage(targetNode) && !multi && (
                        <ContextMenuItem
                          label="放大预览图片"
                          onClick={() => {
                            setPreviewId(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {!multi &&
                        (targetNode.kind === "character" ||
                          targetNode.kind === "shot" ||
                          targetNode.kind === "image" ||
                          targetNode.kind === "prompt") && (
                          <ContextMenuItem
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
                      {!multi &&
                        (targetNode.kind === "character" ||
                          targetNode.kind === "shot" ||
                          targetNode.kind === "image" ||
                          targetNode.kind === "prompt") && (
                          <ContextMenuItem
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
                      {!multi && hasCardImage(targetNode) && (
                        <ContextMenuItem
                          label="导出 PNG（原图 / 透明抠图）…"
                          onClick={() => {
                            openPngExport(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {multi &&
                        selectedNodes.some((n) =>
                          GENERATABLE_KINDS.includes(n.kind),
                        ) && (
                          <ContextMenuItem
                            label="批量出图所选卡片"
                            onClick={() => {
                              void runBatchGenerate(selectedNodes);
                              close();
                            }}
                          />
                        )}
                      {multi &&
                        selectedNodes.some((n) => hasCardImage(n)) && (
                          <ContextMenuItem
                            label="批量导出透明 PNG（ZIP）"
                            onClick={() => {
                              void exportTransparentZip(selectedNodes);
                              close();
                            }}
                          />
                        )}
                      {!multi && targetNode.kind !== "comment" && (
                        <ContextMenuItem
                          label="加批注"
                          onClick={() => {
                            void addCommentFor(targetNode);
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <ContextMenuItem
                          label="复制提示词"
                          onClick={() => {
                            void copyNodePack(targetNode);
                            close();
                          }}
                        />
                      )}
                      <ContextMenuItem
                        label={multi ? "复制所选卡片" : "复制这张卡"}
                        hint="Ctrl+D"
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
                          toggleFavorite(
                            multi ? selectedNodes : [targetNode],
                          );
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
                          togglePin(multi ? selectedNodes : [targetNode]);
                          close();
                        }}
                      />
                      {targetNode.kind === "frame" && !multi ? (
                        <ContextMenuItem
                          label="导出这一组（ZIP）"
                          onClick={() => {
                            void exportZip(groupScopeOf(targetNode));
                            close();
                          }}
                        />
                      ) : (
                        <ContextMenuItem
                          label="框成一组"
                          hint="F"
                          onClick={() => {
                            createFrameAround(
                              multi ? selectedNodes : [targetNode],
                            );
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
                          label="连线到另一张卡"
                          onClick={() => {
                            setConnectFromId(targetNode.id);
                            setSelectedId(targetNode.id);
                            showNotice("再点一张卡片，就把它们连起来");
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <>
                          <ContextMenuItem label="移到最上层" onClick={() => { moveLayer(targetNode, "top"); close(); }} />
                          <ContextMenuItem label="上移一层" onClick={() => { moveLayer(targetNode, "up"); close(); }} />
                          <ContextMenuItem label="下移一层" onClick={() => { moveLayer(targetNode, "down"); close(); }} />
                          <ContextMenuItem label="移到最下层" onClick={() => { moveLayer(targetNode, "bottom"); close(); }} />
                          <ContextMenuItem
                            label={isLayerLocked(targetNode) ? "解锁卡片" : "锁定卡片"}
                            onClick={() => { toggleLayerLock(targetNode); close(); }}
                          />
                        </>
                      )}
                      <ContextMenuItem
                        label={`状态标记：${cardStatusOf(targetNode.data)?.label ?? "未标记"}（点按切换）`}
                        onClick={() => {
                          setCardStatus(
                            multi ? selectedNodes : [targetNode],
                            nextCardStatus(targetNode.data),
                          );
                          close();
                        }}
                      />
                      <p className="px-3 pb-0.5 pt-1.5 text-xs font-medium text-[var(--dim)]">
                        截止日期{dueLabel(targetNode.data) ? `：${dueLabel(targetNode.data)}` : ""}
                      </p>
                      {duePresets().map((preset) => (
                        <ContextMenuItem
                          key={preset.key}
                          label={`截止：${preset.label}（${preset.due}）`}
                          onClick={() => {
                            setCardDue(multi ? selectedNodes : [targetNode], preset.due);
                            close();
                          }}
                        />
                      ))}
                      {dueLabel(targetNode.data) && (
                        <ContextMenuItem
                          label="清除截止日期"
                          onClick={() => {
                            setCardDue(multi ? selectedNodes : [targetNode], "");
                            close();
                          }}
                        />
                      )}
                      <ContextMenuItem
                        label={multi ? "删除所选卡片" : "删除这张卡"}
                        hint="Del"
                        danger
                        onClick={() => {
                          deleteSelection();
                          close();
                        }}
                      />
                    </>
                  );
                }
                return (
                  <>
                    <p className="px-3 pb-1 pt-2 text-xs font-medium text-[var(--dim)]">
                      {contextMenu.createOnly ? "在这里新建" : "新建卡片"}
                    </p>
                    <ContextMenuItem label="文字" hint="T" onClick={() => { addNode("text", at); close(); }} />
                    <ContextMenuItem label="图形（矩形）" onClick={() => { addNode("shape", at); close(); }} />
                    <ContextMenuItem label="UI 设计画板" onClick={() => { addNode("ui", at); close(); }} />
                    <ContextMenuItem label="主体卡" onClick={() => { addNode("subject", at); close(); }} />
                    <ContextMenuItem label="音频卡" onClick={() => { addNode("audio", at); close(); }} />
                    <ContextMenuItem label="Lottie 动画卡" onClick={() => { addNode("lottie", at); close(); }} />
                    <ContextMenuItem label="人物卡" onClick={() => { addNode("character", at); close(); }} />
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
                    <ContextMenuItem label="便签" onClick={() => { addNode("note", at); close(); }} />
                    <ContextMenuItem label="批注卡" onClick={() => { addNode("comment", at); close(); }} />
                    <ContextMenuItem label="分组框" onClick={() => { addNode("frame", at); close(); }} />
                    <ContextMenuItem label="IP-Adapter 节点" onClick={() => { addNode("ipadapter", at); close(); }} />
                    <ContextMenuItem label="InstantID 节点" onClick={() => { addNode("instantid", at); close(); }} />
                    {!contextMenu.createOnly && (
                      <>
                        <div aria-hidden="true" className="mx-2 my-1 h-px bg-[var(--border)]" />
                        <ContextMenuItem
                          label="粘贴"
                          hint="Ctrl+V"
                          onClick={() => {
                            pasteClipboard();
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="全选"
                          hint="Ctrl+A"
                          onClick={() => {
                            setSelection(nodes.map((n) => n.id));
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
                        <ContextMenuItem
                          label="按类型排齐"
                          onClick={() => {
                            tidyLayout("type");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="网格排版"
                          onClick={() => {
                            tidyLayout("grid");
                            close();
                          }}
                        />
                        {lockedGuideCount > 0 && (
                          <ContextMenuItem
                            label={`清除锁定参考线（${lockedGuideCount} 条）`}
                            onClick={() => { clearLockedGuides(); close(); }}
                          />
                        )}
                        <ContextMenuItem
                          label="检测重复图片"
                          onClick={() => {
                            void detectDuplicates();
                            close();
                          }}
                        />
                        <div aria-hidden="true" className="mx-2 my-1 h-px bg-[var(--border)]" />
                        <ContextMenuItem
                          label="一句话 AI 建项目"
                          onClick={() => {
                            setShowStory(true);
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="回收站"
                          onClick={() => {
                            setDataPanel("trash");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="操作记录"
                          onClick={() => {
                            setDataPanel("activity");
                            close();
                          }}
                        />
                      </>
                    )}
                  </>
                );
              })()}
            </div>
          </>
        )}
    </>
  );
}, chromePropsEqual);
