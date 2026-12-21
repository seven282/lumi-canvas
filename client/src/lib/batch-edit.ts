// Batch edit logic （批量重命名 / 颜色标记 / 尺寸批量调整，
// v1.2.5). Pure functions the batch dialog and multi-select bar
// share; the dialog only collects options, patches are built here
// so they stay unit-testable and one-entry (no second rename path).

export interface BatchRenameOptions {
  prefix: string;
  start: number;
  find: string;
  replace: string;
  /** Appended after the number, e.g. "-定稿". */
  suffix?: string;
  /** Number step between cards (default 1). */
  step?: number;
  /** Zero-pad width for the number (default 2, clamped 1-6). */
  pad?: number;
  /** "prefix": 前缀+编号；"append": 原名+编号；find 非空时查找替换优先。 */
  mode?: "prefix" | "append";
}

/** Batch rename titles. Find/replace wins when `find` is set;
 *  otherwise prefix+number or original+number, with suffix/step/pad. */
export function batchRenameTitles(
  titles: string[],
  opts: BatchRenameOptions,
): string[] {
  const pad = Math.min(6, Math.max(1, Math.floor(opts.pad ?? 2)));
  const step = Math.max(1, Math.floor(opts.step ?? 1));
  const suffix = (opts.suffix ?? "").trim();
  return titles.map((title, i) => {
    if (opts.find) {
      return title.split(opts.find).join(opts.replace).slice(0, 80) || title;
    }
    const n = String(Math.max(0, Math.floor(opts.start)) + i * step).padStart(pad, "0");
    const base =
      opts.mode === "append"
        ? `${title.trim() || "未命名"} ${n}`
        : `${opts.prefix.trim()} ${n}`.trim();
    return `${base}${suffix ? ` ${suffix}` : ""}`.trim().slice(0, 80) || title;
  });
}

/** Card colour marks （颜色标记）: palette keys in display order with
 *  human labels. Keys mirror CARD_COLORS in lib/tokens. */
export const COLOR_MARKS = [
  { key: "orange", label: "橙" },
  { key: "rose", label: "玫红" },
  { key: "sand", label: "沙金" },
  { key: "lime", label: "青柠" },
  { key: "teal", label: "青" },
  { key: "blue", label: "蓝" },
  { key: "indigo", label: "靛" },
  { key: "violet", label: "紫" },
] as const;

export function isColorMark(key: string): boolean {
  return COLOR_MARKS.some((c) => c.key === key);
}

export function colorMarkLabel(key: string): string {
  return COLOR_MARKS.find((c) => c.key === key)?.label ?? "橙";
}

/** Patches that paint every target with one colour mark. */
export function colorMarkPatches(
  targets: { id: number }[],
  color: string,
): { id: number; color: string }[] {
  const key = isColorMark(color) ? color : "orange";
  return targets.map((t) => ({ id: t.id, color: key }));
}

export type BatchResizeMode = "scale" | "width" | "height" | "same";

export interface BatchResizeOptions {
  mode: BatchResizeMode;
  /** scale: percent (50-300); width/height: target px; same: ignored. */
  value: number;
}

const clampSize = (v: number, lo: number) =>
  Math.round(Math.min(3000, Math.max(lo, v)));

/** Batch resize patches （尺寸批量调整）: scale keeps each card's
 *  ratio, width/height pin one side and scale the other, same makes
 *  every card match the first target's size. Sizes clamp to the
 *  server batch limits (w>=40, h>=24, both <=3000). */
export function batchResizePatches(
  targets: { id: number; w: number; h: number }[],
  opts: BatchResizeOptions,
): { id: number; w: number; h: number }[] {
  const first = targets[0];
  return targets.map((t) => {
    let w = t.w;
    let h = t.h;
    if (opts.mode === "scale") {
      const k = Math.min(3, Math.max(0.1, opts.value / 100));
      w = t.w * k;
      h = t.h * k;
    } else if (opts.mode === "width" && t.w > 0) {
      w = opts.value;
      h = (t.h * opts.value) / t.w;
    } else if (opts.mode === "height" && t.h > 0) {
      h = opts.value;
      w = (t.w * opts.value) / t.h;
    } else if (opts.mode === "same" && first) {
      w = first.w;
      h = first.h;
    }
    return { id: t.id, w: clampSize(w, 40), h: clampSize(h, 24) };
  });
}

// ---- Batch tags (rename/resize/color live in lib/batch-edit) ----
export function batchTags(existing: string[], add: string[], remove: string[]): string[] {
  const drop = new Set(remove);
  const out: string[] = [];
  for (const t of [...existing, ...add]) {
    const tag = t.trim().slice(0, 24);
    if (tag && !drop.has(tag) && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 12);
}
