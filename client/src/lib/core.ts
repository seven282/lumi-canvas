// Pure canvas core: export targets, batch helpers, ZIP/offline/
// ops/perf engines and search-hit ordering. No DOM, no React —
// everything here is unit-tested in tests/ (bun test). Primitives
// and card layers split into lib/primitives.ts /
// lib/card-layers.ts in v1.2.2 (cutout / search-index /
// layout-smart earlier); all are re-exported here so existing
// imports hold.

export * from "./primitives";
export * from "./card-layers";
export * from "./cutout";
export * from "./search-index";
export * from "./layout-smart";
import { IMPORT_BATCH_CAP, MAX_AUTO_RETRIES, OFFLINE_QUEUE_CAP, OPS_LOG_CAP, RECENT_SEARCH_CAP, SLOW_OP_MS } from "./constants";
export { IMPORT_BATCH_CAP, MAX_AUTO_RETRIES, OFFLINE_QUEUE_CAP, OPS_LOG_CAP, RECENT_SEARCH_CAP, SLOW_OP_MS };
import { escapeHtml, parseTags } from "./primitives";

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

// ---- Batch rename / tags -------------------------------------------
/** "前缀 01" style titles, or find/replace when find is given. */
export function batchRenameTitles(
  titles: string[],
  opts: { prefix: string; start: number; find: string; replace: string },
): string[] {
  const find = opts.find;
  return titles.map((title, i) => {
    if (find) return title.split(find).join(opts.replace).slice(0, 80) || title;
    const n = String(Math.max(0, Math.floor(opts.start)) + i).padStart(2, "0");
    return `${opts.prefix.trim()} ${n}`.trim().slice(0, 80) || title;
  });
}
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

// Minimal store-only ZIP writer (no compression: card images are
// already PNG/JPEG/WebP, text entries are small). Keeps the export
// dependency-free and works in older WebViews.
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = (CRC_TABLE[(crc ^ (data[i] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function makeZipBlob(entries: ZipEntry[]): Blob {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime =
    (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate =
    ((Math.max(1980, now.getFullYear()) - 1980) << 9) |
    ((now.getMonth() + 1) << 5) |
    now.getDate();
  const chunks: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 filenames
    local.setUint16(8, 0, true); // store
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, entry.data.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, entry.data);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, 0, true);
    dir.setUint16(12, dosTime, true);
    dir.setUint16(14, dosDate, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, entry.data.length, true);
    dir.setUint32(24, entry.data.length, true);
    dir.setUint16(28, nameBytes.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), nameBytes);

    offset += 30 + nameBytes.length + entry.data.length;
  }
  const centralSize = central.reduce(
    (sum, part) => sum + (part as Uint8Array).length,
    0,
  );
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
    type: "application/zip",
  });
}

/* ---- Shipwright round: reliability / search index / observability ----
   Pure logic for offline queueing, retry policy, crash-draft expiry,
   an in-memory search index and the local error/slow-op log. App.tsx
   owns storage + network; everything decision-shaped lives here so
   tests/reliability.test.ts can pin it down. */

/** Actions safe to replay after a network drop: idempotent-ish edits
 *  of existing cards/edges. Creates/generation/uploads are excluded —
 *  they return new ids or carry megabytes and need a live round-trip. */
export const OFFLINE_REPLAYABLE = [
  "updateNode",
  "batchUpdateNodes",
  "deleteNode",
  "deleteNodes",
  "createEdge",
  "deleteEdge",
  "updateEdgeLabel",
] as const;
export type OfflineAction = (typeof OFFLINE_REPLAYABLE)[number];

export interface OfflineQueueEntry {
  id: string;
  action: OfflineAction;
  args: Record<string, unknown>;
  queuedAt: number;
  label: string;
}


/** Enqueue with coalescing: repeated edits of the same card collapse
 *  into the newest payload (position drags / typing bursts offline
 *  must not replay hundreds of stale writes), deletes dedupe. */
export function enqueueOffline(
  queue: OfflineQueueEntry[],
  entry: OfflineQueueEntry,
): OfflineQueueEntry[] {
  let next = queue;
  if (entry.action === "updateNode") {
    const id = entry.args.id;
    const prev = next.find(
      (e) => e.action === "updateNode" && e.args.id === id,
    );
    next = next.filter(
      (e) => !(e.action === "updateNode" && e.args.id === id),
    );
    if (prev) {
      // Merge, don't replace: a drag (x/y only) after a text edit
      // (data/title) must keep both halves of the offline work.
      entry = {
        ...entry,
        args: { ...prev.args, ...entry.args },
        queuedAt: prev.queuedAt,
      };
    }
  } else if (entry.action === "batchUpdateNodes") {
    // A newer batch supersedes older batches touching the same cards.
    const ids = new Set(
      ((entry.args.updates as { id?: number }[] | undefined) ?? []).map(
        (u) => u.id,
      ),
    );
    const keptUpdates: Record<string, unknown>[] = [];
    next = next.filter((e) => {
      if (e.action !== "batchUpdateNodes") return true;
      const old = ((e.args.updates as Record<string, unknown>[] | undefined) ?? []);
      for (const u of old) {
        if (!ids.has(u.id as number)) keptUpdates.push(u);
      }
      return false;
    });
    if (keptUpdates.length > 0) {
      entry = {
        ...entry,
        args: {
          ...entry.args,
          updates: [
            ...keptUpdates,
            ...((entry.args.updates as Record<string, unknown>[] | undefined) ?? []),
          ],
        },
      };
    }
  } else if (entry.action === "deleteNode" || entry.action === "deleteEdge") {
    next = next.filter(
      (e) => !(e.action === entry.action && e.args.id === entry.args.id),
    );
  } else if (entry.action === "updateEdgeLabel") {
    next = next.filter(
      (e) => !(e.action === "updateEdgeLabel" && e.args.id === entry.args.id),
    );
  }
  next = [...next, entry];
  // Cap: drop oldest first — the newest edits matter most, and a
  // runaway queue must not blow the localStorage quota.
  return next.length > OFFLINE_QUEUE_CAP
    ? next.slice(next.length - OFFLINE_QUEUE_CAP)
    : next;
}

/** Parse a persisted queue; anything malformed is dropped, never
 *  replayed blind (a crafted localStorage entry must not become a
 *  server call with arbitrary action/args). */
export function parseOfflineQueue(raw: string | null): OfflineQueueEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: OfflineQueueEntry[] = [];
    for (const item of parsed.slice(0, OFFLINE_QUEUE_CAP)) {
      if (!item || typeof item !== "object") continue;
      const e = item as Partial<OfflineQueueEntry>;
      if (
        typeof e.id !== "string" ||
        typeof e.action !== "string" ||
        !(OFFLINE_REPLAYABLE as readonly string[]).includes(e.action) ||
        !e.args ||
        typeof e.args !== "object" ||
        Array.isArray(e.args)
      ) {
        continue;
      }
      out.push({
        id: e.id.slice(0, 64),
        action: e.action as OfflineAction,
        args: e.args as Record<string, unknown>,
        queuedAt: typeof e.queuedAt === "number" ? e.queuedAt : 0,
        label: typeof e.label === "string" ? e.label.slice(0, 60) : "离线编辑",
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Exponential backoff with a ceiling: 0.6s, 1.5s, 3.5s, then stop. */
export function retryDelayMs(attempt: number): number {
  return [600, 1500, 3500][attempt] ?? 3500;
}

/** Only transient failures auto-retry. Validation / lock / rate-limit
 *  / conflict errors would fail identically on retry — surface them. */
export function isRetryableFailure(message: string, online: boolean): boolean {
  if (!online) return false;
  const m = message.toLowerCase();
  if (
    /锁定|太频繁|上限|冲突|已在其他|不存在|不合法|太大了|格式|先在|请等/.test(
      message,
    )
  ) {
    return false;
  }
  return /network|fetch|timeout|timed out|连接|网络|超时|503|502|504|econn|socket|aborted/.test(
    m,
  ) || m === "";
}

/** Crash-recovery draft: unsaved inspector text persisted locally.
 *  Fresh for 7 days; older drafts are stale enough to discard. */
export function isDraftFresh(savedAt: number, now: number): boolean {
  return savedAt > 0 && now - savedAt < 7 * 24 * 3600_000 && savedAt <= now + 60_000;
}

/* Local observability: bounded error / slow-operation log kept on
   device and shown in the 数据与安全 panel. No PII, no card content —
   action name, short message, duration, time. */
export interface OpsLogEntry {
  kind: "error" | "slow" | "offline" | "conflict";
  action: string;
  message: string;
  durationMs: number;
  at: number;
}
/** Log desensitization: ops/activity logs keep action + short
 *  message only. Emails, bearer/token-like strings, data URLs and
 *  long opaque ids are masked before anything is stored or sent.
 *  Mirrored in server/src/core.ts (separate bundles, same rules,
 *  both unit-tested). */
export function redactLogText(text: string): string {
  return text
    .replace(/data:[^\s"']+/gi, "data:[已脱敏]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[邮箱已脱敏]")
    .replace(/\b(bearer|token|api[_-]?key|secret|password)\b\s*[:=]?\s*\S+/gi, "$1 [已脱敏]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[长串已脱敏]")
    .replace(/\s+/g, " ")
    .trim();
}
export function appendOpsLog(
  log: OpsLogEntry[],
  entry: OpsLogEntry,
): OpsLogEntry[] {
  const clean: OpsLogEntry = {
    kind: entry.kind,
    action: entry.action.slice(0, 40),
    message: redactLogText(entry.message).slice(0, 160),
    durationMs: Math.max(0, Math.round(entry.durationMs)),
    at: entry.at,
  };
  const next = [...log, clean];
  return next.length > OPS_LOG_CAP ? next.slice(next.length - OPS_LOG_CAP) : next;
}
export function parseOpsLog(raw: string | null): OpsLogEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is OpsLogEntry =>
          !!e &&
          typeof e === "object" &&
          typeof (e as OpsLogEntry).action === "string" &&
          typeof (e as OpsLogEntry).at === "number",
      )
      .slice(-OPS_LOG_CAP);
  } catch {
    return [];
  }
}
export function summarizeOps(log: OpsLogEntry[]): {
  errors: number;
  slow: number;
  offline: number;
  conflicts: number;
  slowestMs: number;
} {
  return {
    errors: log.filter((e) => e.kind === "error").length,
    slow: log.filter((e) => e.kind === "slow").length,
    offline: log.filter((e) => e.kind === "offline").length,
    conflicts: log.filter((e) => e.kind === "conflict").length,
    slowestMs: log.reduce((m, e) => Math.max(m, e.durationMs), 0),
  };
}


/** Stable content hash of a card's data record (sorted keys, FNV-1a).
 *  The server computes the same hash for snapshot previews so the
 *  client can diff a version against the live board without shipping
 *  every card's full data. */
export function stableDataHash(data: Record<string, string>): string {
  const keys = Object.keys(data).sort();
  let hash = 0x811c9dc5;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const k of keys) { mix(k); mix("\u0000"); mix(data[k] ?? ""); mix("\u0001"); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export interface BoardDiffNode {
  id: number; title: string; kind: string;
  x: number; y: number; w: number; h: number;
  hash: string; imageBlobKey: string | null;
}
export interface BoardDiff {
  added: BoardDiffNode[];    // in b, not in a
  removed: BoardDiffNode[];  // in a, not in b
  changed: { before: BoardDiffNode; after: BoardDiffNode }[];
  moved: { before: BoardDiffNode; after: BoardDiffNode }[];
  unchanged: number;
}

/** Diff two board states (version A → version B / version → current). */
export function diffBoardStates(a: BoardDiffNode[], b: BoardDiffNode[]): BoardDiff {
  const byIdA = new Map(a.map((n) => [n.id, n]));
  const byIdB = new Map(b.map((n) => [n.id, n]));
  const diff: BoardDiff = { added: [], removed: [], changed: [], moved: [], unchanged: 0 };
  for (const n of b) if (!byIdA.has(n.id)) diff.added.push(n);
  for (const n of a) {
    const m = byIdB.get(n.id);
    if (!m) { diff.removed.push(n); continue; }
    const contentChanged =
      n.title !== m.title || n.kind !== m.kind || n.hash !== m.hash ||
      n.imageBlobKey !== m.imageBlobKey;
    const geometryChanged =
      Math.abs(n.x - m.x) > 0.5 || Math.abs(n.y - m.y) > 0.5 ||
      Math.abs(n.w - m.w) > 0.5 || Math.abs(n.h - m.h) > 0.5;
    if (contentChanged) diff.changed.push({ before: n, after: m });
    else if (geometryChanged) diff.moved.push({ before: n, after: m });
    else diff.unchanged += 1;
  }
  return diff;
}

/** Merge duplicate cards into the keeper: tags union, blank fields
 *  filled from the extras (first non-blank wins), favourite/lock kept
 *  if any copy had them. The keeper's own non-blank values always win. */
export function mergeDuplicateData(
  keeper: Record<string, string>,
  extras: Record<string, string>[],
): Record<string, string> {
  const out: Record<string, string> = { ...keeper };
  const tags = new Set(parseTags(out.tags));
  for (const extra of extras) {
    for (const t of parseTags(extra.tags)) tags.add(t);
    for (const [k, v] of Object.entries(extra)) {
      if (k === "tags") continue;
      if (!(out[k] ?? "").trim() && v.trim()) out[k] = v;
    }
    if (extra.favorite === "1") out.favorite = "1";
    if (extra.locked === "1" && !(out.locked ?? "").trim()) out.locked = "1";
    if (extra.pinned === "1") out.pinned = "1";
  }
  if (tags.size > 0) out.tags = [...tags].slice(0, 12).join(" ");
  return out;
}

/** Which duplicate to keep by default: the copy carrying the most
 *  information (title, filled fields, tags, favourite, edges). */
export function duplicateKeeperScore(node: {
  title: string; data: Record<string, string>; edgeCount?: number;
}): number {
  const filled = Object.values(node.data).filter((v) => v.trim()).length;
  return filled * 2 + parseTags(node.data.tags).length * 3 +
    (node.title.trim() && node.title.trim() !== "参考图" ? 2 : 0) +
    (node.data.favorite === "1" ? 5 : 0) + (node.edgeCount ?? 0) * 2;
}

/** Generation-queue ETA from the average finished item; null until
 *  at least one item finished (no invented numbers). */
export function queueEtaMs(done: number, total: number, elapsedMs: number): number | null {
  if (done <= 0 || total <= done || elapsedMs <= 0) return null;
  return Math.round((elapsedMs / done) * (total - done));
}

export function formatDurationMs(ms: number): string {
  if (ms < 1000) return "不到 1 秒";
  const s = Math.round(ms / 1000);
  if (s < 60) return `约 ${s} 秒`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest > 0 ? `约 ${m} 分 ${rest} 秒` : `约 ${m} 分钟`;
}

export interface PerfInput {
  nodeCount: number;
  imageCount: number;
  visibleCount: number;
  heapUsedMb: number | null;
  heapLimitMb: number | null;
  deviceMemoryGb: number | null;
}
export interface PerfAssessment {
  level: "ok" | "warn" | "high";
  reasons: string[];
  suggestions: string[];
}

/** Honest performance read-out: only signals the browser actually
 *  exposes (card/image counts are exact; JS heap only where
 *  performance.memory exists; deviceMemory is a coarse bucket). */
export function perfAssessment(input: PerfInput): PerfAssessment {
  const reasons: string[] = [];
  const suggestions: string[] = [];
  let score = 0;
  if (input.nodeCount > 240) { score += 2; reasons.push(`卡片 ${input.nodeCount} 张，数量很多`); }
  else if (input.nodeCount > 120) { score += 1; reasons.push(`卡片 ${input.nodeCount} 张，偏多`); }
  if (input.imageCount > 120) { score += 2; reasons.push(`图片卡 ${input.imageCount} 张，解码和内存压力大`); }
  else if (input.imageCount > 60) { score += 1; reasons.push(`图片卡 ${input.imageCount} 张，偏多`); }
  if (input.heapUsedMb != null && input.heapLimitMb != null && input.heapLimitMb > 0) {
    const ratio = input.heapUsedMb / input.heapLimitMb;
    if (ratio > 0.75) { score += 2; reasons.push(`页面内存已用 ${Math.round(input.heapUsedMb)}MB，接近浏览器上限`); }
    else if (ratio > 0.5) { score += 1; reasons.push(`页面内存已用 ${Math.round(input.heapUsedMb)}MB，偏高`); }
  }
  if (input.deviceMemoryGb != null && input.deviceMemoryGb <= 2 && input.nodeCount > 80) {
    score += 1;
    reasons.push("这台设备内存较小，大画布容易卡");
  }
  if (score >= 3) {
    suggestions.push("开启流畅模式：画布外的卡更早卸载、图片只加载缩略图");
    suggestions.push("检测重复图片并合并，能少加载很多大图");
    suggestions.push("把做完的资产导出资产包后归档到新项目");
  } else if (score >= 1) {
    suggestions.push("开启流畅模式会更跟手");
    suggestions.push("重复图片合并后加载更快");
  }
  return { level: score >= 3 ? "high" : score >= 1 ? "warn" : "ok", reasons, suggestions };
}

/* ---- Round: engineering + batch import + generation retry ---- */

/** App version, kept in sync with package.json / VERSION / CHANGELOG
 *  (the lumi-canvas repo mirrors these files on every release). */
export const APP_VERSION = "1.2.4";

/** One-line summary of this release, shown by 关于 / command palette.
 *  Kept beside APP_VERSION so a version bump updates both together. */
export const APP_RELEASE_NOTE =
  "功能优化：小地图方向键跳转与书签改名、风格预设库与批量变体、重复检测分类与版本对比、UI 图标库与间距标尺、镜头节奏分析与导出预检；UiDesign/Inspector 继续拆分，常量集中到 lib/constants";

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
