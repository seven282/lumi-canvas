// Shipwright round: offline queue, retry policy, crash drafts,
// search index, ops log (client core) + rate limiting and optimistic
// locking (server core). These pin the decision logic the App and
// actions wire into network/DB calls.
import { describe, expect, test } from "bun:test";
import { appendOpsLog, enqueueOffline, isDraftFresh, isRetryableFailure, parseOfflineQueue, parseOpsLog, retryDelayMs, summarizeOps, type OfflineQueueEntry } from "../client/src/lib/reliability";
import { buildSearchIndex, matchesAllTerms, parseSearchQuery, searchIndexQuery } from "../client/src/lib/search-index";
import { OFFLINE_QUEUE_CAP } from "../client/src/lib/constants";
import {
  expectedUpdatedAtSchema,
  optimisticLockConflict,
  rateLimitDecision,
} from "../server/src/core";

const entry = (
  action: OfflineQueueEntry["action"],
  args: Record<string, unknown>,
  id = Math.random().toString(36).slice(2),
): OfflineQueueEntry => ({ id, action, args, queuedAt: 1000, label: "编辑" });

describe("offline queue coalescing", () => {
  test("drag after text edit keeps both halves", () => {
    let q = enqueueOffline([], entry("updateNode", { id: 7, data: { prompt: "a" }, title: "小鹿" }));
    q = enqueueOffline(q, entry("updateNode", { id: 7, x: 10, y: 20 }));
    expect(q.length).toBe(1);
    expect(q[0]?.args).toMatchObject({ id: 7, x: 10, title: "小鹿" });
    expect((q[0]?.args.data as { prompt: string }).prompt).toBe("a");
  });
  test("newer text edit wins over older", () => {
    let q = enqueueOffline([], entry("updateNode", { id: 7, data: { prompt: "old" } }));
    q = enqueueOffline(q, entry("updateNode", { id: 7, data: { prompt: "new" } }));
    expect(q.length).toBe(1);
    expect((q[0]?.args.data as { prompt: string }).prompt).toBe("new");
  });
  test("batch merge keeps untouched cards", () => {
    let q = enqueueOffline([], entry("batchUpdateNodes", { updates: [{ id: 1, x: 1 }, { id: 2, x: 2 }] }));
    q = enqueueOffline(q, entry("batchUpdateNodes", { updates: [{ id: 2, x: 99 }] }));
    expect(q.length).toBe(1);
    const updates = q[0]?.args.updates as { id: number; x: number }[];
    expect(updates).toContainEqual({ id: 1, x: 1 });
    expect(updates).toContainEqual({ id: 2, x: 99 });
  });
  test("deletes dedupe and queue is capped", () => {
    let q = enqueueOffline([], entry("deleteNode", { id: 3 }));
    q = enqueueOffline(q, entry("deleteNode", { id: 3 }));
    expect(q.length).toBe(1);
    for (let i = 0; i < OFFLINE_QUEUE_CAP + 20; i++) {
      q = enqueueOffline(q, entry("deleteEdge", { id: i }));
    }
    expect(q.length).toBe(OFFLINE_QUEUE_CAP);
  });
  test("persisted queue parsing rejects crafted entries", () => {
    const raw = JSON.stringify([
      { id: "a", action: "updateNode", args: { id: 1 }, queuedAt: 1, label: "x" },
      { id: "b", action: "generateFromCard", args: {}, queuedAt: 1, label: "evil" },
      { id: "c", action: "deleteNode", args: "nope", queuedAt: 1 },
      "junk",
      null,
    ]);
    const parsed = parseOfflineQueue(raw);
    expect(parsed.length).toBe(1);
    expect(parsed[0]?.action).toBe("updateNode");
    expect(parseOfflineQueue("not json")).toEqual([]);
    expect(parseOfflineQueue(null)).toEqual([]);
  });
});

describe("retry policy", () => {
  test("backoff grows and caps", () => {
    expect(retryDelayMs(0)).toBe(600);
    expect(retryDelayMs(1)).toBe(1500);
    expect(retryDelayMs(9)).toBe(3500);
  });
  test("only transient failures retry", () => {
    expect(isRetryableFailure("network error", true)).toBe(true);
    expect(isRetryableFailure("fetch timeout", true)).toBe(true);
    expect(isRetryableFailure("network error", false)).toBe(false);
    expect(isRetryableFailure("这张卡已锁定一致性提示词", true)).toBe(false);
    expect(isRetryableFailure("图片生成太频繁了，请等 30 秒再试", true)).toBe(false);
    expect(isRetryableFailure("这张卡已在其他设备修改", true)).toBe(false);
  });
});

describe("crash draft freshness", () => {
  test("fresh within 7 days, stale after, future rejected", () => {
    const now = 1_800_000_000_000;
    expect(isDraftFresh(now - 3600_000, now)).toBe(true);
    expect(isDraftFresh(now - 8 * 24 * 3600_000, now)).toBe(false);
    expect(isDraftFresh(now + 3600_000, now)).toBe(false);
    expect(isDraftFresh(0, now)).toBe(false);
  });
});

describe("search index", () => {
  const index = buildSearchIndex([
    { id: 1, title: "小鹿定稿", tags: "定稿 主体", kindLabel: "参考图", fieldValues: ["治愈乖巧", "fluffy deer"] },
    { id: 2, title: "镜头 01", tags: "", kindLabel: "镜头", fieldValues: ["小鹿走进森林"] },
    { id: 3, title: "森林背景", tags: "场景", kindLabel: "参考图", fieldValues: [""] },
  ]);
  test("title prefix beats field hit", () => {
    const hits = searchIndexQuery(index, "小鹿");
    expect(hits.map((h) => h.id)).toEqual([1, 2]);
    expect(hits[0]?.score).toBe(0);
    expect(hits[1]?.score).toBe(4);
  });
  test("tags and kind match, empty query matches nothing", () => {
    expect(searchIndexQuery(index, "场景").map((h) => h.id)).toEqual([3]);
    expect(searchIndexQuery(index, "镜头").map((h) => h.id)).toEqual([2]);
    expect(searchIndexQuery(index, "  ")).toEqual([]);
    expect(searchIndexQuery(index, "不存在的词")).toEqual([]);
  });
  test("multi-keyword AND across title, tags and fields", () => {
    // 小鹿 in title + 定稿 in tags -> only card 1.
    expect(searchIndexQuery(index, "小鹿 定稿").map((h) => h.id)).toEqual([1]);
    // 小鹿 in fields + 森林 in fields -> only card 2.
    expect(searchIndexQuery(index, "小鹿 森林").map((h) => h.id)).toEqual([2]);
    // One term unmatched anywhere -> no hit, however good the rest.
    expect(searchIndexQuery(index, "小鹿 不存在")).toEqual([]);
    // Extra whitespace and case are normalised.
    expect(searchIndexQuery(index, "  fluffy   DEER ").map((h) => h.id)).toEqual([1]);
  });
  test("matchesAllTerms gates library and board filters the same way", () => {
    expect(matchesAllTerms("小鹿 定稿 参考图", "小鹿 定稿")).toBe(true);
    expect(matchesAllTerms("小鹿 定稿 参考图", "小鹿 森林")).toBe(false);
    expect(matchesAllTerms("anything", "  ")).toBe(true);
  });
  test("#tag matches the tags field only, -term excludes anywhere", () => {
    // 定稿 is a tag on card 1 and in its title; 场景 is only a tag.
    expect(searchIndexQuery(index, "#定稿").map((h) => h.id)).toEqual([1]);
    expect(searchIndexQuery(index, "#场景").map((h) => h.id)).toEqual([3]);
    // 森林 appears in card 2 fields and card 3 title, but is nobody's
    // tag, so #森林 finds nothing while plain 森林 finds both.
    expect(searchIndexQuery(index, "#森林")).toEqual([]);
    expect(searchIndexQuery(index, "小鹿 -森林").map((h) => h.id)).toEqual([1]);
    expect(searchIndexQuery(index, "-森林").map((h) => h.id)).toEqual([1]);
    // Combined: tag + include + exclude.
    expect(searchIndexQuery(index, "#主体 小鹿 -森林").map((h) => h.id)).toEqual([1]);
    expect(searchIndexQuery(index, "#主体 -定稿")).toEqual([]);
    // Lone syntax tokens are ignored, not searched literally.
    expect(searchIndexQuery(index, "# -")).toEqual([]);
    expect(searchIndexQuery(index, "小鹿 #").map((h) => h.id)).toEqual([1, 2]);
  });
  test("matchesAllTerms honours #tag and -term in joined haystacks", () => {
    expect(matchesAllTerms("小鹿定稿 定稿 主体 参考图", "#定稿")).toBe(true);
    expect(matchesAllTerms("小鹿定稿 定稿 主体 参考图", "-森林")).toBe(true);
    expect(matchesAllTerms("镜头 小鹿走进森林", "小鹿 -森林")).toBe(false);
    expect(matchesAllTerms("anything", "# -")).toBe(true);
    // With a tags field given, #tag checks that field only: a title
    // containing the word does not count, and tagless items (projects,
    // tagsText "") never match a #tag query.
    expect(matchesAllTerms("小鹿定稿 参考图", "#定稿", "主体")).toBe(false);
    expect(matchesAllTerms("小鹿定稿 参考图", "#定稿", "定稿 主体")).toBe(true);
    expect(matchesAllTerms("小鹿lumi", "#小鹿", "")).toBe(false);
    expect(matchesAllTerms("小鹿lumi", "小鹿", "")).toBe(true);
  });
  test("quoted phrase matches as one exact phrase, spaces inside kept", () => {
    const idx = buildSearchIndex([
      { id: 1, title: "小鹿 lumi 定稿", tags: "定稿", kindLabel: "主体", fieldValues: [""] },
      { id: 2, title: "小鹿和 lumi", tags: "", kindLabel: "主体", fieldValues: ["lumi 小鹿"] },
      { id: 3, title: "森林", tags: "场景", kindLabel: "参考图", fieldValues: ["小鹿 lumi 走进森林"] },
    ]);
    // Only cards containing the contiguous phrase hit; card 2 has both
    // words but never adjacent in that order.
    expect(searchIndexQuery(idx, '"小鹿 lumi"').map((h) => h.id)).toEqual([1, 3]);
    // Unquoted, the same words are AND terms and card 2 joins in.
    expect(searchIndexQuery(idx, "小鹿 lumi").map((h) => h.id)).toContain(2);
    // Chinese curly quotes work the same; extra inner spaces collapse.
    expect(searchIndexQuery(idx, "“小鹿  lumi”").map((h) => h.id)).toEqual([1, 3]);
    expect(parseSearchQuery('"小鹿 lumi"')).toEqual({ include: ["小鹿 lumi"], tags: [], exclude: [], kinds: [], colors: [] });
    expect(matchesAllTerms("小鹿 lumi 定稿", '"小鹿 lumi"')).toBe(true);
    expect(matchesAllTerms("lumi 小鹿", '"小鹿 lumi"')).toBe(false);
  });
  test('-"phrase" excludes the whole phrase only', () => {
    const idx = buildSearchIndex([
      { id: 1, title: "小鹿 lumi", tags: "", kindLabel: "主体", fieldValues: [""] },
      { id: 2, title: "小鹿", tags: "", kindLabel: "主体", fieldValues: ["lumi 在别处"] },
    ]);
    expect(searchIndexQuery(idx, '小鹿 -"小鹿 lumi"').map((h) => h.id)).toEqual([2]);
    expect(parseSearchQuery('-"小鹿 lumi"')).toEqual({ include: [], tags: [], exclude: ["小鹿 lumi"], kinds: [], colors: [] });
    expect(matchesAllTerms("小鹿 lumi", '-"小鹿 lumi"')).toBe(false);
    expect(matchesAllTerms("小鹿 和 lumi", '-"小鹿 lumi"')).toBe(true);
  });
  test("unclosed quote and empty quotes degrade gracefully", () => {
    // Mid-typing: the lone quote is dropped, words match as plain terms.
    expect(parseSearchQuery('"小鹿 lumi')).toEqual({ include: ["小鹿", "lumi"], tags: [], exclude: [], kinds: [], colors: [] });
    expect(searchIndexQuery(index, '"小鹿 定稿').map((h) => h.id)).toEqual([1]);
    expect(matchesAllTerms("小鹿定稿", '"小鹿')).toBe(true);
    // Empty quotes are ignored, never searched literally.
    expect(parseSearchQuery('""')).toEqual({ include: [], tags: [], exclude: [], kinds: [], colors: [] });
    expect(searchIndexQuery(index, '""')).toEqual([]);
    expect(searchIndexQuery(index, '小鹿 ""').map((h) => h.id)).toEqual([1, 2]);
    expect(matchesAllTerms("anything", '""')).toBe(true);
  });
  test("phrase combines with #tag, -term and plain AND terms", () => {
    const idx = buildSearchIndex([
      { id: 1, title: "小鹿 lumi 定稿", tags: "定稿 主体", kindLabel: "主体", fieldValues: ["治愈"] },
      { id: 2, title: "小鹿 lumi 草稿", tags: "草稿", kindLabel: "主体", fieldValues: ["治愈"] },
      { id: 3, title: "小鹿 lumi 定稿", tags: "定稿", kindLabel: "主体", fieldValues: ["森林"] },
    ]);
    expect(searchIndexQuery(idx, '"小鹿 lumi" #定稿 -森林 治愈').map((h) => h.id)).toEqual([1]);
    expect(searchIndexQuery(idx, '#主体 "小鹿 lumi"').map((h) => h.id)).toEqual([1]);
    expect(matchesAllTerms("小鹿 lumi 定稿 主体", '"小鹿 lumi" #定稿', "定稿 主体")).toBe(true);
  });
});

describe("ops log", () => {
  test("append caps, trims and summarises", () => {
    let log = appendOpsLog([], { kind: "error", action: "updateNode", message: "错误 ".repeat(100), durationMs: 12.6, at: 1 });
    expect(log[0]?.message.length).toBe(160);
    // Long opaque strings are redacted, not stored (v1.1.0).
    const redacted = appendOpsLog([], { kind: "error", action: "updateNode", message: "x".repeat(300), durationMs: 0, at: 1 });
    expect(redacted[0]?.message).toBe("[长串已脱敏]");
    expect(log[0]?.durationMs).toBe(13);
    log = appendOpsLog(log, { kind: "slow", action: "batchUpdateNodes", message: "慢", durationMs: 5200, at: 2 });
    log = appendOpsLog(log, { kind: "offline", action: "updateNode", message: "排队", durationMs: 0, at: 3 });
    const summary = summarizeOps(log);
    expect(summary).toMatchObject({ errors: 1, slow: 1, offline: 1, slowestMs: 5200 });
    expect(parseOpsLog(JSON.stringify(log)).length).toBe(3);
    expect(parseOpsLog("{broken")).toEqual([]);
  });
});

describe("rate limiting (server)", () => {
  const now = 1_800_000_000_000;
  test("under the ceiling is allowed", () => {
    expect(rateLimitDecision("generate", [now - 1000, now - 2000], now).allowed).toBe(true);
    expect(rateLimitDecision("unknown-bucket", [now], now).allowed).toBe(true);
  });
  test("minute ceiling rejects with retry-after", () => {
    const hits = Array.from({ length: 60 }, (_, i) => now - i * 500);
    const decision = rateLimitDecision("generate", hits, now);
    expect(decision.allowed).toBe(false);
    expect(decision.window).toBe("minute");
    expect(decision.retryAfterSec).toBeGreaterThan(0);
    expect(decision.retryAfterSec).toBeLessThanOrEqual(60);
  });
  test("hour ceiling rejects even when minute is fine", () => {
    // 300 hits spread over the last hour, none in the last minute.
    const hits = Array.from({ length: 300 }, (_, i) => now - 61_000 - i * 10_000);
    const decision = rateLimitDecision("ai", hits, now);
    expect(decision.allowed).toBe(false);
    expect(decision.window).toBe("hour");
  });
  test("old hits expire out of both windows", () => {
    const hits = Array.from({ length: 400 }, () => now - 7_200_000);
    expect(rateLimitDecision("generate", hits, now).allowed).toBe(true);
  });
});

describe("optimistic locking (server)", () => {
  test("matching token passes, stale token conflicts", () => {
    const current = Date.parse("2026-12-18T12:00:00.000Z");
    expect(optimisticLockConflict("2026-12-18T12:00:00.000Z", current)).toBe(false);
    expect(optimisticLockConflict("2026-12-18T11:59:00.000Z", current)).toBe(true);
  });
  test("missing or invalid token is a legacy caller, allowed", () => {
    expect(optimisticLockConflict(undefined, Date.now())).toBe(false);
    expect(optimisticLockConflict("not-a-date", Date.now())).toBe(false);
    expect(expectedUpdatedAtSchema.safeParse(undefined).success).toBe(true);
    expect(expectedUpdatedAtSchema.safeParse("x".repeat(41)).success).toBe(false);
  });
});
