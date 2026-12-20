// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { cardLockBatchTarget } from "../lib/core";
import { type BuiltinLayerState, parseLayerState, type OverlayLayer, parseOverlayLayers, serializeOverlayLayers, MAX_OVERLAY_LAYERS, newOverlayLayer, cardLayersOf } from "../lib/card-layers";
import { clamp } from "../lib/primitives";
import { isPinned, isLayerLocked } from "../lib/node-utils";
import { type CanvasNode } from "../lib/types";
import { type UseMutationResult } from "@tanstack/react-query";
import { useCallback, type Dispatch, type SetStateAction } from "react";

export function useLayers(props: {
  batchUpdateNodes: UseMutationResult<{ ok: true; }, Error, { updates: { id: number; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; title?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }[]; }, unknown>;
  flushInspector: () => Promise<boolean>;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  setActiveLayerId: Dispatch<SetStateAction<string | null>>;
  setSelectedId: (id: number | null) => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowLayers: Dispatch<SetStateAction<boolean>>;
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  updateNode: UseMutationResult<{ ok: true; updatedAt: string; }, Error, { id: number; title?: string | undefined; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; color?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }, unknown>;
}) {
  const {
    batchUpdateNodes, flushInspector, nodeById, nodes, setActiveLayerId, setSelectedId,
    setShowAssets, setShowLayers, setShowTimeline, showNotice, updateNode,
  } = props;
  // ---- Layers （层级） -------------------------------------------------
  /** Effective stacking order, bottom first. Pinned cards float above
   *  everything; frames sit at the back. */
  const layerOrder = useCallback((): CanvasNode[] => {
    return [...nodes].sort(
      (a, b) =>
        a.z + (isPinned(a) ? 100000 : 0) - (b.z + (isPinned(b) ? 100000 : 0)) ||
        a.id - b.id,
    );
  }, [nodes]);

  const applyLayerOrder = useCallback(
    (orderedBottomFirst: CanvasNode[]) => {
      const updates = orderedBottomFirst
        .map((n, i) => ({ id: n.id, z: n.kind === "frame" ? Math.min(i, 0) : i + 1 }))
        .filter((u) => nodeById.get(u.id)?.z !== u.z);
      if (updates.length > 0) batchUpdateNodes.mutate({ updates });
    },
    [batchUpdateNodes, nodeById],
  );

  const moveLayer = useCallback(
    (node: CanvasNode, mode: "top" | "up" | "down" | "bottom") => {
      const order = layerOrder().filter((n) => n.kind !== "frame" || n.id === node.id);
      const idx = order.findIndex((n) => n.id === node.id);
      if (idx < 0) return;
      const next = [...order];
      next.splice(idx, 1);
      const target =
        mode === "top" ? next.length
        : mode === "bottom" ? 0
        : mode === "up" ? Math.min(next.length, idx + 1)
        : Math.max(0, idx - 1);
      next.splice(target, 0, node);
      applyLayerOrder(next);
      showNotice(
        mode === "top" ? "卡片已移到最上层"
        : mode === "bottom" ? "卡片已移到最下层"
        : mode === "up" ? "卡片已上移一层"
        : "卡片已下移一层",
      );
    },
    [layerOrder, applyLayerOrder, showNotice],
  );

  /** Drag reorder in the layer list: list is top-first, z is bottom-first. */
  const reorderLayersTopFirst = useCallback(
    (topFirst: CanvasNode[]) => {
      applyLayerOrder([...topFirst].reverse());
    },
    [applyLayerOrder],
  );

  /** Lock/unlock one or many cards. Mixed selection locks all
   *  first; only an all-locked selection unlocks (core rule). */
  const toggleLayerLocks = useCallback(
    (targets: CanvasNode[]) => {
      const locking = cardLockBatchTarget(targets.map((n) => n.data));
      if (locking == null) return;
      for (const n of targets) {
        if (isLayerLocked(n) === locking) continue;
        updateNode.mutate({
          id: n.id,
          data: { ...n.data, layerLocked: locking ? "1" : "" },
        });
      }
      showNotice(
        targets.length === 1
          ? locking
            ? "卡片已锁定，不能拖动/缩放"
            : "卡片已解锁"
          : locking
            ? `已锁定 ${targets.length} 张卡，不能拖动/缩放`
            : `已解锁 ${targets.length} 张卡`,
      );
    },
    [updateNode, showNotice],
  );
  const toggleLayerLock = useCallback(
    (node: CanvasNode) => toggleLayerLocks([node]),
    [toggleLayerLocks],
  );

  // ---- Card-internal layers （卡内图层） -------------------------------
  // One selected card -> its own background / image / text / shape /
  // stroke stack. Saves flush the inspector first so a stale property
  // draft can never overwrite layer data (both write node.data).
  const saveCardLayerData = useCallback(
    (node: CanvasNode, dataPatch: Record<string, string>, extra?: { title?: string; color?: string }) => {
      void flushInspector().then(() => {
        updateNode.mutate({
          id: node.id,
          data: { ...node.data, ...dataPatch },
          ...extra,
        });
      });
    },
    [flushInspector, updateNode],
  );

  const patchBuiltinLayer = useCallback(
    (node: CanvasNode, layerId: string, patch: BuiltinLayerState) => {
      const state = parseLayerState(node.data);
      state[layerId] = { ...state[layerId], ...patch };
      saveCardLayerData(node, { layerState: JSON.stringify(state) });
    },
    [saveCardLayerData],
  );

  const patchOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => {
      const layers = parseOverlayLayers(node.data).map((l) =>
        l.id === layerId ? { ...l, ...patch } : l,
      );
      const serialized = serializeOverlayLayers(layers);
      if (serialized.length > 3900) {
        showNotice("图层内容太多了，先删掉一层或缩短文字再保存");
        return;
      }
      saveCardLayerData(node, { layers: serialized });
    },
    [saveCardLayerData, showNotice],
  );

  const addOverlayLayer = useCallback(
    (node: CanvasNode, type: "text" | "shape") => {
      const layers = parseOverlayLayers(node.data);
      if (layers.length >= MAX_OVERLAY_LAYERS) {
        showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层，先删掉不用的`);
        return;
      }
      const layer = newOverlayLayer(type, layers.length);
      saveCardLayerData(node, {
        layers: serializeOverlayLayers([...layers, layer]),
      });
      setActiveLayerId(layer.id);
      showNotice(
        type === "text"
          ? "已添加文字层，在卡片上拖动定位，面板里改内容"
          : "已添加图形层，在卡片上拖动定位，拖右下角缩放",
      );
    },
    [saveCardLayerData, showNotice],
  );

  const deleteOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string) => {
      const layers = parseOverlayLayers(node.data).filter((l) => l.id !== layerId);
      const order = cardLayersOf(node)
        .map((l) => l.id)
        .filter((id) => id !== layerId);
      saveCardLayerData(node, {
        layers: serializeOverlayLayers(layers),
        layerOrder: JSON.stringify(order),
      });
      setActiveLayerId(null);
      showNotice("图层已删除");
    },
    [saveCardLayerData, showNotice],
  );

  const duplicateOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string) => {
      const layers = parseOverlayLayers(node.data);
      const source = layers.find((l) => l.id === layerId);
      if (!source) return;
      if (layers.length >= MAX_OVERLAY_LAYERS) {
        showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层，先删掉不用的`);
        return;
      }
      const copy: OverlayLayer = {
        ...source,
        id: `ov-${Date.now().toString(36)}-${layers.length}`,
        name: `${source.name} 副本`.slice(0, 24),
        x: clamp(source.x + 0.04, -0.1, 1.1),
        y: clamp(source.y + 0.04, -0.1, 1.1),
        locked: false,
      };
      saveCardLayerData(node, {
        layers: serializeOverlayLayers([...layers, copy]),
      });
      setActiveLayerId(copy.id);
      showNotice("图层已复制");
    },
    [saveCardLayerData, showNotice],
  );

  /** Panel list is top-first; stored order is bottom-first. */
  const reorderCardLayers = useCallback(
    (node: CanvasNode, topFirstIds: string[]) => {
      saveCardLayerData(node, {
        layerOrder: JSON.stringify([...topFirstIds].reverse()),
      });
    },
    [saveCardLayerData],
  );

  const selectCardLayer = useCallback(
    (node: CanvasNode, layerId: string, openPanel: boolean) => {
      setSelectedId(node.id);
      setActiveLayerId(layerId);
      if (openPanel) {
        setShowAssets(false);
        setShowTimeline(false);
        setShowLayers(true);
      }
    },
    [setSelectedId],
  );

  return { layerOrder, moveLayer, reorderLayersTopFirst, toggleLayerLocks, toggleLayerLock, saveCardLayerData, patchBuiltinLayer, patchOverlayLayer, addOverlayLayer, deleteOverlayLayer, duplicateOverlayLayer, reorderCardLayers, selectCardLayer };
}
