// Component engineering (v1.3.3): board layout split verbatim from
// useBoardActions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defaultDesign } from "../lib/ui-design";
import { serializeDesign } from "../lib/ui-design-io";
import { KIND_META } from "../lib/kind-meta";
import { prefersReducedMotion } from "../lib/motion";
import { frameMembers, isLayerLocked } from "../lib/node-utils";
import { textStyleOf, measureTextHeight, type TextStyle, textStyleData } from "../lib/text-style";
import { type CanvasNode, type Kind } from "../lib/types";
import { FIT_ALL_MAX_K, selectionBounds, viewportForBounds, zoomToSelectionViewport } from "../lib/zoom-selection";
import { useCallback } from "react";
import type { BoardActionsProps } from "./useBoardActions";
import type { useBoardMutations } from "./useBoardMutations";

export function useBoardLayout(props: BoardActionsProps & { mutations: ReturnType<typeof useBoardMutations> }) {
  const {
    activeBoardId, animateViewport, canvasRef, nodes, selectedIds, setEditingTextId, setLayoutAnimating,
    setOverrides, setViewport, showNotice,
  } = props;
  const { createNode, updateNode, deleteNode, batchUpdateNodes, centerWorld, findFreeSpot, revealSpot } = props.mutations;

  const addNode = useCallback(
    (
      kind: Kind,
      at?: { x: number; y: number },
      opts?: { data?: Record<string, string>; w?: number; h?: number; title?: string },
    ) => {
      if (activeBoardId == null) return;
      const meta = KIND_META[kind];
      const w = opts?.w ?? meta.w;
      const h = opts?.h ?? meta.h;
      const spot = at
        ? kind === "text"
          ? { x: at.x, y: at.y }
          : { x: at.x - w / 2, y: at.y - h / 2 }
        : findFreeSpot(w, h, centerWorld());
      if (!at) revealSpot(spot.x, spot.y, w, h);
      const shotCount = nodes.filter((n) => n.kind === "shot").length;
      const frameCount = nodes.filter((n) => n.kind === "frame").length;
      const title =
        opts?.title ??
        (kind === "shot"
          ? `镜头 ${String(shotCount + 1).padStart(2, "0")}`
          : kind === "frame"
            ? `分组 ${frameCount + 1}`
            : meta.defaultTitle);
      createNode.mutate({
        boardId: activeBoardId,
        kind,
        title,
        x: Math.round(spot.x),
        y: Math.round(spot.y),
        w,
        h,
        color: meta.color,
        data: {
          ...(meta.defaultData ?? {}),
          ...(kind === "ui" && !opts?.data?.uiDesign
            ? { uiDesign: serializeDesign(defaultDesign("phone", "ios-light")) }
            : {}),
          ...(opts?.data ?? {}),
        },
        ...(kind === "frame" ? { z: 0 } : {}),
      });
    },
    [activeBoardId, centerWorld, createNode, findFreeSpot, nodes, revealSpot],
  );

  // Inline text editing commit: empty new text removes itself
  // (Figma behaviour); title follows the first line so asset list /
  // search stay meaningful; height re-derives from content.
  const commitTextEdit = useCallback(
    (node: CanvasNode, raw: string) => {
      setEditingTextId((cur) => (cur === node.id ? null : cur));
      const text = raw.replace(/\s+$/, "");
      const hadText = (node.data.text ?? "").trim().length > 0;
      if (text.trim().length === 0 && !hadText) {
        deleteNode.mutate(node.id);
        showNotice("文字为空，已移除");
      } else if (text.trim().length === 0) {
        showNotice("文字不能为空，已保留原文");
      } else if (text !== (node.data.text ?? "")) {
        const style = textStyleOf(node.data);
        updateNode.mutate({
          id: node.id,
          title: (text.split("\n")[0] ?? "文字").slice(0, 80) || "文字",
          data: { ...node.data, text },
          h: measureTextHeight(text, node.w, style),
        });
      }
    },
    [deleteNode, updateNode, showNotice],
  );

  const updateTextStyle = useCallback(
    (node: CanvasNode, patch: Partial<TextStyle>) => {
      const style = { ...textStyleOf(node.data), ...patch };
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, ...textStyleData(style) },
        h: measureTextHeight(node.data.text ?? "", node.w, style),
      });
    },
    [updateNode],
  );

  const fitAll = useCallback(
    (animate = true) => {
    const el = canvasRef.current;
    const bounds = el ? selectionBounds(nodes) : null;
    if (!el || !bounds) {
      if (animate) animateViewport({ x: 40, y: 30, k: 1 });
      else setViewport({ x: 40, y: 30, k: 1 });
      return;
    }
    const rect = el.getBoundingClientRect();
    const target = viewportForBounds(
      bounds,
      { width: rect.width, height: rect.height },
      FIT_ALL_MAX_K,
    );
    if (!target) return;
    if (animate) animateViewport(target);
    else setViewport(target);
    },
    [nodes, animateViewport],
  );

  // Zoom to selection (v1.6.0, Shift+2): frame the selected
  // cards' bounding box. Locked cards count too — this only
  // looks, never moves. No selection falls back to fit-all, so
  // the zoom capsule button / command never dead-end.
  // animateViewport already honours prefers-reduced-motion.
  const zoomToSelection = useCallback(() => {
    const el = canvasRef.current;
    const picked = new Set(selectedIds);
    const target = el
      ? zoomToSelectionViewport(
          nodes.filter((n) => picked.has(n.id)),
          { width: el.clientWidth, height: el.clientHeight },
        )
      : null;
    if (target) animateViewport(target);
    else fitAll();
  }, [nodes, selectedIds, animateViewport, fitAll]);

  const tidyLayout = useCallback(
    (mode: "type" | "grid" | "rows" = "type") => {
    const framedIds = new Set<number>();
    for (const f of nodes.filter((n) => n.kind === "frame")) {
      for (const m of frameMembers(f, nodes)) framedIds.add(m.id);
    }
    const lockedCount = nodes.filter(
      (n) => n.kind !== "frame" && isLayerLocked(n),
    ).length;
    const tidyNodes = nodes.filter(
      (n) =>
        n.kind !== "frame" &&
        n.kind !== "shape" &&
        !framedIds.has(n.id) &&
        !isLayerLocked(n),
    );
    if (tidyNodes.length === 0) {
      showNotice(
        nodes.length === 0
          ? "画布还是空的，先建一张卡"
          : lockedCount > 0
            ? "卡片都锁定了，先解锁再排齐"
            : "卡片都在分组框里，分组内不参与排齐",
      );
      return;
    }
    if (nodes.length === 0) {
      showNotice("画布还是空的，先建一张卡");
      return;
    }
    const order: Kind[] = [
      "text",
      "ui",
      "subject",
      "character",
      "audio",
      "lottie",
      "image",
      "ipadapter",
      "instantid",
      "prompt",
      "shot",
      "comment",
      "note",
    ];
    const byKindThenTitle = [...tidyNodes].sort(
      (a, b) =>
        order.indexOf(a.kind) - order.indexOf(b.kind) ||
        a.title.localeCompare(b.title, "zh-CN", { numeric: true }),
    );
    const planned = new Map<number, { x: number; y: number }>();
    if (mode === "grid") {
      // Even grid, reading order by type then title (镜头 01, 02, 03…).
      const cols = Math.max(1, Math.ceil(Math.sqrt(byKindThenTitle.length)));
      const cellW = Math.max(...byKindThenTitle.map((n) => n.w)) + 48;
      const cellH = Math.max(...byKindThenTitle.map((n) => n.h)) + 48;
      byKindThenTitle.forEach((n, i) => {
        planned.set(n.id, {
          x: (i % cols) * cellW,
          y: Math.floor(i / cols) * cellH,
        });
      });
    } else if (mode === "rows") {
      // One row per type: 人物一排、表情/参考图一排、镜头一排…
      let y = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let x = 0;
        const rowH = Math.max(...group.map((n) => n.h));
        for (const n of group) {
          planned.set(n.id, { x, y });
          x += n.w + 48;
        }
        y += rowH + 72;
      }
    } else {
      let x = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let y = 0;
        const colW = Math.max(...group.map((n) => n.w));
        for (const n of group) {
          planned.set(n.id, { x, y });
          y += n.h + 44;
        }
        x += colW + 84;
      }
    }
    // Cards glide to their slots (overrides + left/top transition)
    // while the server saves the same positions; the eye can follow
    // each card instead of the whole board teleporting.
    const moved = tidyNodes.filter((n) => {
      const pos = planned.get(n.id);
      return pos && (pos.x !== n.x || pos.y !== n.y);
    });
    const applyTidy = () => {
      setOverrides((prev) => {
        const next = { ...prev };
        for (const n of moved) {
          const pos = planned.get(n.id);
          if (pos) next[n.id] = { x: pos.x, y: pos.y, w: n.w, h: n.h };
        }
        return next;
      });
      batchUpdateNodes.mutate({
        updates: moved.flatMap((n) => {
          const pos = planned.get(n.id);
          return pos ? [{ id: n.id, x: pos.x, y: pos.y }] : [];
        }),
      });
    };
    if (moved.length > 0 && !prefersReducedMotion()) {
      setLayoutAnimating(true);
      window.setTimeout(() => setLayoutAnimating(false), 560);
      // One beat with the transition class on, then move: changing
      // left/top in the same frame as adding the transition would
      // teleport instead of glide.
      window.setTimeout(applyTidy, 40);
    } else {
      applyTidy();
    }
    const el = canvasRef.current;
    if (el) {
      const maxX = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.x ?? n.x) + n.w));
      const maxY = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.y ?? n.y) + n.h));
      const target = viewportForBounds(
        { minX: 0, minY: 0, maxX, maxY },
        { width: el.clientWidth, height: el.clientHeight },
        1.2,
      );
      if (target) animateViewport(target);
    }
    showNotice(
      (mode === "grid"
        ? "已网格排版：按类型和名称顺序"
        : mode === "rows"
          ? "已按类型横排：人物一排、镜头一排"
          : "已按类型排齐：人物在左，镜头在右") +
        (lockedCount > 0 ? `；${lockedCount} 张锁定卡没动` : ""),
    );
    },
    [nodes, batchUpdateNodes, showNotice, animateViewport],
  );
  return { addNode, commitTextEdit, updateTextStyle, fitAll, zoomToSelection, tidyLayout };
}
