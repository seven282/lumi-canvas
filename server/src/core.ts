// Pure server core: input validation at the action boundary.
// No DB, no ctx — everything here is unit/security-tested in
// tests/ (bun test). actions.ts wires these into handlers.
import { z } from "@hatch/space-sdk";

/** Log desensitization: ops/activity logs keep action + short
 *  message only. Emails, bearer/token-like strings, data URLs and
 *  long opaque ids are masked before storage. Mirrored in
 *  client/src/lib/core.ts (separate bundles, same rules, both
 *  unit-tested). */
export function redactLogText(text: string): string {
  return text
    .replace(/data:[^\s"']+/gi, "data:[已脱敏]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[邮箱已脱敏]")
    .replace(/\b(bearer|token|api[_-]?key|secret|password)\b\s*[:=]?\s*\S+/gi, "$1 [已脱敏]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[长串已脱敏]")
    .replace(/\s+/g, " ")
    .trim();
}

/** Canvas coordinates: generous for an infinite canvas, finite so
 *  a crafted 1e308 cannot poison layout math / rendering. */
export const coordSchema = z.number().min(-100_000).max(100_000);
export const deltaSchema = z.number().min(-10_000).max(10_000);
export const zOrderSchema = z.number().int().min(-1_000_000).max(1_000_000);

/** Card data as accepted from the client: bounded keys and count
 *  (a real card uses a few dozen fields; 128 leaves headroom)
 *  so one request cannot store megabytes of junk per card.
 *  The response schema stays looser so existing cards always load. */
/** UI design cards store their whole design.json in data.uiDesign;
 *  it gets a larger but still hard bound (200 elements max client-side). */
export const UI_DESIGN_MAX = 120_000;
export const dataInSchema = z
  .record(z.string().max(64), z.string().max(UI_DESIGN_MAX))
  .refine((d) => Object.keys(d).length <= 128, {
    message: "卡片字段太多了。",
  })
  .refine(
    (d) =>
      Object.entries(d).every(
        ([k, v]) => v.length <= (k === "uiDesign" ? UI_DESIGN_MAX : 4000),
      ),
    { message: "卡片字段内容太长了。" },
  )
  .refine(
    (d) => {
      const { uiDesign: _ui, ...rest } = d;
      return jsonByteLength(rest) <= CARD_DATA_MAX_BYTES;
    },
    { message: "这张卡的数据太大了（超过 64KB），先精简字段内容再保存。" },
  );

/** Blob keys ride along in undo/clone/import payloads. They must
 *  stay plain relative keys — no traversal segments, no leading
 *  slash, no control characters. */
/** Whole-payload byte budget (item 61): per-card bounds alone let
 *  5000 cards x 128 fields x 4KB reach GBs in one request. The
 *  board payload schemas (undo/import/clone) refine with this;
 *  single-card data is capped separately. */
export const PAYLOAD_MAX_BYTES = 16 * 1024 * 1024;
export const CARD_DATA_MAX_BYTES = 64 * 1024;
const byteEncoder = new TextEncoder();
export function jsonByteLength(value: unknown): number {
  return byteEncoder.encode(JSON.stringify(value) ?? "").length;
}
export function payloadWithinBudget(value: unknown): boolean {
  return jsonByteLength(value) <= PAYLOAD_MAX_BYTES;
}

export const blobKeySchema = z
  .string()
  .max(500)
  .refine(
    (k) =>
      k.length > 0 &&
      !k.startsWith("/") &&
      !/[\u0000-\u001f\u007f]/.test(k) &&
      !k.split("/").includes(".."),
    { message: "图片引用不合法。" },
  );

/** Strict base64 decode: invalid input returns null instead of
 *  throwing a raw atob DOMException at the user. */
export function decodeBase64Strict(input: string): Uint8Array | null {
  const compact = input.replace(/\s+/g, "");
  if (compact.length === 0 || compact.length % 4 !== 0) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) return null;
  try {
    return Uint8Array.from(atob(compact), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  return sig.every((b, i) => bytes[offset + i] === b);
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/** Magic-byte image sniffing: the declared MIME type is never
 *  trusted on its own (a renamed HTML/SVG must not be stored and
 *  later served as an "image"). Returns the real MIME or null. */
export function sniffImageMime(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (asciiAt(bytes, 0, "GIF87a") || asciiAt(bytes, 0, "GIF89a"))
    return "image/gif";
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP"))
    return "image/webp";
  return null;
}

export const IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Magic-byte audio sniffing for the formats the client accepts.
 *  Returns a canonical MIME (stored as the blob content type, so
 *  a client-supplied string never reaches the response headers). */
export function sniffAudioMime(bytes: Uint8Array): string | null {
  if (asciiAt(bytes, 0, "ID3")) return "audio/mpeg";
  // MP3 frame sync / ADTS AAC share the 0xFFEx sync; layer bits split them.
  if (bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0) {
    const layer = ((bytes[1] ?? 0) >> 1) & 0x03;
    return layer === 0 ? "audio/aac" : "audio/mpeg";
  }
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WAVE")) return "audio/wav";
  if (asciiAt(bytes, 0, "OggS")) return "audio/ogg";
  if (asciiAt(bytes, 0, "fLaC")) return "audio/flac";
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return "audio/webm";
  // ISO-BMFF (m4a / mp4 audio): ftyp box with an audio-ish brand.
  if (asciiAt(bytes, 4, "ftyp")) {
    const brand = String.fromCharCode(
      bytes[8] ?? 0, bytes[9] ?? 0, bytes[10] ?? 0, bytes[11] ?? 0,
    );
    if (/^(M4A |M4B |M4P |isom|iso2|mp41|mp42|avc1|dash|3gp)/.test(brand))
      return "audio/mp4";
  }
  return null;
}

/** Declared audio MIME -> canonical family it must sniff as. */
const AUDIO_DECLARED: Record<string, string> = {
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/ogg": "audio/ogg",
  "audio/flac": "audio/flac",
  "audio/x-flac": "audio/flac",
  "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/aac": "audio/aac",
  "audio/x-aac": "audio/aac",
  "audio/webm": "audio/webm",
  "audio/3gpp": "audio/mp4",
};

export function audioFamilyOf(declaredMime: string): string | null {
  return AUDIO_DECLARED[declaredMime.trim().toLowerCase()] ?? null;
}

/** Strict parse (review 143): null when the stored JSON is
 *  corrupt or holds non-string fields, so write-back paths can
 *  refuse to overwrite instead of silently clearing the card.
 *  Empty / "{}" is a legitimate empty card, not corruption. */
export function parseDataStrict(raw: string): Record<string, string> | null {
  if (!raw.trim()) return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val !== "string") return null;
      out[k] = val;
    }
    return out;
  } catch {
    return null;
  }
}

/** Strip Lottie expressions + external asset refs (review 133):
 *  lottie-web EVALUATES the string `x` expression field in the
 *  page context, so an uploaded animation was stored XSS for
 *  whoever opened the board; external asset URLs also phone
 *  home. Expressions are deleted (the keyframed `k` values stay,
 *  so the animation still plays), external assets lose their
 *  u/p reference (embedded data: assets keep working), and the
 *  counts are reported so upload can tell the user. Keyframe
 *  tangent `x` ARRAYS are untouched. Mirrored — keep in sync. */
export function sanitizeLottie(value: unknown): {
  data: unknown; expressions: number; externalAssets: number;
} {
  let expressions = 0, externalAssets = 0, nodes = 0;
  // Fix 264: past depth/node budget, drop subtree (never raw).
  const walk = (v: unknown, depth: number): unknown => {
    if (v == null || typeof v !== "object") return v;
    if (depth > 64 || ++nodes > 200_000) return null;
    if (Array.isArray(v)) return v.map((item) => walk(item, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "x" && typeof val === "string") { expressions++; continue; }
      out[k] = walk(val, depth + 1);
    }
    return out;
  };
  const data = walk(value, 0) as Record<string, unknown> | null;
  if (data && Array.isArray(data.assets)) {
    for (const asset of data.assets as Record<string, unknown>[]) {
      if (!asset || typeof asset !== "object") continue;
      const p = typeof asset.p === "string" ? asset.p : "";
      const u = typeof asset.u === "string" ? asset.u : "";
      const embedded = p.startsWith("data:");
      if ((u || p) && !embedded) {
        // External file/URL reference: never fetch it at play time.
        externalAssets++;
        asset.u = "";
        asset.p = "";
        asset.e = 0;
      }
    }
  }
  return { data, expressions, externalAssets };
}

export function parseData(raw: string): Record<string, string> {
  try {
    const v: unknown = JSON.parse(raw);
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const out: Record<string, string> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        if (typeof val === "string") out[k] = val;
      }
      return out;
    }
  } catch {
    /* fall through */
  }
  return {};
}

export function defaultEdgeLabel(fromKind: string, toKind: string): string {
  const pair = `${fromKind}->${toKind}`;
  const table: Record<string, string> = {
    "character->shot": "出场",
    "shot->character": "出场人物",
    "character->ipadapter": "参考人物",
    "character->instantid": "InstantID 参考",
    "image->ipadapter": "参考图",
    "image->instantid": "人脸参考",
    "image->character": "定妆参考",
    "character->image": "参考图",
    "prompt->shot": "提示词",
    "prompt->character": "提示词",
    "prompt->ipadapter": "提示词",
    "prompt->instantid": "提示词",
    "shot->prompt": "镜头提示词",
    "shot->image": "分镜图",
    "image->shot": "首尾帧参考",
    "note->shot": "备注",
    "note->character": "备注",
    "comment->character": "批注",
    "comment->shot": "批注",
    "comment->image": "批注",
    "character->comment": "批注",
    "shot->comment": "批注",
    "image->comment": "批注",
    "audio->shot": "配音/音效",
    "shot->audio": "配音/音效",
    "subject->shot": "主体出场",
    "shot->subject": "出场主体",
    "image->subject": "主体参考",
    "subject->image": "主体参考",
    "subject->ipadapter": "主体参考",
    "subject->instantid": "InstantID 参考",
    "character->subject": "同一主体",
    "subject->character": "同一主体",
  };
  return table[pair] ?? "引用";
}

/** Reference-image payload for generation: the client downscales the
 *  subject's finalized picture to JPEG/PNG and sends it so the server
 *  can vision-describe it into the prompt (generate_media itself is
 *  text-only). Bounded so a crafted payload cannot balloon. */
export const referenceImageSchema = z.object({
  dataBase64: z.string().min(100).max(2_800_000),
  mimeType: z.enum(["image/jpeg", "image/png"]),
  title: z.string().max(80).default(""),
  /** 参考图标注 (v1.3.9): numbered-circle notes from the reference
   *  card, appended to the prompt verbatim (capped). */
  annotations: z.string().max(2000).default(""),
});

/** Merge a vision description of the reference picture into a
 *  generation prompt. Pure + tested: description is trimmed/capped,
 *  empty description leaves the prompt untouched. */
export function withReferenceDescription(
  prompt: string,
  description: string,
  title: string,
): string {
  const desc = description.replace(/\s+/g, " ").trim().slice(0, 900);
  if (!desc) return prompt;
  const who = title.trim() ? ` of "${title.trim().slice(0, 60)}"` : "";
  return `${prompt}, exact same character as the reference picture${who}: ${desc}, keep identical face, proportions, colours, outfit and markings, do not redesign the character`;
}

/** Append reference-annotation notes to a generation prompt. Pure +
 *  tested: whitespace collapsed, capped, empty notes leave the
 *  prompt untouched. The numbered circles are burned into the
 *  reference picture client-side; this text says what each means. */
export function withReferenceAnnotations(
  prompt: string,
  annotations: string,
): string {
  const notes = annotations.replace(/\s+/g, " ").trim().slice(0, 1200);
  if (!notes) return prompt;
  return `${prompt}. ${notes}`;
}

/** Style-reference weight bands (v1.4.4, sref-style): merge a
 *  vision description of the style picture's look — palette,
 *  rendering, texture, mood, never its subject — into the prompt
 *  at the chosen weight. Pure + tested; empty desc = untouched. */
export function withStyleDescription(
  prompt: string,
  description: string,
  weight: number,
): string {
  const desc = description.replace(/\s+/g, " ").trim().slice(0, 600);
  if (!desc) return prompt;
  const w = Number.isFinite(weight) ? Math.min(100, Math.max(0, Math.round(weight))) : 50;
  const how =
    w <= 15 ? "with a very subtle hint of this style"
    : w <= 40 ? "gently styled after this look"
    : w <= 65 ? "in this exact visual style"
    : w <= 85 ? "strongly matching this visual style in every detail"
    : "replicating this visual style exactly, style dominates the image";
  return `${prompt}, ${how}: ${desc}, same palette, rendering, texture and mood, different subject and composition`;
}

/** Batch rename/tag payload bounds (integration-tested). */
export const batchTitleSchema = z.string().trim().min(1).max(80);

/** ---- Shipwright round: rate limiting + optimistic locking ---- */

/** Expensive buckets (image generation / AI text) get a per-minute
 *  and per-hour ceiling so a stuck client loop or a crafted caller
 *  cannot burn generation quota. Limits are generous for real use:
 *  a 9-variant pick or a batch of shots stays well under them. */
export const RATE_LIMITS: Record<
  string,
  { perMinute: number; perHour: number; label: string }
> = {
  generate: { perMinute: 60, perHour: 300, label: "图片生成" },
  ai: { perMinute: 60, perHour: 300, label: "AI 助手" },
  upload: { perMinute: 120, perHour: 600, label: "上传" },
};

export interface RateDecision {
  allowed: boolean;
  /** Seconds until the oldest in-window hit leaves the window. */
  retryAfterSec: number;
  window: "minute" | "hour" | null;
}

/** Pure sliding-window decision over hit timestamps (ms). */
export function rateLimitDecision(
  bucket: string, hitTimesMs: number[], nowMs: number,
  limitOverride?: { perMinute: number; perHour: number },
): RateDecision {
  const limit = limitOverride ?? RATE_LIMITS[bucket];
  if (!limit) return { allowed: true, retryAfterSec: 0, window: null };
  const minuteHits = hitTimesMs.filter((t) => nowMs - t < 60_000);
  if (minuteHits.length >= limit.perMinute) {
    const oldest = Math.min(...minuteHits);
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + 60_000 - nowMs) / 1000)),
      window: "minute",
    };
  }
  const hourHits = hitTimesMs.filter((t) => nowMs - t < 3_600_000);
  if (hourHits.length >= limit.perHour) {
    const oldest = Math.min(...hourHits);
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + 3_600_000 - nowMs) / 1000)),
      window: "hour",
    };
  }
  return { allowed: true, retryAfterSec: 0, window: null };
}

/** Which ops_log rows pruning may delete (v1.6.10): rate rows
 *  inside the 1h window are never pruned — client-reported
 *  error rows must not flush live rate-limit hits and reset
 *  every bucket. Stale rate rows and non-rate rows past the
 *  newest 800 go. Rows arrive newest-first. */
export function opsPruneStaleIds(
  rows: { id: number; kind: string; createdAtMs: number }[],
  nowMs: number,
): number[] {
  if (rows.length <= 1200) return [];
  const hourAgo = nowMs - 3_600_000;
  let nonRateKept = 0;
  const stale: number[] = [];
  for (const r of rows) {
    if (r.kind === "rate") {
      if (r.createdAtMs <= hourAgo) stale.push(r.id);
    } else if (++nonRateKept > 800) {
      stale.push(r.id);
    }
  }
  return stale;
}

/** Optimistic lock: the client sends the updatedAt it based its edit
 *  on. A mismatch beyond clock/serialisation slack means another
 *  device saved in between — refuse instead of silently overwriting.
 *  Missing/invalid expected value = legacy caller, allow. */
/** Strictly increasing updatedAt (review item 105): every node
 *  write stamps max(now, before+1) so same-millisecond writes and
 *  clock rollback can never make the optimistic-lock version
 *  stand still or go backwards. One helper, every write path. */
export function nextUpdatedAt(before: Date): Date {
  return new Date(Math.max(Date.now(), before.getTime() + 1));
}

export function optimisticLockConflict(
  expectedUpdatedAt: string | undefined,
  currentUpdatedAtMs: number,
): boolean {
  if (!expectedUpdatedAt) return false;
  const expectedMs = Date.parse(expectedUpdatedAt);
  if (!Number.isFinite(expectedMs)) return false;
  // Exact: expectedUpdatedAt always originates from a server
  // response, and v1.6.12 makes updatedAt strictly increase per
  // card, so even same-millisecond saves are distinguishable.
  return currentUpdatedAtMs !== expectedMs;
}

/** Optimistic-lock token must be a real ISO datetime: a garbage
 *  string used to parse to NaN, poison batchNow into an Invalid
 *  Date for the whole batch, and silently drop the CAS guard. */
export const expectedUpdatedAtSchema = z
  .string()
  .max(40)
  .refine(
    (v) =>
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:?\d{2})$/.test(
        v,
      ) && Number.isFinite(Date.parse(v)),
    { message: "版本时间戳不合法，请刷新画布再保存。" },
  )
  .optional();

/** ---- Server-produced values clamped to the input schemas ----
 *  Write paths that derive values server-side (duplicate title,
 *  clone offset, AI plan fields, generation prompt) must never
 *  store a row the strict payload schema would later reject as
 *  "损坏" on snapshot/trash restore. Clamp at write time. */
export const clampCoord = (v: number): number =>
  Number.isFinite(v) ? Math.min(100_000, Math.max(-100_000, v)) : 0;
export const clampTitle = (v: string): string => v.slice(0, 80);
export const clampCardW = (v: number): number =>
  Number.isFinite(v) ? Math.min(3000, Math.max(40, v)) : 260;
export const clampCardH = (v: number): number =>
  Number.isFinite(v) ? Math.min(3000, Math.max(24, v)) : 320;
export const clampZOrder = (v: number): number =>
  Number.isFinite(v)
    ? Math.min(1_000_000, Math.max(-1_000_000, Math.round(v)))
    : 1;

/** Clamp a card data record to dataInSchema bounds (<=128 keys,
 *  key <=64, value <=4000 / uiDesign <=120000), truncating
 *  instead of rejecting so server-derived data always restores. */
export function clampData(
  data: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  // Total byte cap mirrors dataInSchema (item 61): keep adding
  // fields until the non-uiDesign budget is spent, then stop —
  // a clamped record must always re-parse.
  let budget = CARD_DATA_MAX_BYTES;
  for (const [k, v] of Object.entries(data)) {
    if (Object.keys(out).length >= 128) break;
    if (typeof v !== "string") continue;
    const key = k.slice(0, 64);
    const value = v.slice(0, k === "uiDesign" ? UI_DESIGN_MAX : 4000);
    if (k !== "uiDesign") {
      const cost = jsonByteLength({ [key]: value });
      if (cost > budget) continue;
      budget -= cost;
    }
    out[key] = value;
  }
  return out;
}
export const clampDataJson = (raw: string): string =>
  JSON.stringify(clampData(parseData(raw)));

/** Data keys holding a single board-local card id. When cards are
 *  re-id'd (trash restore / import / clone) these must be remapped
 *  or stripped — never left pointing at the old id, which may now
 *  belong to another project. */
export const DATA_REF_ID_KEYS = [
  "firstFrameId", "lastFrameId", "slotFront", "slotSide",
  "slotBack", "slotExpressions", "coverNodeId", "generatedFrom",
  "extendedFrom",
] as const;

/** Rewrite board-local id references in card data through idMap.
 *  References outside the map are stripped, unless keepIds names
 *  cards that stay valid on the target board (trash restore back
 *  into its original project). refIds is a comma id list. */
export function remapDataRefs(
  data: Record<string, string>,
  idMap: Map<number, number>,
  keepIds?: ReadonlySet<number>,
): Record<string, string> {
  const out = { ...data };
  for (const key of DATA_REF_ID_KEYS) {
    const raw = out[key];
    if (raw == null || raw === "") continue;
    const old = Number(raw);
    const mapped = Number.isInteger(old) ? idMap.get(old) : undefined;
    if (mapped != null) out[key] = String(mapped);
    else if (!(keepIds?.has(old) ?? false)) delete out[key];
  }
  if (out.refIds) {
    const mapped = out.refIds
      .split(",")
      .map(Number)
      .flatMap((old) => {
        const hit = idMap.get(old);
        if (hit != null) return [hit];
        return keepIds?.has(old) ? [old] : [];
      });
    const unique = [...new Set(mapped)];
    if (unique.length > 0) out.refIds = unique.join(",");
    else delete out.refIds;
  }
  return out;
}

/** Card lock flag (data.layerLocked) is a placement guard on the
 *  original card only: copies (clone / paste / template apply)
 *  start unlocked so they can be positioned freely. Snapshot,
 *  trash and board-import restores keep the flag — same cards
 *  coming back, not new copies. */
export function stripCardLock(
  data: Record<string, string>,
): Record<string, string> {
  if (!("layerLocked" in data)) return data;
  const next = { ...data };
  delete next.layerLocked;
  return next;
}

export function stripCardLockJson(raw: string): string {
  const data = parseData(raw);
  if (!("layerLocked" in data)) return raw;
  return JSON.stringify(stripCardLock(data));
}

/** Locked character/subject card whose consistency prompt would
 *  change (v1.6.3): shared by updateNode and batchUpdateNodes so
 *  neither path can bypass the lock by omitting the flag. */
export function lockedPromptChange(
  before: Record<string, string>,
  data: Record<string, string> | undefined,
): boolean {
  return (
    before.locked === "1" &&
    !!data &&
    ((data.prompt ?? "") !== (before.prompt ?? "") ||
      (data.negative ?? "") !== (before.negative ?? ""))
  );
}
