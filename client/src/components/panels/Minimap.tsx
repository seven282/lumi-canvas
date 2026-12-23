// Canvas minimap: card blocks + viewport frame, click/drag or
// keyboard (arrows pan, Shift = full viewport, +/- zoom,
// Esc / Alt+M closes and returns focus to the toggle).
import { minimapFocusReturn, minimapKeyJump, minimapLayout, minimapToWorld, minimapZoomFactor } from "../../lib/minimap";
import { isMinimapToggleKey } from "../../lib/shortcuts";
import { t } from "../../lib/i18n";
import { capturePointer } from "../../lib/compat";
import { colorOf, isHidden } from "../../lib/node-utils";
import { CONTENT_SHAPE_FILL } from "../../lib/tokens";
import type { CanvasNode, Viewport } from "../../lib/types";
import { useEffect, useMemo, useRef } from "react";
import { Pressable } from "../ui/Button";

export function Minimap(props: {
  nodes: CanvasNode[];
  viewport: Viewport;
  canvasW: number;
  canvasH: number;
  selectedId: number | null;
  selectedIds: number[];
  /** AI sheet open: minimap paints above it, never hidden. */
  raised?: boolean;
  onJump: (worldX: number, worldY: number) => void;
  /** +/- while focused; navigation only, allowed read-only. */
  onZoom: (factor: number) => void;
  /** Esc / Alt+M while focused (focus returns to the toggle). */
  onClose: () => void;
}) {
  const W = 116;
  const H = 76;
  const { nodes } = props;
  // Scale/origin memoised on nodes; pan moves only the frame.
  const layout = useMemo(
    () => minimapLayout({
      width: W, height: H, viewport: props.viewport,
      canvasW: props.canvasW, canvasH: props.canvasH, nodes,
    }),
    [nodes, props.canvasW, props.canvasH],
  );
  const viewX = -props.viewport.x / props.viewport.k;
  const viewY = -props.viewport.y / props.viewport.k;
  const viewW = props.canvasW / props.viewport.k;
  const viewH = props.canvasH / props.viewport.k;
  const { scale, ox, oy } = layout;
  const selectedSet = useMemo(() => new Set(props.selectedIds), [props.selectedIds],);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { selectedId } = props;
  const selectionRef = useRef<{ theme: string; color: string } | null>(null);
  useEffect(() => {
    // #616: coalesce per-frame node updates into one rAF redraw.
    let raf = 0;
    const draw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const theme = document.documentElement.className;
    if (selectionRef.current?.theme !== theme) {
      selectionRef.current = { theme, color:
        getComputedStyle(canvas).getPropertyValue("--selection").trim() ||
        CONTENT_SHAPE_FILL };
    }
    const selection = selectionRef.current.color;
    for (const n of nodes) {
      const x = ox + n.x * scale;
      const y = oy + n.y * scale;
      const w = Math.max(4, n.w * scale);
      const h = Math.max(4, n.h * scale);
      const isSel = n.id === selectedId || selectedSet.has(n.id);
      ctx.globalAlpha = isHidden(n) ? 0.18 : isSel ? 1 : 0.55;
      if (n.kind === "frame") {
        ctx.strokeStyle = colorOf(n);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = colorOf(n);
        ctx.fillRect(x, y, w, h);
      }
      if (isSel) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = selection;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 0.75, y - 0.75, w + 1.5, h + 1.5);
      }
    }
    ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [nodes, selectedId, selectedSet, scale, ox, oy]);
  // Close from the keyboard: unmounting the focused minimap
  // would drop focus to <body>, so hand it back to the toggle
  // button (phone hides it — then the canvas takes focus).
  const closeAndReturnFocus = () => {
    props.onClose();
    requestAnimationFrame(() => {
      const toggle = document.querySelector<HTMLElement>("[data-minimap-toggle]");
      const canvas = document.querySelector<HTMLElement>('[role="application"]');
      const target = minimapFocusReturn(
        toggle != null && toggle.offsetParent != null,
        canvas != null,
      );
      const el = target === "toggle" ? toggle : target === "canvas" ? canvas : null;
      if (el === canvas && canvas) canvas.tabIndex = -1;
      el?.focus({ preventScroll: true });
    });
  };
  return (
    <div role="group" aria-label={t("minimapLabel")} className={`chrome-minimap glass-panel absolute rounded-xl p-1 opacity-90 trans-opacity hover:opacity-100 sm:opacity-70 ${props.raised ? "mini-raised z-dialog" : "z-rail"}`}>
      <Pressable
        aria-label={t("minimapHint")}
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown + - Escape Alt+M"
        title={t("minimapLabel")}
        className="no-press relative block cursor-pointer overflow-hidden rounded-lg bg-surface-2"
        style={{ width: W, height: H, touchAction: "none" }}
        onPointerDown={(e) => {
          capturePointer(e.currentTarget, e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          const w = minimapToWorld(layout, e.clientX - rect.left, e.clientY - rect.top);
          props.onJump(w.x, w.y);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const w = minimapToWorld(layout, e.clientX - rect.left, e.clientY - rect.top);
          props.onJump(w.x, w.y);
        }}
        onKeyDown={(e) => {
          // Only while focused here, so inputs/dialogs/menus keep
          // their keys. Ctrl/Cmd/Alt combos stay global (Alt+M
          // excepted: it closes, like Esc).
          const altM = isMinimapToggleKey({ altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, code: e.code, isComposing: e.nativeEvent.isComposing });
          if (altM || (e.key === "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey)) {
            e.preventDefault();
            e.stopPropagation();
            closeAndReturnFocus();
            return;
          }
          if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
          const jump = minimapKeyJump({ ...layout, viewX, viewY, viewW, viewH }, e.key, e.shiftKey);
          if (jump) {
            e.preventDefault();
            e.stopPropagation();
            props.onJump(jump.x, jump.y);
            return;
          }
          const factor = minimapZoomFactor(e.key);
          if (factor != null) {
            // stopPropagation: the global +/- zoom must not
            // fire a second step for the same press.
            e.preventDefault();
            e.stopPropagation();
            props.onZoom(factor);
          }
        }}
      >
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute left-0 top-0"
          style={{ width: W, height: H }}
        />
        <span
          aria-hidden="true"
          className="absolute rounded-md border border-dim"
          style={{ left: ox + viewX * scale, top: oy + viewY * scale, width: viewW * scale, height: viewH * scale, }}
        />
      </Pressable>
    </div>
  );
}
