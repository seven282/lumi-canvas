// Canvas appearance + batch stacking order （画布背景色 / 卡片

import { CONTENT_CANVAS_BG } from "./tokens";

interface CanvasBgPreset {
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

/** Patches that move every target above ("front") or below ("back") all unselected cards, keeping their relative
 *  order. Already-there cards are omitted so a no-op tap saves nothing. */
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
  // ordered is z-sorted, so its ends are the target min/max;
  // others get one pass (was six spread-map scans).
  const targetMinZ = ordered[0]?.z ?? 0;
  const targetMaxZ = ordered[ordered.length - 1]?.z ?? 0;
  let othersMinZ = Infinity;
  let othersMaxZ = -Infinity;
  for (const n of others) {
    if (n.z < othersMinZ) othersMinZ = n.z;
    if (n.z > othersMaxZ) othersMaxZ = n.z;
  }
  if (mode === "front" && targetMinZ > othersMaxZ) return [];
  if (mode === "back" && targetMaxZ < othersMinZ) return [];
  const patches: { id: number; z: number }[] = [];
  if (mode === "front") {
    const base = othersMaxZ;
    ordered.forEach((n, i) => {
      const z = Math.min(Z_LIMIT, base + 1 + i);
      if (z !== n.z) patches.push({ id: n.id, z });
    });
  } else {
    const base = othersMinZ;
    ordered.forEach((n, i) => {
      const z = Math.max(-Z_LIMIT, base - ordered.length + i);
      if (z !== n.z) patches.push({ id: n.id, z });
    });
  }
  return patches;
}
