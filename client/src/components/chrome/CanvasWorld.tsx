import { memo, useMemo, useRef } from "react";
import { makeChromePropsEqual } from "../../lib/memo-chrome";
import { clamp } from "../../lib/primitives"; import { hasCardImage } from "../../lib/card-layers";
import { FIELDS } from "../../lib/fields";
import { isPinned, frameMembers, frameMembersById, slotFilledCount, sortedShots } from "../../lib/node-utils";
import { CANVAS_Z, ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode } from "../../lib/types";
import { NodeCard } from "../canvas/NodeCard";
import { CanvasEdgeLayer } from "./CanvasEdgeLayer";
import type { CanvasWorldProps } from "./canvas-world-props";
import { Trash2 } from "lucide-react";
import { CONNECT_HINT_NOTICE } from "../../lib/constants";
import { layerPositionOf } from "../../lib/card-actions";
import { Button } from "../ui/Button";
import { Input, Select } from "../ui/Input";
const EMPTY_REFS: string[] = [];
const EMPTY_NODES: CanvasNode[] = [];
export const CanvasWorld = memo(function CanvasWorld(props: CanvasWorldProps) {
  const {
    activeBoardId, activeLayerId, canvasSize, commitTextEdit, connectFromId,     copyNodePack, deleteEdge, deleteNode, deleteNodes, draggingId, duplicateNode,
    edgeLabelDraft, editingTextId, exportCanvasPng, exportLottieCard,
    exportMarkdown, exportWorkflow, exportZip, flushInspector, freshNodeId,
    generatingId, groupScopeOf, handToolRef, highlightId, layoutAnimating, lockedGuides,
    marquee, moveLayer, nodeById, nodes, onNodePointerDown, onResizePointerDown,
    openImageEditor, openPanel, openPngExport, patchOverlayLayer, pickAudioFor, pickImageFor,
    pickLottieFor, readOnly, removeNodeImage, saveNodeTemplate, screenToWorld, selectCardLayer,
    selectedEdge, selectedEdgeGeom, selectedId, selectedIds, setAngleNodeId, setRefineNodeId,
    setConnectFromId, setContextMenu, setEdgeLabelDraft, setEditingTextId, setInspectorFocus,
    setOpenPanel, setPreviewId, setPrototypeStartId, setSelectedEdgeId, setSelectedId, setSelectedIdState,
    setUiEditorId, showNotice, snapGuides, staggerBoardId, toggleFavorite,
    toggleLayerLock, toggleLock, togglePin, flipSelection, updateEdgeLabel, retargetEdge, updateShapeStyle, updateTextStyle,
    viewport, visibleNodes,
  } = props;
  // #533 drag frames: freeze shots/slot/subject derivation until
  // pointerup (position-only changes cannot affect them except shot
  // tie-break order, which settles on drop); only frame member counts
  // stay live, via the spatial-grid frameMembersById.
  type Derived = {
    shots: CanvasNode[]; shotIndexById: Map<number, number>;
    memberCountById: Map<number, number>; slotCountById: Map<number, number>;
    subjectRefsById: Map<number, string[]>;
  };
  const derivedRef = useRef<{ count: number; value: Derived } | null>(null);
  const derived = useMemo<Derived>(() => {
    if (draggingId != null && derivedRef.current?.count === nodes.length) {
      const membersByFrame = frameMembersById(nodes);
      const memberCountById = new Map<number, number>();
      for (const [id, members] of membersByFrame) memberCountById.set(id, members.length);
      return { ...derivedRef.current.value, memberCountById };
    }
    const shots = sortedShots(nodes);
    const shotIndexById = new Map(shots.map((n, i) => [n.id, i]));
    const membersByFrame = frameMembersById(nodes);
    const memberCountById = new Map<number, number>();
    const slotCountById = new Map<number, number>();
    const subjectRefsById = new Map<number, string[]>();
    const allIds = new Set(nodes.map((n) => n.id));
    for (const n of nodes) {
      if (n.kind === "frame") memberCountById.set(n.id, membersByFrame.get(n.id)?.length ?? 0);
      if (n.kind === "character") slotCountById.set(n.id, slotFilledCount(n, nodes, allIds));
      if (n.kind === "subject") subjectRefsById.set(n.id, (n.data.refIds ?? "").split(",").map(Number).filter((v) => v > 0).map((id) => nodeById.get(id)).filter((x): x is CanvasNode => x != null && hasCardImage(x)).map((x) => x.thumbUrl ?? x.imageUrl ?? ""));
    }
    const value = { shots, shotIndexById, memberCountById, slotCountById, subjectRefsById };
    derivedRef.current = { count: nodes.length, value };
    return value;
  }, [nodes, nodeById, draggingId]);
  // #533 z-order cannot change mid-drag: reuse the pre-drag order,
  // remapped to current node objects, instead of re-sorting per frame.
  const sortedOrderRef = useRef<number[]>([]);
  const sortedVisible = useMemo(() => {
    if (draggingId != null && sortedOrderRef.current.length === visibleNodes.length) {
      const byId = new Map(visibleNodes.map((n) => [n.id, n]));
      const ordered = sortedOrderRef.current.flatMap((id) => {
        const n = byId.get(id);
        return n ? [n] : [];
      });
      if (ordered.length === visibleNodes.length) return ordered;
    }
    const sorted = [...visibleNodes].sort((a, b) => a.z + (isPinned(a) ? 100000 : 0) - (b.z + (isPinned(b) ? 100000 : 0)));
    sortedOrderRef.current = sorted.map((n) => n.id);
    return sorted;
  }, [visibleNodes, draggingId]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  // Quantized zoom for non-primary cards: label scale and image threshold are fine at 0.05 steps, memo survives.
  const quantizedK = Math.round(viewport.k / 0.05) * 0.05;
  return (
    <>
            <CanvasEdgeLayer {...props} />
            {/* Locked reference guides （参考线锁定）: dashed teal,
                always drawn, drags snap to them with priority. */}
            {lockedGuides.map((guide, i) => (
              <div
                key={`${guide.axis}-${guide.pos}-${i}`}
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={guide.axis === "x"
                  ? { zIndex: CANVAS_Z.guide, left: guide.pos, top: -100000, width: 0, height: 200000, borderLeft: `${1.2 / viewport.k}px dashed var(--success)` }
                  : { zIndex: CANVAS_Z.guide, top: guide.pos, left: -100000, height: 0, width: 200000, borderTop: `${1.2 / viewport.k}px dashed var(--success)` }}
              />
            ))}
            {/* Alignment snap guides (Figma pink) + spacing labels */}
            {snapGuides.x != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: CANVAS_Z.overlay,
                  left: snapGuides.x,
                  top: -100000,
                  width: 1.5 / viewport.k,
                  height: 200000,
                  background: "var(--snap-guide)",
                  boxShadow: `0 0 ${6 / viewport.k}px var(--snap-guide)`,
                }}
              />
            )}
            {snapGuides.y != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: CANVAS_Z.overlay,
                  top: snapGuides.y,
                  left: -100000,
                  height: 1.5 / viewport.k,
                  width: 200000,
                  background: "var(--snap-guide)",
                  boxShadow: `0 0 ${6 / viewport.k}px var(--snap-guide)`,
                }}
              />
            )}
            {snapGuides.x != null && snapGuides.labelX && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-on-solid"
                style={{
                  zIndex: CANVAS_Z.overlayTop,
                  left: snapGuides.x,
                  top: snapGuides.atY,
                  transform: `translate(-50%, -160%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "var(--snap-guide)",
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
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-on-solid"
                style={{
                  zIndex: CANVAS_Z.overlayTop,
                  left: snapGuides.atX,
                  top: snapGuides.y,
                  transform: `translate(12%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "var(--snap-guide)",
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
              <div key={i} aria-hidden="true" className="pointer-events-none absolute" style={{ zIndex: CANVAS_Z.overlay, left: 0, top: 0 }}>
                <div
                  className="absolute"
                  style={m.vertical
                    ? { left: m.x1, top: Math.min(m.y1, m.y2), width: 1.2 / viewport.k, height: Math.abs(m.y2 - m.y1), background: "var(--snap-guide)", opacity: 0.85 }
                    : { left: Math.min(m.x1, m.x2), top: m.y1, height: 1.2 / viewport.k, width: Math.abs(m.x2 - m.x1), background: "var(--snap-guide)", opacity: 0.85 }}
                />
                <div
                  className="absolute whitespace-nowrap rounded-md font-semibold text-on-solid"
                  style={{
                    left: (m.x1 + m.x2) / 2,
                    top: (m.y1 + m.y2) / 2,
                    transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                    background: "var(--snap-guide)",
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
                className="pointer-events-none absolute rounded-micro"
                style={{
                  zIndex: CANVAS_Z.overlay,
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
                  updateEdgeLabel.mutate({ id: selectedEdge.id, label: edgeLabelDraft.trim(), });
                }}
                className="glass-panel absolute flex items-center gap-1 rounded-full p-1"
                style={{
                  zIndex: CANVAS_Z.multiBar,
                  left: selectedEdgeGeom.midX,
                  top: selectedEdgeGeom.midY,
                  transform: `translate(-50%, -140%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
                }}
              >
                <Input variant="pill" aria-label="连线标签文字" value={edgeLabelDraft} {...FIELDS.updateEdgeLabel.label} onChange={(e) => setEdgeLabelDraft(e.target.value)} placeholder="如：出场 / 参考图" className="w-28 text-xs pl-2.5" />
                <Button variant="primary" size="sm"
                  type="submit"
                  aria-label="保存连线标签"
                >
                  保存
                </Button>
                <Select
                  aria-label="连线改指向"
                  value={selectedEdge.toId}
                  onChange={(e) => retargetEdge.mutate({ id: selectedEdge.id, toId: Number(e.target.value) })}
                  className="w-24 text-xs"
                >
                  {nodes.filter((n) => n.id !== selectedEdge.fromId).map((n) => (
                    <option key={n.id} value={n.id}>{n.title || "未命名"}</option>
                  ))}
                </Select>
                <Button
                  aria-label="删除这条连线"
                  onClick={() => deleteEdge.mutate(selectedEdge.id)}
                  variant="dangerSoft" size="sm" className="gap-1 px-2 py-1.5 text-xs text-danger"
                >
                  <Trash2 size={ICON_SIZE.xs} /> 删除
                </Button>
              </form>
            )}

            {/* Nodes */}
            {sortedVisible
              .map((node, i) => (
                <NodeCard
                  key={node.id}
                  node={node}
                  selected={selectedSet.has(node.id)}
                  primary={node.id === selectedId}
                  selectionCount={node.id === selectedId ? selectedIds.length : 0}
                  highlighted={node.id === highlightId}
                  memberCount={derived.memberCountById.get(node.id) ?? 0}
                  coverUrl={(() => {
                    const coverId = Number(node.data.coverNodeId);
                    if (!Number.isFinite(coverId) || coverId <= 0) return null;
                    const cover = nodeById.get(coverId);
                    return cover && hasCardImage(cover) ? (cover.thumbUrl ?? cover.imageUrl ?? null) : null;
                  })()}
                  slotCount={
                    node.kind === "character" ? (derived.slotCountById.get(node.id) ?? 0) : null
                  }
                  shotIndex={
                    node.kind === "shot" ? (derived.shotIndexById.get(node.id) ?? -1) : null
                  }
                  layerIndex={layerPositionOf(nodes, node.id).index}
                  layerTotal={layerPositionOf(nodes, node.id).total}
                  connectSource={node.id === connectFromId}
                  connectTarget={connectFromId != null && connectFromId !== node.id}
                  viewportK={node.id === selectedId ? viewport.k : quantizedK}
                  viewportX={node.id === selectedId ? viewport.x : 0}
                  viewportY={node.id === selectedId ? viewport.y : 0}
                  canvasW={canvasSize.w}
                  canvasH={canvasSize.h}
                  dragging={node.id === draggingId}
                  layoutAnimating={layoutAnimating}
                  enterDelay={
                    node.id === freshNodeId
                      ? 0
                      : staggerBoardId != null && staggerBoardId === activeBoardId ? Math.min(i * 0.5, 4.5) : null
                  }
                  onNotice={showNotice}
                  studioShots={node.data.cardType ? derived.shots : EMPTY_NODES}
                  onStudioAction={props.onStudioAction}
                  onPointerDown={(e) => onNodePointerDown(e, node)}
                  onResizePointerDown={(e) => onResizePointerDown(e, node)}
                  onResizeBy={(dw, dh) => props.onResizeBy(node, dw, dh)}
                  onCopy={() => void copyNodePack(node)}
                  onDuplicate={() =>
                    void flushInspector().then(() => duplicateNode.mutate(node.id),)
                  }
                  onConnect={() => {
                    setConnectFromId(node.id);
                    setSelectedId(node.id);
                    showNotice(CONNECT_HINT_NOTICE);
                  }}
                  onDelete={() => deleteNode.mutate(node.id)}
                  onToggleFavorite={() => toggleFavorite([node])}
                  onPreview={() => setPreviewId(node.id)}
                  onEditImage={(tab) => openImageEditor(node.id, tab)}
                  onExportPng={(mode) => openPngExport(node.id, mode)}
                  onMultiAngle={() => {
                    void flushInspector().then(() => setAngleNodeId(node.id));
                  }}
                  onRefineImage={() => {
                    void flushInspector().then(() => setRefineNodeId(node.id));
                  }}
                  onToggleLock={() => toggleLock(node)}
                  onOpenUiDesign={() => setUiEditorId(node.id)}
                  onOpenPrototype={() => setPrototypeStartId(node.id)}
                  onOpenFrames={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({ nodeId: node.id, section: "frames", nonce: Date.now(), });
                  }}
                  onOpenAnim={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({ nodeId: node.id, section: "anim", nonce: Date.now(), });
                  }}
                  inspectorOpen={
                    openPanel?.kind === "inspector" && openPanel.nodeId === node.id
                  }
                  onToggleInspector={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "inspector" && panel.nodeId === node.id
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
                    deleteNodes.mutate([node.id, ...members.map((m) => m.id),]);
                  }}
                  onPickImage={() => pickImageFor(node.id)}
                  onRemoveImage={() => removeNodeImage.mutate(node.id)}
                  onSaveTemplate={() => void saveNodeTemplate(node)}
                  onTogglePin={() => togglePin([node])}
                  onFlip={(axis) => flipSelection(axis, [node])}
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
                  subjectRefUrls={derived.subjectRefsById.get(node.id) ?? EMPTY_REFS}
                  onExportWorkflow={() =>
                    void flushInspector().then((ok) => {
                      if (ok) exportWorkflow();
                      else showNotice("参数没保存，先重试再导出");
                    })
                  }
                  readOnly={readOnly}
                  generating={generatingId === node.id}
                  onGenerate={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "generate" && panel.nodeId === node.id
                        ? null
                        : { kind: "generate", nodeId: node.id },
                    )
                  }
                  editingText={editingTextId === node.id}
                  onCommitText={(text) => commitTextEdit(node, text)}
                  onCancelText={() => setEditingTextId(null)}
                  onSelectCard={(openInspector) => {
                    setSelectedId(node.id); setSelectedEdgeId(null);
                    if (openInspector && !readOnly) setOpenPanel({ kind: "inspector", nodeId: node.id });
                  }}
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
                    // Read-only: select only, never open the mutating menu.
                    if (readOnly) {
                      setSelectedId(node.id);
                      return;
                    }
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
}, makeChromePropsEqual({ viewportBucket: { k: 0.05, xy: 24 } }));
