// Pure canvas core: export targets, batch helpers, ZIP/offline/
// ops/perf engines and search-hit ordering. No DOM, no React —
// everything here is unit-tested in tests/ (bun test). Primitives
// and card layers split into lib/primitives.ts /
// lib/card-layers.ts in v1.2.2 (cutout / search-index /
// layout-smart earlier; reliability engine split in v1.3.9);
// all are re-exported here so existing imports hold.
//
// @deprecated barrel (review item 36): this file re-exports 13
// submodules and is imported from ~97 places, so touching any
// submodule recompiles/reviews the whole graph. New code must
// import the concrete submodule directly (./primitives,
// ./card-layers, ./reliability, ...); scripts/lint.mjs
// ratchets the existing reference count down file by file.
// The re-exports stay until the count reaches zero.

export * from "./primitives";
export * from "./card-layers";
export * from "./cutout";
export * from "./search-index";
export * from "./layout-smart";
export * from "./batch-edit";
export * from "./shortcuts";
export * from "./gen-strength";
export * from "./image-format";
export * from "./shot-numbering";
export * from "./zip";
export * from "./zip-async";
export * from "./reliability";
import { IMPORT_BATCH_CAP, MAX_AUTO_RETRIES, OFFLINE_QUEUE_CAP, OPS_LOG_CAP, RECENT_SEARCH_CAP, SLOW_OP_MS } from "./constants";
import { escapeHtml } from "./primitives";
export { IMPORT_BATCH_CAP, MAX_AUTO_RETRIES, OFFLINE_QUEUE_CAP, OPS_LOG_CAP, RECENT_SEARCH_CAP, SLOW_OP_MS };

/** A card's title lives only above the card （顶部标题）; the card body
 *  and every export show content alone. Older / AI-written cards
 *  often repeat the title as the body's first line (plain, a
 *  Markdown heading, bold, or with a trailing colon / role note) —
 *  strip that one line so the title never appears twice. Anything
 *  else is returned untouched, and stored data is never rewritten:
 *  this is display/export normalisation only. */
export function stripLeadingTitle(
  text: string | undefined,
  title: string | undefined,
): string {
  const body = text ?? "";
  const t = (title ?? "").trim();
  if (!t || !body.trim()) return body;
  const lines = body.split("\n");
  const firstIdx = lines.findIndex((l) => l.trim());
  if (firstIdx < 0) return body;
  const first = (lines[firstIdx] ?? "")
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:\*\*|__)(.+)(?:\*\*|__)$/, "$1")
    .trim()
    .replace(/[:：]$/, "")
    .trim();
  const isTitleLine =
    first === t ||
    (first.startsWith(t) && /^[（(].*[）)]$/.test(first.slice(t.length).trim()));
  if (!isTitleLine) return body;
  return lines
    .slice(firstIdx + 1)
    .join("\n")
    .replace(/^\n+/, "");
}

/** What the export menu's 代码 group acts on. The selection is the
 *  scope (Figma/Jimeng export-selected semantics): a selected UI
 *  frame exports its own code, a selected picture card exports that
 *  picture (PNG / image-page HTML) — never some other frame's code —
 *  and only an empty selection falls back to every UI frame. */
export interface ExportTargetNode {
  id: number;
  kind: string;
  title: string;
  imageUrl: string | null;
}
export type CodeExportTarget<T extends ExportTargetNode> =
  | { mode: "selected-ui"; frames: T[] }
  | { mode: "all-ui"; frames: T[] }
  | { mode: "selected-image"; node: T }
  | { mode: "selected-lottie"; node: T }
  | { mode: "blocked"; reason: string };

export function resolveCodeExportTarget<T extends ExportTargetNode>(
  selection: T[],
  allUiFrames: T[],
): CodeExportTarget<T> {
  if (selection.length === 0) return { mode: "all-ui", frames: allUiFrames };
  const frames = selection.filter((n) => n.kind === "ui");
  if (frames.length > 0) return { mode: "selected-ui", frames };
  const only = selection.length === 1 ? selection[0] : undefined;
  if (only && only.kind === "lottie" && only.imageUrl) {
    return { mode: "selected-lottie", node: only };
  }
  if (only && only.imageUrl && only.kind !== "audio" && only.kind !== "lottie") {
    return { mode: "selected-image", node: only };
  }
  return {
    mode: "blocked",
    reason:
      selection.length === 1
        ? `已选中「${only?.title || "未命名"}」，它不是 UI 画板，代码导出不会改导其它画板；取消选中可导出全部画板`
        : `已选中 ${selection.length} 张非 UI 卡，代码导出不会改导其它画板；取消选中可导出全部画板`,
  };
}

/** Single-file HTML page for one picture card （视觉稿）: the image is
 *  embedded as a data URL so the file is self-contained offline,
 *  title shown once above it, matching the canvas top label. Only
 *  raster data URLs are embedded; anything else renders no image
 *  rather than an attacker-controlled src. */
export function buildImagePageHtml(opts: {
  title: string;
  boardName: string;
  imageDataUrl: string;
}): string {
  const title = opts.title.trim() || "未命名";
  const safeSrc = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(
    opts.imageDataUrl,
  )
    ? opts.imageDataUrl
    : "";
  return `<!doctype html>
<!--
  ${escapeHtml(title).replace(/--+/g, "-")} — 由无限画布工作台导出（选中卡图片页，可直接编辑）
  这是图片卡的视觉稿，图片已内嵌在本文件里，离线打开也在；
  改标题改 h1 标签，换图替换 img 标签的 src。
-->
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: #f2f2f7; color: #17171a;
      font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
      display: grid; place-items: start center; padding: 24px 16px 48px; }
    main { width: min(430px, 100%); }
    h1 { font-size: 20px; letter-spacing: -0.01em; margin: 0 0 4px; }
    .sub { color: #6b6b76; font-size: 13px; margin: 0 0 16px; }
    figure { margin: 0; background: #fff; border-radius: 20px; overflow: hidden;
      box-shadow: 0 16px 44px rgba(0, 0, 0, 0.14); }
    figure img { display: block; width: 100%; height: auto; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p class="sub">${escapeHtml(opts.boardName)} · 视觉稿图片页</p>
    <figure>${safeSrc ? `<img src="${safeSrc}" alt="${escapeHtml(title)}">` : ""}</figure>
  </main>
</body>
</html>
`;
}

// ---- Multi-angle generation ----------------------------------------
export const ANGLE_DEFS = [
  { key: "front", label: "正面", slot: "slotFront", instruction: "front view, facing the camera straight on, full body, character turnaround sheet style, plain clean background" },
  { key: "side", label: "侧面", slot: "slotSide", instruction: "side profile view, facing left, full body, character turnaround sheet style, plain clean background" },
  { key: "back", label: "背面", slot: "slotBack", instruction: "back view, seen from behind, full body, character turnaround sheet style, plain clean background" },
  { key: "top", label: "俯视", slot: "", instruction: "top-down high angle view looking down at the character, full body, plain clean background" },
  { key: "expressions", label: "表情集", slot: "slotExpressions", instruction: "expression sheet, same character head in a 3x3 grid with nine different expressions, plain clean background" },
] as const;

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

// ---- Command palette filtering --------------------------------------
export function commandMatches(query: string, label: string, keywords: string): boolean {
  const q = query.trim().toLowerCase().replace(/^>/, "").trim();
  if (!q) return true;
  const hay = `${label} ${keywords}`.toLowerCase();
  return q.split(/\s+/).every((part) => hay.includes(part));
}

// ---- Contrast (WCAG relative luminance) -----------------------------
export function contrastRatio(fg: string, bg: string): number {
  const lum = (hex: string) => {
    const m = hex.replace("#", "");
    const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
    const chan = (i: number) => {
      const v = parseInt(full.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * chan(0) + 0.7152 * chan(2) + 0.0722 * chan(4);
  };
  const a = lum(fg); const b = lum(bg);
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/* ---- Round: engineering + batch import + generation retry ---- */

/** App version, kept in sync with package.json / VERSION / CHANGELOG
 *  (the lumi-canvas repo mirrors these files on every release). */
export const APP_VERSION = "1.6.37";

/** One-line summary of this release, shown by 关于 / command palette.
 *  Kept beside APP_VERSION so a version bump updates both together. */
export const APP_RELEASE_NOTE =
  "修复 CI：补齐门禁依赖与 SDK shim，公开仓库 Actions 跑通全门禁";

export type ImportFileKind = "image" | "audio" | "lottie";

/** Classify a dropped / picked file for batch import. MIME first,
 *  extension fallback (Android pickers often report no MIME). */
export function classifyImportFile(name: string, mime: string): ImportFileKind | null {
  const m = (mime || "").toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("audio/")) return "audio";
  if (m === "application/json") return "lottie";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  if (["mp3", "wav", "m4a", "ogg", "aac", "flac", "webm"].includes(ext)) return "audio";
  if (ext === "json") return "lottie";
  return null;
}

/** One batch import is capped so a whole photo library dropped by
 *  accident cannot flood the board / upload queue. */

export interface ImportPlan<T> {
  accepted: { file: T; kind: ImportFileKind }[];
  skipped: number;
  overflow: number;
}

export function planImportBatch<T extends { name: string; type: string }>(
  files: T[],
  cap: number = IMPORT_BATCH_CAP,
): ImportPlan<T> {
  const accepted: { file: T; kind: ImportFileKind }[] = [];
  let skipped = 0;
  let overflow = 0;
  for (const file of files) {
    const kind = classifyImportFile(file.name, file.type);
    if (!kind) { skipped += 1; continue; }
    if (accepted.length >= cap) { overflow += 1; continue; }
    accepted.push({ file, kind });
  }
  return { accepted, skipped, overflow };
}

/** Grid spot for the i-th card of a batch import, centred on the
 *  drop point / viewport centre so the whole batch lands in view. */
export function importGridSpot(
  index: number,
  total: number,
  origin: { x: number; y: number },
  cellW: number,
  cellH: number,
  gap = 28,
): { x: number; y: number } {
  const cols = Math.max(1, Math.ceil(Math.sqrt(Math.max(1, total))));
  const rows = Math.max(1, Math.ceil(total / cols));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: origin.x + (col - (cols - 1) / 2) * (cellW + gap),
    y: origin.y + (row - (rows - 1) / 2) * (cellH + gap),
  };
}

/** Honest generation-cost hint: counts generations, never invents a
 *  money price (the platform does not expose one). */
export function generationCostHint(count: number): string {
  if (count <= 1) return "将生成 1 张图（消耗 1 次生成）";
  return `将依次生成 ${count} 张图（消耗 ${count} 次生成），失败会自动重试 1 次`;
}

/** Generation auto-retry: one extra attempt for transient failures
 *  (network / timeout / busy / 5xx). Validation, rate-limit and
 *  content errors would fail identically — surface them instead. */
export function shouldAutoRetryGeneration(message: string, attempt: number): boolean {
  if (attempt >= 1) return false;
  if (/太频繁|上限|不合法|格式|不存在|锁定|冲突|内容|审核|不支持|太大了/.test(message)) return false;
  const m = message.toLowerCase();
  return m === "" || /network|fetch|timeout|timed out|连接|网络|超时|繁忙|稍后|503|502|504|429|econn|socket|aborted|overloaded|try again/.test(m);
}

/** Recent searches for the global search palette: newest first,
 *  de-duplicated case-insensitively, capped. Command queries
 *  (leading ">") and blanks are never recorded. */

export function pushRecentSearch(list: string[], rawQuery: string): string[] {
  const query = rawQuery.trim().replace(/\s+/g, " ");
  if (!query || query.startsWith(">")) return list;
  const rest = list.filter((q) => q.toLowerCase() !== query.toLowerCase());
  return [query, ...rest].slice(0, RECENT_SEARCH_CAP);
}

/** Parse the persisted recent-search list; anything malformed
 *  (non-JSON, non-array, non-string / blank / command entries,
 *  duplicates) is dropped instead of breaking the palette. */
export function parseRecentSearches(raw: string | null): string[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: string[] = [];
  for (const entry of parsed) {
    if (typeof entry !== "string") continue;
    const query = entry.trim().replace(/\s+/g, " ");
    if (!query || query.startsWith(">")) continue;
    if (out.some((q) => q.toLowerCase() === query.toLowerCase())) continue;
    out.push(query);
    if (out.length >= RECENT_SEARCH_CAP) break;
  }
  return out;
}

/* Search-result navigation for the asset list's card search
   （搜索卡片）: hits are walked in canvas reading order
   (top-to-bottom, then left-to-right) so 上一个 / 下一个 moves
   predictably across the board instead of jumping around by
   relevance score. Pure logic — the UI only renders and focuses. */
export interface SearchHitSpot {
  id: number;
  x: number;
  y: number;
}

/** Order search hits for navigation: reading order on the canvas
 *  (y, then x), id as the stable tiebreak. Input is not mutated. */
export function orderSearchHits<T extends SearchHitSpot>(
  hits: readonly T[],
): T[] {
  return [...hits].sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
}

/** Index after stepping through hits, wrapping at both ends.
 *  `current < 0` means "not jumped yet": 下一个 lands on the first
 *  hit, 上一个 on the last. Returns -1 when there are no hits, so
 *  callers can show the empty state instead of jumping nowhere. */
export function stepSearchHitIndex(
  current: number,
  total: number,
  delta: number,
): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return delta < 0 ? total - 1 : 0;
  return (((current + delta) % total) + total) % total;
}

/** Id of the hit to jump to next, given ordered hit ids and the
 *  current hit id (null before the first jump, or an id that has
 *  left the hit list after the query / filters changed — both
 *  restart from the nearest end). Null when there are no hits. */
export function nextSearchHitId(
  hitIds: readonly number[],
  currentId: number | null,
  delta: number,
): number | null {
  if (hitIds.length === 0) return null;
  const current = currentId == null ? -1 : hitIds.indexOf(currentId);
  const idx = stepSearchHitIndex(current, hitIds.length, delta);
  return idx >= 0 ? (hitIds[idx] ?? null) : null;
}

/** "3/12" hit counter: 0 before the first jump, "0/0" with no hits. */
export function searchHitCountLabel(currentIndex: number, total: number): string {
  if (total <= 0) return "0/0";
  const shown =
    currentIndex >= 0 && currentIndex < total ? currentIndex + 1 : 0;
  return `${shown}/${total}`;
}

/* ---- Card lock （卡片锁定，防误拖定稿资产） -------------------------
 * The lock flag lives in the card's existing JSON data
 * (data.layerLocked === "1"); old cards without the field are
 * unlocked. Distinct from data.locked, which locks a character /
 * subject card's reference image + consistency prompt. */

export function isCardLocked(data: Record<string, string>): boolean {
  return data.layerLocked === "1";
}

/** Target state for a batch lock toggle: any unlocked card in the
 *  set (mixed or all-unlocked) locks everything first; only an
 *  all-locked set unlocks. Null for an empty set (no-op). */
export function cardLockBatchTarget(
  datas: readonly Record<string, string>[],
): boolean | null {
  if (datas.length === 0) return null;
  return datas.some((d) => !isCardLocked(d));
}

/** Copy of card data without the lock flag: a duplicated / pasted /
 *  template-applied card starts unlocked so it can be placed
 *  freely; the original keeps its lock. Other fields untouched. */
export function withoutCardLock(
  data: Record<string, string>,
): Record<string, string> {
  if (!("layerLocked" in data)) return data;
  const next = { ...data };
  delete next.layerLocked;
  return next;
}
