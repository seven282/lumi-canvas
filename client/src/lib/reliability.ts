// Reliability engine: offline queue, retry policy, crash-draft
// expiry, ops log, board diff, duplicate merge, perf assessment.
import { OFFLINE_QUEUE_CAP, OPS_LOG_CAP } from "./constants";
import { parseTags } from "./primitives";

/* ---- Shipwright round: reliability / search index / observability ----
   Pure logic for offline queueing, retry policy, crash-draft expiry,
   an in-memory search index and the local error/slow-op log. App.tsx
   owns storage + network; everything decision-shaped lives here so
   tests/reliability.test.ts can pin it down. */

/** Replay-safe actions: idempotent edits of existing
 *  cards/edges. Creates/generation/uploads excluded. */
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

/** Enqueue coalescing: repeated edits collapse to the
 *  newest payload; deletes dedupe. */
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

/** Parse a persisted queue; malformed entries drop, never
 *  replay blind (crafted localStorage must not call server). */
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
/** Log desensitization: emails, token-like strings, data
 *  URLs, long ids masked before storage. Mirrored in
 *  server/src/core.ts, both unit-tested. */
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

/** Stable data hash (sorted keys, FNV-1a); server computes
 *  the same for snapshot diffs without shipping full data. */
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

/** Merge duplicates into the keeper: tags union, blanks
 *  filled (first non-blank), favourite/lock kept. Keeper
 *  non-blank values always win. */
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

/** Performance read-out: only signals the browser exposes
 *  (heap only where performance.memory exists). */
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


/** Inspector draft restore guard (review #397): localStorage
 *  is untrusted — keep only string values, bounded keys/lengths. */
export function sanitizeDraft(raw: unknown): {
  title?: string; data?: Record<string, string>; color?: string;
  savedAt?: number; baseline?: string;
} {
  if (!raw || typeof raw !== "object") return {};
  const d = raw as Record<string, unknown>;
  const out: ReturnType<typeof sanitizeDraft> = {};
  if (typeof d.title === "string") out.title = d.title.slice(0, 80);
  if (typeof d.color === "string") out.color = d.color.slice(0, 20);
  if (typeof d.savedAt === "number" && Number.isFinite(d.savedAt))
    out.savedAt = d.savedAt;
  if (typeof d.baseline === "string") out.baseline = d.baseline.slice(0, 200);
  if (d.data && typeof d.data === "object" && !Array.isArray(d.data)) {
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(d.data as Record<string, unknown>)) {
      if (Object.keys(data).length >= 128) break;
      if (typeof v === "string") data[k.slice(0, 64)] = v.slice(0, 120000);
    }
    out.data = data;
  }
  return out;
}
