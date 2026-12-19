// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ExportScope, type ContextMenuState } from "../../lib/app-shared";
import { clamp, hasCardImage, type OverlayLayer, type ShapeStyle } from "../../lib/core";
import { FIELDS } from "../../lib/fields";
import { KIND_META } from "../../lib/kind-meta";
import { edgeDisplayLabel, isPinned, frameMembers, slotFilledCount, sortedShots } from "../../lib/node-utils";
import { type TextStyle } from "../../lib/text-style";
import { type LockedGuide } from "../../lib/canvas-groups";
import { type CanvasEdge, type CanvasNode, type Kind, type SnapGuides, type Viewport } from "../../lib/types";
import { NodeCard } from "../canvas/NodeCard";
import { MenuItem } from "../ui";
import { type UseMutationResult } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { type RefObject, type PointerEvent, type Dispatch, type SetStateAction } from "react";

export function CanvasWorld(props: {
  activeBoardId: number | null;
  activeLayerId: string | null;
  canvasSize: { w: number; h: number; };
  commitTextEdit: (node: CanvasNode, raw: string) => void;
  connectFromId: number | null;
  connectPreview: { d: string; x2: number; y2: number; } | null;
  copyNodePack: (node: CanvasNode) => Promise<void>;
  deleteEdge: UseMutationResult<{ ok: true; }, Error, number, unknown>;
  deleteNode: UseMutationResult<{ ok: true; }, Error, number, unknown>;
  deleteNodes: UseMutationResult<{ deleted: number; }, Error, number[], unknown>;
  draggingId: number | null;
  duplicateNode: UseMutationResult<{ node: CanvasNode; }, Error, number, unknown>;
  edgeInsertId: number | null;
  edgeLabelDraft: string;
  edgePath: (edge: CanvasEdge) => { d: string; midX: number; midY: number; x2: number; y2: number; dir: number; } | null;
  editingTextId: number | null;
  exportCanvasPng: (scope?: ExportScope | undefined) => Promise<void>;
  exportLottieCard: (node: CanvasNode, format?: "json" | "html") => Promise<void>;
  exportMarkdown: (scope?: ExportScope | undefined) => Promise<void>;
  exportWorkflow: (scope?: ExportScope | undefined) => Promise<void>;
  exportZip: (scope?: ExportScope | undefined, opts?: { directDownload?: boolean | undefined; } | undefined) => Promise<void>;
  flushInspector: () => Promise<boolean>;
  freshEdgeId: number | null;
  freshNodeId: number | null;
  generatingId: number | null;
  groupScopeOf: (frame: CanvasNode) => ExportScope;
  handToolRef: RefObject<boolean>;
  highlightId: number | null;
  lockedGuides: LockedGuide[];
  insertOnEdge: (edge: CanvasEdge, kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie") => Promise<void>;
  layoutAnimating: boolean;
  marquee: { x1: number; y1: number; x2: number; y2: number; } | null;
  moveLayer: (node: CanvasNode, mode: "top" | "up" | "down" | "bottom") => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  onNodePointerDown: (e: PointerEvent<HTMLDivElement>, node: CanvasNode) => void;
  onResizePointerDown: (e: PointerEvent<HTMLDivElement>, node: CanvasNode) => void;
  openImageEditor: (id: number, tab?: "text" | "crop" | "upscale" | "annotate") => void;
  openPanel: { kind: "generate" | "inspector"; nodeId: number; } | null;
  openPngExport: (id: number, mode?: "transparent" | "original") => void;
  patchOverlayLayer: (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => void;
  pickAudioFor: (nodeId: number | null) => void;
  pickImageFor: (nodeId: number | null) => void;
  pickLottieFor: (nodeId: number | null) => void;
  readOnly: boolean;
  removeNodeImage: UseMutationResult<{ ok: true; }, Error, number, unknown>;
  saveNodeTemplate: (node: CanvasNode) => Promise<void>;
  screenToWorld: (clientX: number, clientY: number) => { x: number; y: number; sx: number; sy: number; };
  selectCardLayer: (node: CanvasNode, layerId: string, openPanel: boolean) => void;
  selectedEdge: CanvasEdge | null;
  selectedEdgeGeom: { d: string; midX: number; midY: number; x2: number; y2: number; dir: number; } | null;
  selectedEdgeId: number | null;
  selectedId: number | null;
  selectedIds: number[];
  setAngleNodeId: Dispatch<SetStateAction<number | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setEdgeInsertId: Dispatch<SetStateAction<number | null>>;
  setEdgeLabelDraft: Dispatch<SetStateAction<string>>;
  setEditingTextId: Dispatch<SetStateAction<number | null>>;
  setInspectorFocus: Dispatch<SetStateAction<{ nodeId: number; section: "frames" | "anim"; nonce: number; } | null>>;
  setOpenPanel: Dispatch<SetStateAction<{ kind: "generate" | "inspector"; nodeId: number; } | null>>;
  setPreviewId: Dispatch<SetStateAction<number | null>>;
  setPrototypeStartId: Dispatch<SetStateAction<number | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelectedIdState: Dispatch<SetStateAction<number | null>>;
  setUiEditorId: Dispatch<SetStateAction<number | null>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  snapGuides: SnapGuides;
  spaceDownRef: RefObject<boolean>;
  staggerBoardId: number | null;
  toggleFavorite: (targets: CanvasNode[]) => void;
  toggleLayerLock: (node: CanvasNode) => void;
  toggleLock: (node: CanvasNode) => void;
  togglePin: (targets: CanvasNode[]) => void;
  updateEdgeLabel: UseMutationResult<{ ok: true; }, Error, { id: number; label: string; }, unknown>;
  updateShapeStyle: (node: CanvasNode, patch: Partial<ShapeStyle>) => void;
  updateTextStyle: (node: CanvasNode, patch: Partial<TextStyle>) => void;
  viewport: Viewport;
  visibleEdges: CanvasEdge[];
  visibleNodes: CanvasNode[];
}) {
  const {
    activeBoardId, activeLayerId, canvasSize, commitTextEdit, connectFromId, connectPreview,
    copyNodePack, deleteEdge, deleteNode, deleteNodes, draggingId, duplicateNode,
    edgeInsertId, edgeLabelDraft, edgePath, editingTextId, exportCanvasPng, exportLottieCard,
    exportMarkdown, exportWorkflow, exportZip, flushInspector, freshEdgeId, freshNodeId,
    generatingId, groupScopeOf, handToolRef, highlightId, insertOnEdge, layoutAnimating, lockedGuides,
    marquee, moveLayer, nodeById, nodes, onNodePointerDown, onResizePointerDown,
    openImageEditor, openPanel, openPngExport, patchOverlayLayer, pickAudioFor, pickImageFor,
    pickLottieFor, readOnly, removeNodeImage, saveNodeTemplate, screenToWorld, selectCardLayer,
    selectedEdge, selectedEdgeGeom, selectedEdgeId, selectedId, selectedIds, setAngleNodeId,
    setConnectFromId, setContextMenu, setEdgeInsertId, setEdgeLabelDraft, setEditingTextId, setInspectorFocus,
    setOpenPanel, setPreviewId, setPrototypeStartId, setSelectedEdgeId, setSelectedId, setSelectedIdState,
    setUiEditorId, showNotice, snapGuides, spaceDownRef, staggerBoardId, toggleFavorite,
    toggleLayerLock, toggleLock, togglePin, updateEdgeLabel, updateShapeStyle, updateTextStyle,
    viewport, visibleEdges, visibleNodes,
  } = props;
  return (
    <>
            {/* Edges */}
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width={1}
              height={1}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="edge-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--edge)" />
                </marker>
              </defs>
              {visibleEdges.map((edge) => {
                const g = edgePath(edge);
                if (!g) return null;
                const isSel = edge.id === selectedEdgeId;
                return (
                  <g key={edge.id}>
                    <path
                      d={g.d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={18 / viewport.k}
                      className="pointer-events-auto cursor-pointer"
                      onPointerDown={(e) => {
                        if (
                          handToolRef.current ||
                          spaceDownRef.current ||
                          e.button === 1
                        )
                          return; // bubble to canvas: pan, don't select
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedId(null);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const w = screenToWorld(e.clientX, e.clientY);
                        setSelectedEdgeId(edge.id);
                        setSelectedId(null);
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          worldX: w.x,
                          worldY: w.y,
                          nodeId: null,
                          edgeId: edge.id,
                          createOnly: false,
                        });
                      }}
                    />
                    <path
                      d={g.d}
                      fill="none"
                      stroke={isSel ? "var(--accent)" : "var(--edge)"}
                      strokeWidth={(isSel ? 2.4 : 1.6) / Math.sqrt(viewport.k)}
                      strokeDasharray={isSel ? "6 6" : undefined}
                      pathLength={edge.id === freshEdgeId ? 1 : undefined}
                      className={
                        isSel
                          ? "edge-flow"
                          : edge.id === freshEdgeId
                            ? "edge-draw"
                            : undefined
                      }
                      markerEnd="url(#edge-arrow)"
                    />
                  </g>
                );
              })}
              {connectPreview && (
                <g>
                  <path
                    d={connectPreview.d}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={2 / Math.sqrt(viewport.k)}
                    strokeDasharray="6 6"
                    className="edge-flow"
                  />
                  <circle
                    cx={connectPreview.x2}
                    cy={connectPreview.y2}
                    r={5 / viewport.k}
                    fill="var(--surface)"
                    stroke="var(--accent)"
                    strokeWidth={2 / viewport.k}
                  />
                </g>
              )}
            </svg>

            {/* Edge relation labels */}
            {visibleEdges.map((edge) => {
              const g = edgePath(edge);
              if (!g || edge.id === selectedEdgeId) return null;
              const label = edgeDisplayLabel(
                edge,
                nodeById.get(edge.fromId),
                nodeById.get(edge.toId),
              );
              if (!label) return null;
              return (
                <button
                  key={`label-${edge.id}`}
                  type="button"
                  aria-label={`连线标签：${label}，点击编辑`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    setSelectedEdgeId(edge.id);
                    setSelectedId(null);
                  }}
                  className="absolute whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--dim)] shadow-sm"
                  style={{
                    zIndex: 150000,
                    left: g.midX,
                    top: g.midY,
                    transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
                  }}
                >
                  {label}
                </button>
              );
            })}

            {/* Edge "+" insert (Jimeng): on the selected edge or an
                edge touching the selected card, a plus at the
                midpoint inserts a new card between the two ends. */}
            {!readOnly &&
              visibleEdges.map((edge) => {
                const active =
                  edge.id === selectedEdgeId ||
                  edge.fromId === selectedId ||
                  edge.toId === selectedId;
                if (!active) return null;
                const g = edgePath(edge);
                if (!g) return null;
                const label = edgeDisplayLabel(
                  edge,
                  nodeById.get(edge.fromId),
                  nodeById.get(edge.toId),
                );
                const counter = clamp(1 / viewport.k, 0.4, 3.5);
                return (
                  <div
                    key={`insert-${edge.id}`}
                    className="absolute"
                    style={{
                      zIndex: 300000,
                      left: g.midX,
                      top: g.midY + (label ? 20 / viewport.k : 0),
                      transform: `translate(-50%, -50%) scale(${counter})`,
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label="在连线中间插入新卡片"
                      aria-expanded={edgeInsertId === edge.id}
                      title="在连线中间插入新卡"
                      onClick={() =>
                        setEdgeInsertId((cur) =>
                          cur === edge.id ? null : edge.id,
                        )
                      }
                      className="flex h-6 w-6 min-h-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] shadow-md hover:text-[var(--accent)]"
                    >
                      <Plus size={14} />
                    </button>
                    {edgeInsertId === edge.id && (
                      <div
                        role="menu"
                        aria-label="插入卡片类型"
                        className="dark-menu menu-in absolute left-1/2 top-full z-40 mt-1.5 w-40 rounded-2xl p-1.5"
                        style={{ transformOrigin: "50% 0", marginLeft: -80 }}
                      >
                        {(
                          [
                            ["prompt", "提示词卡"],
                            ["shot", "镜头卡"],
                            ["image", "参考图卡"],
                            ["note", "便签卡"],
                          ] as [Kind, string][]
                        ).map(([kind, label2]) => (
                          <MenuItem
                            key={kind}
                            type="button"
                            role="menuitem"
                            aria-label={`插入${label2}到连线中间`}

                            onClick={() => void insertOnEdge(edge, kind)}
                          >
                            {KIND_META[kind].icon} {label2}
                          </MenuItem>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Locked reference guides （参考线锁定）: dashed teal,
                always drawn, drags snap to them with priority. */}
            {lockedGuides.map((guide, i) => (
              <div
                key={`${guide.axis}-${guide.pos}-${i}`}
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={guide.axis === "x"
                  ? { zIndex: 5, left: guide.pos, top: -100000, width: 0, height: 200000, borderLeft: `${1.2 / viewport.k}px dashed rgba(13,148,136,0.75)` }
                  : { zIndex: 5, top: guide.pos, left: -100000, height: 0, width: 200000, borderTop: `${1.2 / viewport.k}px dashed rgba(13,148,136,0.75)` }}
              />
            ))}

            {/* Alignment snap guides (Figma pink) + spacing labels */}
            {snapGuides.x != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: 290000,
                  left: snapGuides.x,
                  top: -100000,
                  width: 1.5 / viewport.k,
                  height: 200000,
                  background: "#ff2e7e",
                  boxShadow: `0 0 ${6 / viewport.k}px rgba(255,46,126,0.55)`,
                }}
              />
            )}
            {snapGuides.y != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: 290000,
                  top: snapGuides.y,
                  left: -100000,
                  height: 1.5 / viewport.k,
                  width: 200000,
                  background: "#ff2e7e",
                  boxShadow: `0 0 ${6 / viewport.k}px rgba(255,46,126,0.55)`,
                }}
              />
            )}
            {snapGuides.x != null && snapGuides.labelX && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-white"
                style={{
                  zIndex: 290001,
                  left: snapGuides.x,
                  top: snapGuides.atY,
                  transform: `translate(-50%, -160%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "#ff2e7e",
                  fontSize: 11,
                  lineHeight: 1.5,
                  padding: "1px 8px",
                }}
              >
                {snapGuides.labelX}
              </div>
            )}
            {snapGuides.y != null && snapGuides.labelY && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-white"
                style={{
                  zIndex: 290001,
                  left: snapGuides.atX,
                  top: snapGuides.y,
                  transform: `translate(12%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "#ff2e7e",
                  fontSize: 11,
                  lineHeight: 1.5,
                  padding: "1px 8px",
                }}
              >
                {snapGuides.labelY}
              </div>
            )}
            {/* Live gap measurements to nearest neighbours */}
            {snapGuides.measures.map((m, i) => (
              <div key={i} aria-hidden="true" className="pointer-events-none absolute" style={{ zIndex: 290000, left: 0, top: 0 }}>
                <div
                  className="absolute"
                  style={m.vertical
                    ? { left: m.x1, top: Math.min(m.y1, m.y2), width: 1.2 / viewport.k, height: Math.abs(m.y2 - m.y1), background: "#ff2e7e", opacity: 0.85 }
                    : { left: Math.min(m.x1, m.x2), top: m.y1, height: 1.2 / viewport.k, width: Math.abs(m.x2 - m.x1), background: "#ff2e7e", opacity: 0.85 }}
                />
                <div
                  className="absolute whitespace-nowrap rounded-md font-semibold text-white"
                  style={{
                    left: (m.x1 + m.x2) / 2,
                    top: (m.y1 + m.y2) / 2,
                    transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                    background: "#ff2e7e",
                    fontSize: 11,
                    lineHeight: 1.5,
                    padding: "0 6px",
                  }}
                >
                  {m.label}
                </div>
              </div>
            ))}

            {/* Marquee selection box */}
            {marquee && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-[4px]"
                style={{
                  zIndex: 290000,
                  left: Math.min(marquee.x1, marquee.x2),
                  top: Math.min(marquee.y1, marquee.y2),
                  width: Math.abs(marquee.x2 - marquee.x1),
                  height: Math.abs(marquee.y2 - marquee.y1),
                  border: `${1.2 / viewport.k}px solid var(--accent)`,
                  background: "var(--accent-soft)",
                }}
              />
            )}

            {selectedEdge && selectedEdgeGeom && (
              <form
                aria-label="编辑连线标签"
                onPointerDown={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault();
                  updateEdgeLabel.mutate({
                    id: selectedEdge.id,
                    label: edgeLabelDraft.trim(),
                  });
                }}
                className="glass-panel absolute flex items-center gap-1 rounded-full p-1"
                style={{
                  zIndex: 250000,
                  left: selectedEdgeGeom.midX,
                  top: selectedEdgeGeom.midY,
                  transform: `translate(-50%, -140%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
                }}
              >
                <input
                  aria-label="连线标签文字"
                  value={edgeLabelDraft}
                  {...FIELDS.updateEdgeLabel.label}
                  onChange={(e) => setEdgeLabelDraft(e.target.value)}
                  placeholder="如：出场 / 参考图"
                  className="w-28 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:bg-[var(--surface)]"
                />
                <button
                  type="submit"
                  aria-label="保存连线标签"
                  className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-accent)]"
                >
                  保存
                </button>
                <button
                  type="button"
                  aria-label="删除这条连线"
                  onClick={() => deleteEdge.mutate(selectedEdge.id)}
                  className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--surface-2)]"
                >
                  <Trash2 size={13} /> 删除
                </button>
              </form>
            )}

            {/* Nodes */}
            {[...visibleNodes]
              .sort(
                (a, b) =>
                  a.z + (isPinned(a) ? 100000 : 0) -
                  (b.z + (isPinned(b) ? 100000 : 0)),
              )
              .map((node, i) => (
                <NodeCard
                  key={node.id}
                  node={node}
                  selected={selectedIds.includes(node.id)}
                  primary={node.id === selectedId}
                  selectionCount={selectedIds.length}
                  highlighted={node.id === highlightId}
                  memberCount={
                    node.kind === "frame"
                      ? frameMembers(node, nodes).length
                      : 0
                  }
                  coverUrl={(() => {
                    const coverId = Number(node.data.coverNodeId);
                    if (!Number.isFinite(coverId) || coverId <= 0) return null;
                    const cover = nodeById.get(coverId);
                    return cover && hasCardImage(cover) ? (cover.thumbUrl ?? cover.imageUrl ?? null) : null;
                  })()}
                  slotCount={
                    node.kind === "character"
                      ? slotFilledCount(node, nodes)
                      : null
                  }
                  shotIndex={
                    node.kind === "shot"
                      ? sortedShots(nodes).findIndex((n) => n.id === node.id)
                      : null
                  }
                  connectSource={node.id === connectFromId}
                  connectTarget={connectFromId != null && connectFromId !== node.id}
                  viewportK={viewport.k}
                  viewportX={viewport.x}
                  viewportY={viewport.y}
                  canvasW={canvasSize.w}
                  canvasH={canvasSize.h}
                  dragging={node.id === draggingId}
                  layoutAnimating={layoutAnimating}
                  enterDelay={
                    node.id === freshNodeId
                      ? 0
                      : staggerBoardId != null && staggerBoardId === activeBoardId
                        ? Math.min(i * 35, 280)
                        : null
                  }
                  onNotice={showNotice}
                  onPointerDown={(e) => onNodePointerDown(e, node)}
                  onResizePointerDown={(e) => onResizePointerDown(e, node)}
                  onCopy={() => void copyNodePack(node)}
                  onDuplicate={() =>
                    void flushInspector().then(() =>
                      duplicateNode.mutate(node.id),
                    )
                  }
                  onConnect={() => {
                    setConnectFromId(node.id);
                    setSelectedId(node.id);
                    showNotice("再点一张卡片，就把它们连起来");
                  }}
                  onDelete={() => deleteNode.mutate(node.id)}
                  onToggleFavorite={() => toggleFavorite([node])}
                  onPreview={() => setPreviewId(node.id)}
                  onEditImage={(tab) => openImageEditor(node.id, tab)}
                  onExportPng={(mode) => openPngExport(node.id, mode)}
                  onMultiAngle={() => {
                    void flushInspector().then(() => setAngleNodeId(node.id));
                  }}
                  onToggleLock={() => toggleLock(node)}
                  onOpenUiDesign={() => setUiEditorId(node.id)}
                  onOpenPrototype={() => setPrototypeStartId(node.id)}
                  onOpenFrames={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({
                      nodeId: node.id,
                      section: "frames",
                      nonce: Date.now(),
                    });
                  }}
                  onOpenAnim={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({
                      nodeId: node.id,
                      section: "anim",
                      nonce: Date.now(),
                    });
                  }}
                  inspectorOpen={
                    openPanel?.kind === "inspector" &&
                    openPanel.nodeId === node.id
                  }
                  onToggleInspector={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "inspector" &&
                      panel.nodeId === node.id
                        ? null
                        : { kind: "inspector", nodeId: node.id },
                    )
                  }
                  onExportGroup={() => void exportZip(groupScopeOf(node))}
                  onExportGroupPng={() =>
                    void exportCanvasPng(groupScopeOf(node))
                  }
                  onExportGroupMarkdown={() =>
                    exportMarkdown(groupScopeOf(node))
                  }
                  onDeleteGroupContents={() => {
                    const members = frameMembers(node, nodes);
                    deleteNodes.mutate([
                      node.id,
                      ...members.map((m) => m.id),
                    ]);
                  }}
                  onPickImage={() => pickImageFor(node.id)}
                  onRemoveImage={() => removeNodeImage.mutate(node.id)}
                  onSaveTemplate={() => void saveNodeTemplate(node)}
                  onTogglePin={() => togglePin([node])}
                  onLayerAction={(mode) => moveLayer(node, mode)}
                  onToggleLayerLock={() => toggleLayerLock(node)}
                  onShapeStyle={(patch) => updateShapeStyle(node, patch)}
                  activeLayerId={node.id === selectedId ? activeLayerId : null}
                  onSelectLayer={(layerId, openPanel) =>
                    selectCardLayer(node, layerId, openPanel)
                  }
                  onMoveOverlay={(layerId, x, y, w, h) =>
                    patchOverlayLayer(node, layerId, { x, y, w, h })
                  }
                  onPickAudio={() => pickAudioFor(node.id)}
                  onPickLottie={() => pickLottieFor(node.id)}
                  onExportLottie={() => void exportLottieCard(node)}
                  subjectRefUrls={
                    node.kind === "subject"
                      ? (node.data.refIds ?? "")
                          .split(",")
                          .map(Number)
                          .filter((v) => v > 0)
                          .map((id) => nodeById.get(id))
                          .filter((n): n is CanvasNode => n != null && hasCardImage(n))
                          .map((n) => n.thumbUrl ?? n.imageUrl ?? "")
                      : []
                  }
                  onExportWorkflow={() =>
                    void flushInspector().then((ok) => {
                      if (ok) exportWorkflow();
                      else showNotice("参数没保存成功，先在属性面板重试再导出");
                    })
                  }
                  readOnly={readOnly}
                  generating={generatingId === node.id}
                  onGenerate={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "generate" &&
                      panel.nodeId === node.id
                        ? null
                        : { kind: "generate", nodeId: node.id },
                    )
                  }
                  editingText={editingTextId === node.id}
                  onCommitText={(text) => commitTextEdit(node, text)}
                  onTextStyle={(patch) => updateTextStyle(node, patch)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (handToolRef.current) return;
                    if (node.kind === "ui") {
                      setSelectedId(node.id);
                      setUiEditorId(node.id);
                    } else if (node.kind === "text" && !readOnly) {
                      setSelectedId(node.id);
                      setEditingTextId(node.id);
                    } else if (hasCardImage(node)) setPreviewId(node.id);
                    else {
                      setSelectedId(node.id);
                      if (!readOnly)
                        setOpenPanel({ kind: "inspector", nodeId: node.id });
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const w = screenToWorld(e.clientX, e.clientY);
                    if (!selectedIds.includes(node.id)) {
                      setSelectedId(node.id);
                    } else {
                      setSelectedIdState(node.id);
                    }
                    setSelectedEdgeId(null);
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      worldX: w.x,
                      worldY: w.y,
                      nodeId: node.id,
                      edgeId: null,
                      createOnly: false,
                    });
                  }}
                />
              ))}
    </>
  );
}
