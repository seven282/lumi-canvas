// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { type ExportScope, type GenJob, type BatchGenState } from "../lib/app-shared";
import { ANGLE_DEFS } from "../lib/core";
import { clamp, sanitizeFileBase } from "../lib/primitives";
import { type AlignMode, planAlign } from "../lib/layout-smart";
import { referencePayloadFor, referenceNodeFor } from "../lib/image-tools";
import { KIND_META } from "../lib/kind-meta";
import { sortedShots, nodeW, SLOT_DEFS, frameMembers, isLayerLocked } from "../lib/node-utils";
import { preferredGap, readNumberingRule, recordGapUse } from "../lib/prefs";
import { numberingPreview, shotLabelAt, shotNumberAt } from "../lib/shot-numbering";
import { type CanvasEdge, type CanvasNode } from "../lib/types";
import { applyNodeEdgePatch, type PatchBoard } from "../lib/board-patch";
import { type UseMutationResult } from "@tanstack/react-query";
import { useCallback, type RefObject, type Dispatch, type SetStateAction } from "react";

export function useLibraryActions(props: {
  activeBoardId: number | null;
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  batchCancelRef: RefObject<boolean>;
  batchGen: BatchGenState | null;
  batchUpdateNodes: UseMutationResult<{ ok: true; }, Error, { updates: { id: number; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; title?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }[]; }, unknown>;
  centerWorld: () => { x: number; y: number; };
  createNode: UseMutationResult<{ node: CanvasNode; }, Error, { boardId: number; kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie"; x: number; y: number; w: number; h: number; title?: string | undefined; color?: string | undefined; data?: Record<string, string> | undefined; z?: number | undefined; }, unknown>;
  edges: CanvasEdge[];
  invalidateBoard: (reason: string) => void;
  patchBoard: PatchBoard;
  logClient: (action: string, detail: string) => void;
  markFreshNode: (id: number) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  readOnly: boolean;
  revealSpot: (x: number, y: number, w: number, h: number) => void;
  runGenerationQueue: (label: string, jobs: GenJob[]) => Promise<Map<string, number> | null>;
  selected: CanvasNode | null;
  selectedNodes: CanvasNode[];
  setOverrides: Dispatch<SetStateAction<Record<number, { x: number; y: number; w: number; h: number; }>>>;
  setSelectedId: (id: number | null) => void;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  updateNode: UseMutationResult<{ ok: true; updatedAt: string; }, Error, { id: number; title?: string | undefined; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; color?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }, unknown>;
}) {
  const {
    activeBoardId, addNode, batchCancelRef, batchGen, batchUpdateNodes, centerWorld,
    createNode, edges, invalidateBoard, patchBoard, logClient, markFreshNode, nodeById,
    nodes, readOnly, revealSpot, runGenerationQueue, selected, selectedNodes,
    setOverrides, setSelectedId, showNotice, updateNode,
  } = props;
  const numberShots = useCallback(() => {
    const shots = sortedShots(nodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡");
      return;
    }
    const rule = readNumberingRule();
    shots.forEach((shot, i) => {
      updateNode.mutate({
        id: shot.id,
        data: {
          ...shot.data,
          seq: String(shotNumberAt(rule, i)),
          seqLabel: shotLabelAt(rule, i),
        },
      });
    });
    showNotice(
      `已按规则 ${numberingPreview(rule)} 给 ${shots.length} 个镜头编号，导出分镜表会按镜号排`,
    );
  }, [nodes, updateNode, showNotice]);

  const insertFromLibrary = useCallback(
    async (sourceNodeId: number, at?: { x: number; y: number }) => {
      if (activeBoardId == null || readOnly) return;
      const spot = at ?? centerWorld();
      try {
        const { node, auxNodes, edges: auxEdges } = await api.insertFromLibrary({
          sourceNodeId,
          boardId: activeBoardId,
          x: Math.round(spot.x - nodeW(nodeById, sourceNodeId) / 2),
          y: Math.round(spot.y - 160),
        });
        setSelectedId(node.id);
        markFreshNode(node.id);
        if (!patchBoard(
          (old) => applyNodeEdgePatch(old, { nodes: [node, ...auxNodes], edges: auxEdges }),
          1,
        )) invalidateBoard("no-cache-fallback");
        showNotice(`已把「${node.title || "资产"}」放进当前画布`);
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "放入画布失败，请再试一次");
      }
    },
    [activeBoardId, readOnly, centerWorld, nodeById, invalidateBoard, patchBoard, markFreshNode, showNotice],
  );

  /** Subject library → insert + reference onto the selected shot in one tap. */
  const insertSubjectAndLink = useCallback(
    async (sourceNodeId: number) => {
      if (activeBoardId == null || readOnly || selected?.kind !== "shot") return;
      try {
        const spot = centerWorld();
        const { node, auxNodes, edges: auxEdges } = await api.insertFromLibrary({
          sourceNodeId,
          boardId: activeBoardId,
          x: Math.round(spot.x - 144),
          y: Math.round(spot.y - 210),
        });
        const { edge, created } = await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: selected.id,
        });
        markFreshNode(node.id);
        if (!patchBoard(
          (old) => applyNodeEdgePatch(old, {
            nodes: [node, ...auxNodes], edges: [...auxEdges, edge],
          }),
          created ? 2 : 1,
        )) invalidateBoard("no-cache-fallback");
        showNotice(`主体「${node.title || "主体"}」已引用到「${selected.title || "镜头"}」，生成时自动拼入一致性提示词`);
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "引用主体失败，请再试一次", { kind: "error" });
      }
    },
    [activeBoardId, readOnly, selected, centerWorld, invalidateBoard, patchBoard, markFreshNode, showNotice],
  );

  /** Subject bundle → subject + aux pictures land together. */
  const applySubjectAsset = useCallback(
    async (assetId: number) => {
      if (activeBoardId == null || readOnly) return;
      try {
        const spot = centerWorld();
        const { node, auxCount, auxNodes, edges: auxEdges } = await api.applySubjectAsset({
          assetId, boardId: activeBoardId,
          x: Math.round(spot.x - 144), y: Math.round(spot.y - 210),
        });
        setSelectedId(node.id);
        markFreshNode(node.id);
        if (!patchBoard(
          (old) => applyNodeEdgePatch(old, { nodes: [node, ...auxNodes], edges: auxEdges }),
          1,
        )) invalidateBoard("no-cache-fallback");
        showNotice(`主体「${node.title || "主体"}」已整包放入（辅助图 ${auxCount} 张已挂好）`);
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "放入主体资产包失败，请再试一次", { kind: "error" });
      }
    },
    [activeBoardId, readOnly, centerWorld, invalidateBoard, patchBoard, markFreshNode, showNotice],
  );

  /**
   * Create the four multi-angle slot cards beside a character and wire
   * them in. Returns the slot data patch for the inspector to merge.
   */
  const createAngleSlots = useCallback(
    async (character: CanvasNode): Promise<Record<string, string>> => {
      if (activeBoardId == null) return {};
      const patch: Record<string, string> = {};
      const missing = SLOT_DEFS.filter((slot) => {
        const id = Number(character.data[slot.key]);
        return !(Number.isFinite(id) && id > 0 && nodeById.has(id));
      });
      let row = 0;
      const createdNodes: CanvasNode[] = [];
      const createdEdges: CanvasEdge[] = [];
      let revDelta = 0;
      for (const slot of missing) {
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "image",
          title: `${character.title || "人物"} · ${slot.label}`,
          x: Math.round(character.x + character.w + 64 + (row % 2) * 300),
          y: Math.round(character.y + Math.floor(row / 2) * 370),
          w: 264,
          h: 330,
          color: "violet",
          data: {
            caption: `${slot.label}资产槽：${slot.hint}`,
            category: slot.key === "slotExpressions" ? "表情" : "参考图",
          },
        });
        patch[slot.key] = String(node.id);
        createdNodes.push(node);
        revDelta += 1;
        const { edge, created } = await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: character.id,
          label: slot.label,
        });
        createdEdges.push(edge);
        if (created) revDelta += 1;
        row += 1;
      }
      if (missing.length > 0) {
        const { updatedAt } = await api.updateNode({
          id: character.id,
          data: { ...character.data, ...patch },
        });
        revDelta += 1;
        if (!patchBoard(
          (old) => applyNodeEdgePatch(old, {
            nodes: createdNodes, edges: createdEdges,
            nodePatches: new Map([[character.id, {
              data: { ...character.data, ...patch }, updatedAt,
            }]]),
          }),
          revDelta,
        )) invalidateBoard("no-cache-fallback");
        showNotice(
          `多角度资产槽已建好（${missing.map((m) => m.label).join("、")}），把对应图片上传到槽位卡上`,
        );
      } else {
        showNotice("四个资产槽都已经有了");
      }
      return patch;
    },
    [activeBoardId, nodeById, invalidateBoard, patchBoard, showNotice],
  );


  /** True multi-angle generation: one referenced generation per
   *  chosen view （正/侧/背/俯视/表情集）, landing as titled cards and
   *  filling the character's angle slots when they exist. Runs on the
   *  shared generation queue. */
  const runMultiAngle = useCallback(
    async (source: CanvasNode, angleKeys: string[]) => {
      const defs = ANGLE_DEFS.filter((d) => angleKeys.includes(d.key));
      if (defs.length === 0) return;
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完再生成多角度");
        return;
      }
      const reference = await referencePayloadFor(referenceNodeFor(source, nodes, edges));
      const results = await runGenerationQueue(
        "多角度生成",
        defs.map((def) => ({
          key: `angle-${def.key}`,
          nodeId: source.id,
          title: `${source.title || "主体"} · ${def.label}`,
          instruction: def.instruction,
          orientation: def.key === "expressions" ? "square" as const : "portrait" as const,
          titleOverride: `${source.title || "主体"} · ${def.label}`,
          reference,
        })),
      );
      if (!results) return;
      const slotPatch: Record<string, string> = {};
      for (const def of defs) {
        const nodeId = results.get(`angle-${def.key}`);
        if (def.slot && nodeId != null) slotPatch[def.slot] = String(nodeId);
      }
      // Slot write-back is part of success: if it fails the images
      // exist but the character's slots still point at the old
      // cards, so report partial failure instead of full success.
      let slotWriteFailed = false;
      if (Object.keys(slotPatch).length > 0 && (source.kind === "character" || source.kind === "subject")) {
        try {
          const { updatedAt } = await api.updateNode({ id: source.id, data: { ...source.data, ...slotPatch } });
          // Generated cards already patched in by the queue;
          // only the slot write-back lands here (151).
          if (!patchBoard(
            (old) => applyNodeEdgePatch(old, {
              nodePatches: new Map([[source.id, {
                data: { ...source.data, ...slotPatch }, updatedAt,
              }]]),
            }),
            1,
          )) invalidateBoard("no-cache-fallback");
        } catch {
          slotWriteFailed = true;
        }
      }
      logClient("多角度生成", `${source.title || "主体"}：${defs.map((d) => d.label).join("/")}，成功 ${results.size}/${defs.length}${reference ? "，参考转描述" : ""}${slotWriteFailed ? "，槽位没写回" : ""}`);
      showNotice(
        slotWriteFailed
          ? "生成好了，但槽位没写回，图片都在画布上，可手动挂到槽位"
          : batchCancelRef.current
            ? `多角度已取消，完成 ${results.size}/${defs.length}`
            : results.size < defs.length
              ? `多角度完成，${defs.length - results.size} 个角度失败可在队列里重试`
              : `多角度生成好了：${defs.map((d) => d.label).join("、")}已落到画布${reference ? "（参考转描述）" : ""}`,
        slotWriteFailed ? { kind: "error" } : undefined,
      );
    },
    [batchGen, nodes, edges, invalidateBoard, patchBoard, logClient, showNotice, runGenerationQueue],
  );

  const createFrameAround = useCallback(
    (targets: CanvasNode[]) => {
      if (activeBoardId == null) return;
      const cards = targets.filter((n) => n.kind !== "frame");
      if (cards.length === 0) {
        addNode("frame");
        return;
      }
      const pad = 40;
      const minX = Math.min(...cards.map((n) => n.x)) - pad;
      const minY = Math.min(...cards.map((n) => n.y)) - pad - 28;
      const maxX = Math.max(...cards.map((n) => n.x + n.w)) + pad;
      const maxY = Math.max(...cards.map((n) => n.y + n.h)) + pad;
      const frameCount = nodes.filter((n) => n.kind === "frame").length;
      createNode.mutate({
        boardId: activeBoardId,
        kind: "frame",
        title: `分组 ${frameCount + 1}`,
        x: Math.round(minX),
        y: Math.round(minY),
        w: Math.round(clamp(maxX - minX, 320, 3000)),
        h: Math.round(clamp(maxY - minY, 240, 3000)),
        color: "blue",
        data: {},
        z: 0,
      });
      showNotice(`已把 ${cards.length} 张卡框成一组，拖分组框整组移动`);
    },
    [activeBoardId, addNode, createNode, nodes, showNotice],
  );

  const addCommentFor = useCallback(
    async (target: CanvasNode) => {
      if (activeBoardId == null) return;
      try {
        const meta = KIND_META.comment;
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "comment",
          title: `批注：${target.title || KIND_META[target.kind].label}`.slice(0, 80),
          x: Math.round(target.x + target.w + 40),
          y: Math.round(target.y),
          w: meta.w,
          h: meta.h,
          color: meta.color,
          data: { status: "open" },
        });
        const { edge, created } = await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: target.id,
          label: "批注",
        });
        setSelectedId(node.id);
        markFreshNode(node.id);
        revealSpot(node.x, node.y, node.w, node.h);
        if (!patchBoard(
          (old) => applyNodeEdgePatch(old, { nodes: [node], edges: [edge] }),
          created ? 2 : 1,
        )) invalidateBoard("no-cache-fallback");
        showNotice("批注卡已连到这张卡，写下修改意见吧");
      } catch {
        showNotice("加批注失败，请再试一次");
      }
    },
    [activeBoardId, invalidateBoard, patchBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  const groupScopeOf = useCallback(
    (frame: CanvasNode): ExportScope => {
      const members = frameMembers(frame, nodes);
      const ids = new Set([frame.id, ...members.map((m) => m.id)]);
      return {
        nodes: [frame, ...members],
        edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)),
        label: sanitizeFileBase(frame.title || "分组", "分组"),
      };
    },
    [nodes, edges],
  );

  const alignSelection = useCallback(
    (mode: AlignMode) => {
      const picked = selectedNodes.filter((n) => n.kind !== "frame");
      // Gap modes use the spacing this device remembers (median of
      // snapped gaps); applying one reinforces the memory.
      const gap = preferredGap();
      // planAlign: locked cards never move / stay out of the
      // reference box; <2 movable plans nothing (no save, no undo).
      const plan = planAlign(
        picked.map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: n.h, locked: isLayerLocked(n) })),
        mode,
        gap,
      );
      const skippedLocked = plan.skippedLocked;
      if (plan.movable < 2) {
        if (skippedLocked > 0) {
          showNotice("锁定卡不参与对齐，先解锁或多选几张未锁定的卡");
        }
        return;
      }
      if ((mode === "distribute-x" || mode === "distribute-y") && plan.movable < 3) {
        showNotice(mode === "distribute-x" ? "横向分布至少选 3 张卡" : "纵向分布至少选 3 张卡");
        return;
      }
      const updates = plan.updates;
      if (mode === "row-gap" || mode === "column-gap" || mode === "smart") {
        recordGapUse(gap);
      }
      setOverrides((prev) => {
        const next = { ...prev };
        for (const u of updates) {
          const n = nodeById.get(u.id);
          if (n) next[u.id] = { x: u.x, y: u.y, w: n.w, h: n.h };
        }
        return next;
      });
      batchUpdateNodes.mutate({ updates });
      const labels: Record<AlignMode, string> = {
        left: "已左对齐", "center-x": "已水平居中对齐", right: "已右对齐",
        top: "已顶对齐", "middle-y": "已垂直居中对齐", bottom: "已底对齐",
        "center-both": "已双轴居中对齐",
        "distribute-x": "已横向等距分布", "distribute-y": "已纵向等距分布",
        "row-gap": `已横排等距排列（间距 ${gap}）`, "column-gap": `已竖排等距排列（间距 ${gap}）`,
        smart: `已智能分布（按行列等距，间距 ${gap}）`,
      };
      showNotice(labels[mode] + (skippedLocked > 0 ? `；${skippedLocked} 张锁定卡没动` : ""));
    },
    [selectedNodes, nodeById, batchUpdateNodes, showNotice],
  );

  return { numberShots, insertFromLibrary, insertSubjectAndLink, applySubjectAsset, createAngleSlots, runMultiAngle, createFrameAround, addCommentFor, groupScopeOf, alignSelection };
}
