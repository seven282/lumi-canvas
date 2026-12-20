// Canvas appearance + batch stacking order （画布背景色 / 卡片
// 置顶置底批量， v1.2.8). Background presets are per-device
// (prefs.ts); "default" follows the theme tokens, the rest pin a
// board colour + dot colour pair with enough contrast either way.
// Batch front/back preserves the selection's relative order and
// only rewrites z for the selected cards.

import { CONTENT_CANVAS_BG } from "./tokens";

export interface CanvasBgPreset {
  key: string;
  label: string;
  /** null = follow theme (--canvas / --dot tokens). */
  bg: string | null;
  dot: string | null;
}

export const CANVAS_BG_PRESETS: CanvasBgPreset[] = [
  { key: "default", label: "跟随主题", bg: null, dot: null },
  { key: "ink", label: "墨黑", bg: CONTENT_CANVAS_BG.ink ?? null, dot: "rgba(255,255,255,0.14)" },
  { key: "slate", label: "石板灰", bg: CONTENT_CANVAS_BG.slate ?? null, dot: "rgba(255,255,255,0.16)" },
  { key: "paper", label: "纸白", bg: CONTENT_CANVAS_BG.paper ?? null, dot: "rgba(60,50,30,0.18)" },
  { key: "mist", label: "雾蓝", bg: CONTENT_CANVAS_BG.mist ?? null, dot: "rgba(40,70,110,0.20)" },
  { key: "sage", label: "鼠尾草", bg: CONTENT_CANVAS_BG.sage ?? null, dot: "rgba(60,90,50,0.20)" },
];

export function canvasBgOf(key: string | null | undefined): CanvasBgPreset {
  return (
    CANVAS_BG_PRESETS.find((p) => p.key === key) ??
    (CANVAS_BG_PRESETS[0] as CanvasBgPreset)
  );
}

export function nextCanvasBg(key: string): CanvasBgPreset {
  const i = Math.max(0, CANVAS_BG_PRESETS.findIndex((p) => p.key === key));
  return CANVAS_BG_PRESETS[(i + 1) % CANVAS_BG_PRESETS.length] as CanvasBgPreset;
}

export type StackMode = "front" | "back";

const Z_LIMIT = 1_000_000;

/** Patches that move every target above ("front") or below
 *  ("back") all unselected cards, keeping their relative order.
 *  Already-there cards are omitted so a no-op tap saves nothing. */
export function batchStackPatches(
  all: { id: number; z: number }[],
  targets: { id: number; z: number }[],
  mode: StackMode,
): { id: number; z: number }[] {
  if (targets.length === 0) return [];
  const targetIds = new Set(targets.map((t) => t.id));
  const others = all.filter((n) => !targetIds.has(n.id));
  if (others.length === 0) return [];
  const ordered = [...targets].sort((a, b) => a.z - b.z || a.id - b.id);
  // Already entirely above/below everything else: keep the
  // existing z gaps instead of rewriting them for nothing.
  if (
    mode === "front" &&
    Math.min(...ordered.map((n) => n.z)) >
      Math.max(...others.map((n) => n.z))
  ) {
    return [];
  }
  if (
    mode === "back" &&
    Math.max(...ordered.map((n) => n.z)) <
      Math.min(...others.map((n) => n.z))
  ) {
    return [];
  }
  const patches: { id: number; z: number }[] = [];
  if (mode === "front") {
    const base = Math.max(...others.map((n) => n.z));
    ordered.forEach((n, i) => {
      const z = Math.min(Z_LIMIT, base + 1 + i);
      if (z !== n.z) patches.push({ id: n.id, z });
    });
  } else {
    const base = Math.min(...others.map((n) => n.z));
    ordered.forEach((n, i) => {
      const z = Math.max(-Z_LIMIT, base - ordered.length + i);
      if (z !== n.z) patches.push({ id: n.id, z });
    });
  }
  return patches;
}
