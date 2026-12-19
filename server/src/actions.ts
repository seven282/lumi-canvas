import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, gt, inArray, or } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import {
audioFamilyOf,
blobKeySchema,
coordSchema,
dataInSchema,
decodeBase64Strict,
defaultEdgeLabel,
deltaSchema,
IMAGE_MIMES,
parseData,
referenceImageSchema,
batchTitleSchema,
withReferenceDescription,
sniffAudioMime,
sniffImageMime,
zOrderSchema,
RATE_LIMITS,
rateLimitDecision,
optimisticLockConflict,
expectedUpdatedAtSchema,
stripCardLock,
stripCardLockJson,
} from "./core";

const kindSchema = z.enum([
  "text",
  "character",
  "image",
  "prompt",
  "shot",
  "note",
  "ipadapter",
  "instantid",
  "frame",
  "comment",
  "shape",
  "audio",
  "subject",
  "ui",
  "lottie",
]);
const dataSchema = z.record(z.string(), z.string().max(120_000));

const nodeOut = z.object({
  id: z.number(),
  boardId: z.number(),
  kind: kindSchema,
  title: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  z: z.number(),
  color: z.string(),
  data: dataSchema,
  imageUrl: z.string().nullable(),
  thumbUrl: z.string().nullable(),
  // Returned so the client can restore exact board states (undo /
  // redo) including which stored image each card points at.
  imageBlobKey: z.string().nullable(),
  thumbBlobKey: z.string().nullable(),
  updatedAt: z.string(),
});

const boardOut = z.object({
  id: z.number(),
  name: z.string(),
  nodeCount: z.number(),
  updatedAt: z.string(),
});

type NodeRow = typeof schema.nodes.$inferSelect;


async function nodeToOut(ctx: Ctx, row: NodeRow): Promise<z.infer<typeof nodeOut>> {
  let imageUrl: string | null = null;
  if (row.imageBlobKey) {
    imageUrl = await ctx.blobs.getUrl(row.imageBlobKey).catch(() => null);
  }
  let thumbUrl: string | null = null;
  if (row.thumbBlobKey) {
    thumbUrl = await ctx.blobs.getUrl(row.thumbBlobKey).catch(() => null);
  }
  return {
    id: row.id,
    boardId: row.boardId,
    kind: row.kind,
    title: row.title,
    x: row.x,
    y: row.y,
    w: row.w,
    h: row.h,
    z: row.z,
    color: row.color,
    data: parseData(row.data),
    imageUrl,
    thumbUrl,
    imageBlobKey: row.imageBlobKey,
    thumbBlobKey: row.thumbBlobKey,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function touchBoard(ctx: Ctx, boardId: number) {
  await ctx
    .db<typeof schema>()
    .update(schema.boards)
    .set({ updatedAt: new Date() })
    .where(eq(schema.boards.id, boardId));
}

async function getNodeRow(ctx: Ctx, id: number): Promise<NodeRow> {
  const [row] = await ctx
    .db<typeof schema>()
    .select()
    .from(schema.nodes)
    .where(eq(schema.nodes.id, id))
    .limit(1);
  if (!row) throw new Error("这张卡片不存在了，可能已被删除。");
  return row;
}

const okResponse = z.object({ ok: z.literal(true) });

const edgeOut = z.object({
  id: z.number(),
  fromId: z.number(),
  toId: z.number(),
  label: z.string(),
});

const snapshotOut = z.object({
  id: z.number(),
  boardId: z.number(),
  name: z.string(),
  kind: z.enum(["auto", "manual", "before-restore"]),
  nodeCount: z.number(),
  edgeCount: z.number(),
  createdAt: z.string(),
});

/** A full node as carried by undo/redo, clone and snapshot payloads. */
const fullNodeSchema = z.object({
  id: z.number().int(),
  kind: kindSchema,
  title: z.string().max(80),
  x: coordSchema,
  y: coordSchema,
  w: z.number().min(40).max(3000),
  h: z.number().min(24).max(3000),
  z: zOrderSchema,
  color: z.string().max(20),
  data: dataInSchema,
  imageBlobKey: blobKeySchema.nullable(),
  thumbBlobKey: blobKeySchema.nullable().optional().default(null),
});
const fullEdgeSchema = z.object({
  id: z.number().int(),
  fromId: z.number().int(),
  toId: z.number().int(),
  label: z.string().max(60).default(""),
});
type FullNode = z.infer<typeof fullNodeSchema>;
type FullEdge = z.infer<typeof fullEdgeSchema>;
interface BoardPayload {
  nodes: FullNode[];
  edges: FullEdge[];
}



async function captureBoardPayload(
  ctx: Ctx,
  boardId: number,
): Promise<BoardPayload> {
  const db = ctx.db<typeof schema>();
  const nodeRows = await db
    .select()
    .from(schema.nodes)
    .where(eq(schema.nodes.boardId, boardId))
    .orderBy(asc(schema.nodes.z), asc(schema.nodes.id));
  const edgeRows = await db
    .select()
    .from(schema.edges)
    .where(eq(schema.edges.boardId, boardId))
    .orderBy(asc(schema.edges.id));
  return {
    nodes: nodeRows.map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      x: r.x,
      y: r.y,
      w: r.w,
      h: r.h,
      z: r.z,
      color: r.color,
      data: parseData(r.data),
      imageBlobKey: r.imageBlobKey,
      thumbBlobKey: r.thumbBlobKey,
    })),
    edges: edgeRows.map((e) => ({
      id: e.id,
      fromId: e.fromId,
      toId: e.toId,
      label: e.label ?? "",
    })),
  };
}

/**
 * Replace a board's whole contents with an exact payload (undo/redo,
 * snapshot restore). Node/edge ids and image blob keys are preserved
 * so a deleted card comes back with its picture. Blobs are never
 * deleted here — other cards or snapshots may still reference them.
 */
async function replaceBoardStateInternal(
  ctx: Ctx,
  boardId: number,
  payload: BoardPayload,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const nodeIds = payload.nodes.map((n) => n.id);
  const edgeIds = payload.edges.map((e) => e.id);
  if (new Set(nodeIds).size !== nodeIds.length) {
    throw new Error("恢复数据里有重复的卡片，无法恢复。");
  }
  const nodeIdSet = new Set(nodeIds);
  for (const e of payload.edges) {
    if (!nodeIdSet.has(e.fromId) || !nodeIdSet.has(e.toId)) {
      throw new Error("恢复数据里的连线指向不存在的卡片，无法恢复。");
    }
  }
  if (nodeIds.length > 0) {
    const clash = await db
      .select({ id: schema.nodes.id, boardId: schema.nodes.boardId })
      .from(schema.nodes)
      .where(inArray(schema.nodes.id, nodeIds));
    if (clash.some((r) => r.boardId !== boardId)) {
      throw new Error("恢复数据和别的项目冲突，无法恢复。");
    }
  }
  if (edgeIds.length > 0) {
    const clash = await db
      .select({ id: schema.edges.id, boardId: schema.edges.boardId })
      .from(schema.edges)
      .where(inArray(schema.edges.id, edgeIds));
    if (clash.some((r) => r.boardId !== boardId)) {
      throw new Error("恢复数据和别的项目冲突，无法恢复。");
    }
  }
  const statements: BatchItem<"sqlite">[] = [
    db.delete(schema.edges).where(eq(schema.edges.boardId, boardId)),
    db.delete(schema.nodes).where(eq(schema.nodes.boardId, boardId)),
  ];
  for (const n of payload.nodes) {
    statements.push(
      db.insert(schema.nodes).values({
        id: n.id,
        boardId,
        kind: n.kind,
        title: n.title,
        x: n.x,
        y: n.y,
        w: n.w,
        h: n.h,
        z: n.z,
        color: n.color,
        data: JSON.stringify(n.data),
        imageBlobKey: n.imageBlobKey,
        thumbBlobKey: n.thumbBlobKey ?? null,
        updatedAt: new Date(),
      }),
    );
  }
  for (const e of payload.edges) {
    statements.push(
      db.insert(schema.edges).values({
        id: e.id,
        boardId,
        fromId: e.fromId,
        toId: e.toId,
        label: e.label ?? "",
      }),
    );
  }
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
  await touchBoard(ctx, boardId);
}


/** Same FNV-1a stable hash as client stableDataHash (lib/core.ts), so
 *  snapshot previews diff against the live board by content. */
function stableDataHash(data: Record<string, string>): string {
  const keys = Object.keys(data).sort();
  let hash = 0x811c9dc5;
  const mix = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const k of keys) { mix(k); mix("\u0000"); mix(data[k] ?? ""); mix("\u0001"); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

type SnapshotRow = typeof schema.snapshots.$inferSelect;

function snapshotToOut(row: SnapshotRow): z.infer<typeof snapshotOut> {
  return {
    id: row.id,
    boardId: row.boardId,
    name: row.name,
    kind: row.kind,
    nodeCount: row.nodeCount,
    edgeCount: row.edgeCount,
    createdAt: row.createdAt.toISOString(),
  };
}

async function createSnapshotInternal(
  ctx: Ctx,
  boardId: number,
  name: string,
  kind: "auto" | "manual" | "before-restore",
  minIntervalMinutes: number,
): Promise<{ snapshot: z.infer<typeof snapshotOut>; created: boolean }> {
  const db = ctx.db<typeof schema>();
  const payload = await captureBoardPayload(ctx, boardId);
  const payloadJson = JSON.stringify(payload);
  const existing = await db
    .select()
    .from(schema.snapshots)
    .where(eq(schema.snapshots.boardId, boardId))
    .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id));
  const latest = existing[0];
  if (latest && latest.payload === payloadJson && kind !== "manual") {
    return { snapshot: snapshotToOut(latest), created: false };
  }
  if (kind === "auto" && minIntervalMinutes > 0) {
    const latestAuto = existing.find((r) => r.kind === "auto");
    if (
      latestAuto &&
      Date.now() - latestAuto.createdAt.getTime() <
        minIntervalMinutes * 60_000
    ) {
      return { snapshot: snapshotToOut(latestAuto), created: false };
    }
  }
  const [row] = await db
    .insert(schema.snapshots)
    .values({
      boardId,
      name,
      kind,
      payload: payloadJson,
      nodeCount: payload.nodes.length,
      edgeCount: payload.edges.length,
    })
    .returning();
  if (!row) throw new Error("保存版本失败，请再试一次。");
  // Keep the newest 30 automatic snapshots; manual ones stay.
  const autos = existing.filter((r) => r.kind === "auto");
  for (const stale of autos.slice(29)) {
    await db
      .delete(schema.snapshots)
      .where(eq(schema.snapshots.id, stale.id));
  }
  return { snapshot: snapshotToOut(row), created: true };
}



/**
 * Compose the generation prompt for a card (character consistency /
 * shot scene + linked cards / image & prompt cards). Shared by
 * generate-from-card and multi-variant generation.
 */
async function composeGeneration(
  ctx: Ctx,
  source: NodeRow,
  instructionRaw: string,
  orientationArg: "square" | "landscape" | "portrait" | undefined,
): Promise<{
  prompt: string;
  orientation: "square" | "landscape" | "portrait";
  resultTitle: string;
  boardNodes: NodeRow[];
}> {
  const db = ctx.db<typeof schema>();
  const d = parseData(source.data);
  const boardNodes = await db
    .select()
    .from(schema.nodes)
    .where(eq(schema.nodes.boardId, source.boardId));
  const boardEdges = await db
    .select()
    .from(schema.edges)
    .where(eq(schema.edges.boardId, source.boardId));
  const linkedIds = new Set<number>();
  for (const e of boardEdges) {
    if (e.fromId === source.id) linkedIds.add(e.toId);
    if (e.toId === source.id) linkedIds.add(e.fromId);
  }
  const linked = boardNodes.filter((n) => linkedIds.has(n.id));
  const instruction = instructionRaw.trim();
  let prompt = "";
  let orientation: "square" | "landscape" | "portrait" =
    orientationArg ?? "portrait";
  let resultTitle = "";
  if (source.kind === "character" || source.kind === "subject") {
    const base =
      (d.prompt ?? "").trim() ||
      [d.appearance, d.outfit, d.vibe, d.style]
        .map((v) => (v ?? "").trim())
        .filter(Boolean)
        .join(", ");
    if (!base && !instruction) {
      throw new Error(
        "先在人物卡里写外貌/服装，或在生成框里写想生成什么，再点生成。",
      );
    }
    prompt = [
      base,
      instruction
        ? `new expression and pose: ${instruction}`
        : "a fresh expressive pose, cheerful mood",
      d.locked === "1" && d.consistency
        ? `consistency rules: ${d.consistency}`
        : "",
      d.negative ? `avoid: ${d.negative}` : "",
      "same character design, same face, same outfit, consistent character, full body, plain clean background, no text, no watermark",
    ]
      .filter(Boolean)
      .join(", ");
    resultTitle = instruction
      ? `${source.title || "人物"} · ${instruction.slice(0, 24)}`
      : `${source.title || "人物"} · 新图`;
  } else if (source.kind === "shot") {
    orientation = orientationArg ?? "landscape";
    const charPrompts = linked
      .filter((n) => n.kind === "character" || n.kind === "subject")
      .flatMap((n) => {
        const cd = parseData(n.data);
        const bits = [(cd.prompt ?? "").trim() || n.title];
        // Locked characters always carry their consistency rules
        // and negative prompt into every shot generation.
        if (cd.locked === "1" && cd.consistency) {
          bits.push(`consistency rules for ${n.title}: ${cd.consistency}`);
        }
        if (cd.negative) bits.push(`avoid: ${cd.negative}`);
        return bits;
      })
      .filter(Boolean);
    const audioBits = linked
      .filter((n) => n.kind === "audio")
      .map((n) => {
        const ad = parseData(n.data);
        return `audio for this shot: ${n.title || "audio"}${ad.durationSec ? ` (${ad.durationSec}s)` : ""}${ad.note ? `, ${ad.note}` : ""}`;
      })
      .filter(Boolean);
    const promptCards = linked
      .filter((n) => n.kind === "prompt")
      .map((n) => (parseData(n.data).prompt ?? "").trim())
      .filter(Boolean);
    const frameTitle = (raw: string | undefined) => {
      const id = Number(raw);
      if (!Number.isFinite(id) || id <= 0) return "";
      return boardNodes.find((n) => n.id === id)?.title ?? "";
    };
    const firstFrame = frameTitle(d.firstFrameId);
    const lastFrame = frameTitle(d.lastFrameId);
    const sceneBits = [
      d.shotSize && `shot size: ${d.shotSize}`,
      d.scene && `scene: ${d.scene}`,
      d.action && `action: ${d.action}`,
      d.camera && `camera movement: ${d.camera}`,
      d.dialogue && `mood from dialogue: ${d.dialogue}`,
      d.sound && `sound design: ${d.sound}`,
      d.transition && `transition: ${d.transition}`,
      d.duration && `duration: ${d.duration}`,
      firstFrame &&
        `match the first-frame reference card "${firstFrame}" for the opening composition`,
      lastFrame &&
        `end on the composition of the last-frame reference card "${lastFrame}"`,
      d.negative && `avoid: ${d.negative}`,
    ].filter(Boolean) as string[];
    const own = (d.prompt ?? "").trim();
    if (!own && sceneBits.length === 0 && !instruction) {
      throw new Error("先在镜头卡里写场景或动作，再点一键出图。");
    }
    prompt = [
      ...charPrompts,
      ...audioBits,
      ...promptCards,
      own,
      ...sceneBits,
      instruction,
      "cinematic storyboard frame, consistent character design, same face, same outfit, no text, no watermark, no subtitles",
    ]
      .filter(Boolean)
      .join(", ");
    resultTitle = `${source.title || "镜头"} · 分镜图`;
  } else if (source.kind === "image" || source.kind === "prompt") {
    // Image cards have no 备注/提示词 box in the sidebar any more:
    // stored prompt/caption from older cards still counts, otherwise
    // the card title is the subject and the instruction refines it.
    const base =
      [(d.prompt ?? "").trim(), (d.caption ?? "").trim()]
        .filter(Boolean)
        .join(", ") ||
      (source.kind === "image" &&
      source.title.trim() &&
      source.title.trim() !== "参考图"
        ? source.title.trim()
        : "");
    if (!base && !instruction) {
      throw new Error("先在侧边栏「生成」组写一句想生成什么，再点生成。");
    }
    prompt = [
      base,
      instruction,
      "high quality, clean composition, no text, no watermark",
    ]
      .filter(Boolean)
      .join(", ");
    resultTitle = instruction
      ? instruction.slice(0, 32)
      : `${source.title || "图片"} · 新图`;
  } else {
    throw new Error("这张卡不能直接生成，选主体、人物、镜头、参考图或提示词卡。");
  }
  return { prompt, orientation, resultTitle, boardNodes };
}


/** Vision-describe the subject reference picture into the prompt.
 *  generate_media is text-only, so consistency rides on a precise
 *  description of the finalized design (proportions, colours,
 *  markings) extracted from the actual reference image. Failure is
 *  non-fatal: generation proceeds with the text prompt alone. */
const referenceDescCache = new Map<string, string>();
async function referencePromptSuffix(
  ctx: Ctx,
  reference: { dataBase64: string; mimeType: "image/jpeg" | "image/png"; title: string } | undefined,
  prompt: string,
): Promise<{ prompt: string; referenceUsed: boolean; referenceDesc: string }> {
  if (!reference) return { prompt, referenceUsed: false, referenceDesc: "" };
  const cacheKey = `${reference.dataBase64.length}:${reference.dataBase64.slice(0, 64)}:${reference.dataBase64.slice(-64)}`;
  const cached = referenceDescCache.get(cacheKey);
  if (cached) {
    return { prompt: withReferenceDescription(prompt, cached, reference.title), referenceUsed: true, referenceDesc: cached };
  }
  try {
    const desc = await ctx.inference.complete(
      [
        "Describe the character/subject in this reference picture as one dense English image-generation prompt fragment.",
        "Cover exactly: species/type, body proportions and shape, head/face shape, ears/horns/hair, eyes and expression, fur/skin colours and markings, outfit and accessories, art style and rendering (e.g. Pixar-style 3D plush).",
        "Only the subject itself: no background, no pose, no text. Under 120 words, comma-separated phrases.",
      ].join("\n"),
      {
        schema: z.string().min(10).max(1200),
        images: [{ dataBase64: reference.dataBase64, mimeType: reference.mimeType, filename: "reference.jpg", caption: reference.title || "subject reference" }],
        timeout_secs: 60,
      },
    );
    const cleanDesc = desc.replace(/\s+/g, " ").trim().slice(0, 900);
    if (referenceDescCache.size > 40) referenceDescCache.clear();
    referenceDescCache.set(cacheKey, cleanDesc);
    return {
      prompt: withReferenceDescription(prompt, desc, reference.title),
      referenceUsed: true,
      referenceDesc: desc.replace(/\s+/g, " ").trim().slice(0, 900),
    };
  } catch {
    return { prompt, referenceUsed: false, referenceDesc: "" };
  }
}

const KIND_LABELS: Record<string, string> = {
  text: "文字",
  character: "人物",
  image: "参考图",
  prompt: "提示词",
  shot: "镜头",
  note: "便签",
  ipadapter: "IP-Adapter",
  instantid: "InstantID",
  frame: "分组框",
  comment: "批注",
  shape: "图形",
  audio: "音频",
  subject: "主体",
  ui: "UI 设计",
  lottie: "Lottie 动画",
};

async function boardNameOf(ctx: Ctx, boardId: number | null): Promise<string> {
  if (boardId == null) return "";
  const [row] = await ctx
    .db<typeof schema>()
    .select({ name: schema.boards.name })
    .from(schema.boards)
    .where(eq(schema.boards.id, boardId))
    .limit(1);
  return row?.name ?? "";
}

/** Best-effort activity log; never blocks the real operation. */
async function logActivity(
  ctx: Ctx,
  boardId: number | null,
  action: string,
  detail: string,
): Promise<void> {
  try {
    const db = ctx.db<typeof schema>();
    await db.insert(schema.activityLog).values({
      boardId,
      boardName: await boardNameOf(ctx, boardId),
      action: action.slice(0, 40),
      detail: detail.slice(0, 200),
    });
    const rows = await db
      .select({ id: schema.activityLog.id })
      .from(schema.activityLog)
      .orderBy(desc(schema.activityLog.id));
    if (rows.length > 600) {
      const stale = rows.slice(500).map((r) => r.id);
      if (stale.length > 0) {
        await db
          .delete(schema.activityLog)
          .where(inArray(schema.activityLog.id, stale));
      }
    }
  } catch {
    /* logging must never break editing */
  }
}


/** Observability + rate limiting (shipwright): expensive actions
 *  record a hit in ops_log and are refused past the bucket ceiling;
 *  rejections/conflicts/client errors land in the same bounded log
 *  the 数据与安全 panel reads. Best-effort pruning keeps it small. */
async function recordOps(
  ctx: Ctx,
  kind: "rate" | "rate-rejected" | "error" | "slow" | "conflict",
  bucket: string,
  action: string,
  boardId: number | null,
  detail: string,
  durationMs = 0,
): Promise<void> {
  try {
    const db = ctx.db<typeof schema>();
    await db.insert(schema.opsLog).values({
      kind,
      bucket: bucket.slice(0, 24),
      action: action.slice(0, 40),
      boardId,
      detail: detail.replace(/\s+/g, " ").slice(0, 200),
      durationMs: Math.max(0, Math.round(durationMs)),
    });
    const rows = await db
      .select({ id: schema.opsLog.id })
      .from(schema.opsLog)
      .orderBy(desc(schema.opsLog.id));
    if (rows.length > 1200) {
      const stale = rows.slice(1000).map((r) => r.id);
      if (stale.length > 0) {
        await db.delete(schema.opsLog).where(inArray(schema.opsLog.id, stale));
      }
    }
  } catch {
    /* observability must never break editing */
  }
}

async function enforceRateLimit(
  ctx: Ctx,
  bucket: string,
  action: string,
  boardId: number | null,
): Promise<void> {
  const limit = RATE_LIMITS[bucket];
  if (!limit) return;
  const now = Date.now();
  let hits: number[] = [];
  try {
    const rows = await ctx
      .db<typeof schema>()
      .select({ createdAt: schema.opsLog.createdAt })
      .from(schema.opsLog)
      .where(
        and(
          eq(schema.opsLog.kind, "rate"),
          eq(schema.opsLog.bucket, bucket),
          gt(schema.opsLog.createdAt, new Date(now - 3_600_000)),
        ),
      );
    hits = rows.map((r) => r.createdAt.getTime());
  } catch {
    return; // log unavailable: fail open for the owner, never lock them out
  }
  const decision = rateLimitDecision(bucket, hits, now);
  if (!decision.allowed) {
    await recordOps(
      ctx,
      "rate-rejected",
      bucket,
      action,
      boardId,
      `${limit.label}触发限流（${decision.window === "minute" ? "每分钟" : "每小时"}上限），${decision.retryAfterSec} 秒后可重试`,
    );
    await logActivity(
      ctx,
      boardId,
      "触发限流",
      `${limit.label}太频繁，请等 ${decision.retryAfterSec} 秒再试`,
    );
    throw new Error(
      `${limit.label}太频繁了，请等 ${decision.retryAfterSec} 秒再试（防刷保护，内容没丢）。`,
    );
  }
  await recordOps(ctx, "rate", bucket, action, boardId, "");
}

function rowToFull(r: NodeRow): FullNode {
  return {
    id: r.id,
    kind: r.kind,
    title: r.title,
    x: r.x,
    y: r.y,
    w: r.w,
    h: r.h,
    z: r.z,
    color: r.color,
    data: parseData(r.data),
    imageBlobKey: r.imageBlobKey,
    thumbBlobKey: r.thumbBlobKey,
  };
}

/**
 * Move cards into the recycle bin before they are deleted, with the
 * edges touching them, so a restore brings back pictures and links.
 * Blobs are kept; only a purge deletes unreferenced ones.
 */
async function moveNodesToTrash(
  ctx: Ctx,
  ids: number[],
): Promise<{ title: string; boardId: number | null }> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.nodes)
    .where(inArray(schema.nodes.id, ids));
  if (rows.length === 0) return { title: "", boardId: null };
  const idSet = new Set(rows.map((r) => r.id));
  const boardId = rows[0]?.boardId ?? null;
  const edgeRows =
    boardId == null
      ? []
      : await db
          .select()
          .from(schema.edges)
          .where(eq(schema.edges.boardId, boardId));
  const edges = edgeRows
    .filter((e) => idSet.has(e.fromId) || idSet.has(e.toId))
    .map((e) => ({
      id: e.id,
      fromId: e.fromId,
      toId: e.toId,
      label: e.label ?? "",
    }));
  const first = rows[0];
  const firstTitle = first
    ? first.title || KIND_LABELS[first.kind] || "卡片"
    : "卡片";
  const title =
    rows.length === 1 ? firstTitle : `${rows.length} 张卡片（「${firstTitle}」等）`;
  await db.insert(schema.trashItems).values({
    boardId,
    boardName: await boardNameOf(ctx, boardId),
    kind: "nodes",
    title,
    payload: JSON.stringify({ nodes: rows.map(rowToFull), edges }),
    nodeCount: rows.length,
  });
  return { title, boardId };
}

const trashOut = z.object({
  id: z.number(),
  kind: z.enum(["nodes", "board"]),
  title: z.string(),
  boardName: z.string(),
  nodeCount: z.number(),
  createdAt: z.string(),
});

const activityOut = z.object({
  id: z.number(),
  boardId: z.number().nullable(),
  boardName: z.string(),
  action: z.string(),
  detail: z.string(),
  createdAt: z.string(),
});

/** Permanently delete one trash entry and its unreferenced blobs. */
async function purgeTrashInternal(
  ctx: Ctx,
  trashId: number,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [item] = await db
    .select()
    .from(schema.trashItems)
    .where(eq(schema.trashItems.id, trashId))
    .limit(1);
  if (!item) return false;
  let blobKeys: string[] = [];
  try {
    const parsed: unknown = JSON.parse(item.payload);
    const payload = z
      .object({ nodes: z.array(fullNodeSchema).max(500) })
      .parse(parsed);
    blobKeys = payload.nodes.flatMap((n) =>
      [n.imageBlobKey, n.thumbBlobKey].filter(
        (k): k is string => typeof k === "string" && k.length > 0,
      ),
    );
  } catch {
    blobKeys = [];
  }
  await db.delete(schema.trashItems).where(eq(schema.trashItems.id, trashId));
  if (item.kind === "board" && item.boardId != null) {
    // Snapshots / generations / bookmarks of a deleted board were kept
    // so a restore could reattach them; a purge removes them for good.
    const [board] = await db
      .select({ id: schema.boards.id })
      .from(schema.boards)
      .where(eq(schema.boards.id, item.boardId))
      .limit(1);
    if (!board) {
      await db.batch([
        db
          .delete(schema.snapshots)
          .where(eq(schema.snapshots.boardId, item.boardId)),
        db
          .delete(schema.generations)
          .where(eq(schema.generations.boardId, item.boardId)),
        db
          .delete(schema.viewBookmarks)
          .where(eq(schema.viewBookmarks.boardId, item.boardId)),
      ]);
    }
  }
  if (blobKeys.length > 0) {
    const otherTrash = await db
      .select({ payload: schema.trashItems.payload })
      .from(schema.trashItems);
    for (const key of new Set(blobKeys)) {
      const [inNodes] = await db
        .select({ id: schema.nodes.id })
        .from(schema.nodes)
        .where(
          or(
            eq(schema.nodes.imageBlobKey, key),
            eq(schema.nodes.thumbBlobKey, key),
          ),
        )
        .limit(1);
      if (inNodes) continue;
      const [inTemplates] = await db
        .select({ id: schema.cardTemplates.id })
        .from(schema.cardTemplates)
        .where(
          or(
            eq(schema.cardTemplates.imageBlobKey, key),
            eq(schema.cardTemplates.thumbBlobKey, key),
          ),
        )
        .limit(1);
      if (inTemplates) continue;
      const [inGenerations] = await db
        .select({ id: schema.generations.id })
        .from(schema.generations)
        .where(eq(schema.generations.imageBlobKey, key))
        .limit(1);
      if (inGenerations) continue;
      if (otherTrash.some((t) => t.payload.includes(key))) continue;
      await ctx.blobs.delete(key).catch(() => undefined);
    }
  }
  return true;
}

/* ---- UI design mode (ui-designer model): AI generate / revise ----
   The model returns a bounded element plan; the server assembles the
   design.json the client stores in node.data.uiDesign. Client-side
   parseDesign re-sanitises everything before rendering. */
type UiFrame = { preset: string; w: number; h: number };
const UI_FRAMES: Record<string, UiFrame> = {
  phone: { preset: "phone", w: 390, h: 844 },
  "phone-sm": { preset: "phone-sm", w: 360, h: 740 },
  tablet: { preset: "tablet", w: 768, h: 1024 },
  desktop: { preset: "desktop", w: 1440, h: 900 },
  "desktop-sm": { preset: "desktop-sm", w: 1280, h: 800 },
  square: { preset: "square", w: 800, h: 800 },
};
const UI_THEMES: Record<string, Record<string, string | number>> = {
  // iOS semantic colours (apple-design / HIG), light + dark variants.
  "ios-light": { primary: "#007aff", onPrimary: "#ffffff", bg: "#f2f2f7", surface: "#ffffff", surface2: "#e5e5ea", text: "#000000", muted: "#6e6e73", border: "#c6c6c8", success: "#34c759", warning: "#ff9500", danger: "#ff3b30", radius: 12, fontSize: 17, space: 8 },
  "ios-dark": { primary: "#0a84ff", onPrimary: "#ffffff", bg: "#000000", surface: "#1c1c1e", surface2: "#2c2c2e", text: "#ffffff", muted: "#98989f", border: "#38383a", success: "#30d158", warning: "#ff9f0a", danger: "#ff453a", radius: 12, fontSize: 17, space: 8 },
  dark: { primary: "#cc4e02", onPrimary: "#ffffff", bg: "#101012", surface: "#1e1e23", surface2: "#2a2a31", text: "#f4f4f6", muted: "#a6a6b0", border: "#33333b", success: "#34d399", warning: "#fbbf24", danger: "#f87171", radius: 14, fontSize: 15, space: 8 },
  light: { primary: "#cc4e02", onPrimary: "#ffffff", bg: "#f6f6f8", surface: "#ffffff", surface2: "#efeff2", text: "#17171a", muted: "#5f5f69", border: "#e2e2e8", success: "#059669", warning: "#b45309", danger: "#dc2626", radius: 14, fontSize: 15, space: 8 },
  indigo: { primary: "#4f46e5", onPrimary: "#ffffff", bg: "#0b0f17", surface: "#111827", surface2: "#1b2436", text: "#e5e7eb", muted: "#94a3b8", border: "#263244", success: "#22c55e", warning: "#f59e0b", danger: "#ef4444", radius: 12, fontSize: 15, space: 8 },
  mint: { primary: "#0f766e", onPrimary: "#ffffff", bg: "#f2f7f5", surface: "#ffffff", surface2: "#e6f0ec", text: "#12211d", muted: "#5c726b", border: "#d7e5df", success: "#059669", warning: "#d97706", danger: "#dc2626", radius: 16, fontSize: 15, space: 8 },
};
const uiElementPlanSchema = z.object({
  type: z.enum(["box", "text", "button", "input", "image", "icon", "divider", "badge", "avatar", "toggle", "checkbox", "select", "tabs", "table", "chart", "card", "lottie"]),
  name: z.string().max(40),
  x: z.number(), y: z.number(), w: z.number(), h: z.number(),
  text: z.string().max(500).default(""),
  fill: z.string().max(32).default(""),
  color: z.string().max(32).default(""),
  fontSize: z.number().default(15),
  weight: z.number().default(400),
  align: z.enum(["left", "center", "right"]).default("left"),
  items: z.array(z.string().max(40)).max(8).default([]),
  rows: z.array(z.array(z.string().max(60)).max(6)).max(12).default([]),
  data: z.array(z.number()).max(24).default([]),
  chartKind: z.enum(["bar", "line", "donut"]).default("bar"),
  checked: z.boolean().default(false),
  icon: z.string().max(24).default(""),
});
const uiPlanSchema = z.object({
  name: z.string().min(1).max(60),
  primary: z.string().max(16).default(""),
  elements: z.array(uiElementPlanSchema).min(3).max(80),
});
type UiPlan = z.infer<typeof uiPlanSchema>;

function uiDesignPrompt(
  instruction: string,
  frame: { preset: string; w: number; h: number },
  currentJson: string | null,
): string {
  const margin = frame.w >= 1000 ? 32 : 16;
  const phone = frame.w <= 430;
  return [
    `你是资深 iOS UI 设计师，严格按 Apple 人机界面规范（HIG）在 ${frame.w}×${frame.h} 画板上${currentJson ? "修改" : "设计"}一个界面，输出元素列表（坐标为画板内像素，左上为原点）。精美、简洁、像原生 iOS App。除非用户明确要求其他风格，一律 iOS 风格。`,
    "构图规则（必须遵守）：",
    `- 边距 ${margin}，内容宽 ${frame.w - margin * 2}；8pt 间距网格，元素 x/y/w/h 取 4 的倍数，组内 gap 一致（8/12/16/24），区块间距 24-32。`,
    phone
      ? "- 安全区：顶部灵动岛区 59pt 内不放可点内容，页面内容从 y≥64 开始；底部 Home 指示条区 34pt。需要底部导航时放 iOS 标签栏：surface 底高 83 贴画板底（y=画板高-83）、顶部 1px border 分割线、3-5 个标签（icon 28 + 11pt 文字，选中 primary、未选中 muted），内容区不要侵入标签栏。"
      : "- 桌面/平板：可用侧边栏或顶部导航栏，内容边距 32，区块间距 24-32，仍用 iOS 字阶与语义色。",
    "- 颜色只用语义令牌名：primary（tint）/onPrimary/bg（分组背景）/surface（卡片表面）/surface2（填充）/text（label）/muted（secondaryLabel）/border（separator）/success/warning/danger，不要写 hex。primary 只用于主行动、选中态与可点文字，不大面积铺色；状态色只表状态且配文字/图标，不只靠颜色。",
    "- 元素类型：box/text/button/input/image/icon/divider/badge/avatar/toggle/checkbox/select/tabs/table/chart/card。tabs 用 items，table 用 items(列名)+rows，chart 用 data+chartKind+items（轴标签），icon 用 icon 名（search/bell/user/settings/home/plus/check/star/heart/chart/calendar/folder/message/shield/zap/grid/moon/activity/clock/inbox）。",
    "- iOS 字阶（只用这些字号）：大标题 34 粗（顶层页标题）、标题1 28 粗、标题2 22 粗、标题3 20 半粗、头条 17 半粗、正文 17、标注 16、副标题 15、脚注 13、说明 12/11。辅助文字 muted；最小 11。",
    "- 组件规范：大标题导航（34 标题 + 右侧 44 圆形图标/头像）；搜索栏高 44、圆角 10、surface2 底；分组列表 surface 卡圆角 12、行高至少 44（带图标 52）、行间 1px border 分割线左缩进对齐文字、右侧值 muted + › 箭头；开关 toggle 51×31；分段控件 surface2 底圆角 10、选中段 surface 底；主按钮高 50、圆角 14、17 半粗，全屏只有一个主色 CTA，次按钮 surface 底 primary 字。",
    "- 点击区域至少 44×44；所有元素完整落在画板内，不重叠遮挡文字；卡片先放 box/card 容器（surface 底、圆角 12-16）再放内容，内边距 16；图表 data 要有起伏、配轴标签，不要一整块实心色块。",
    "- 文案具体真实（贴合需求场景的中文），不要 Lorem ipsum，不要占位词「示例」堆砌。",
    "去 AI 味规则（anti-slop，必须遵守）：",
    "- 禁紫蓝/靛蓝渐变和靛蓝默认配色，禁发光阴影、毛玻璃堆砌；底色用纯色语义令牌 + 1px 分割线，主色只给主行动和选中态。",
    "- 禁 emoji 当图标/装饰，图标一律 icon 元素（统一线宽的矢量图标）；禁全大写字距拉开的眉题标签（如 FEATURES），标题句首大写即可。",
    "- 禁三等分等宽等高功能卡一字排开；按内容定大小、主次分明，参考真实大厂：Apple 健康（数据卡大小不一、数字最大）、微信/支付宝（列表行 + 分割线、信息密度高）、Linear/Stripe（克制留白、细边框、表格对齐）。",
    "- 禁虚荣指标和空话：99.9%、10x、50k+ 用户、行业领先、赋能、一站式、极致体验一律不要；数字必须带单位和上下文（如「今日步数 8,432 步，目标 10,000」），同一指标只出现一次。",
    "- 1-to-3 规则：每屏一个主行动、最多三个次级动作；徽章/标签只给真实状态，不满屏贴；文字左对齐建阅读轴，不全居中；圆角克制（卡片 12、按钮 14），不全屏大圆角。",
    "- name 是图层名（中文简短）；primary 给一个贴合品牌的主色 hex（如 #34c759 健康绿），不要给靛蓝紫（#4f46e5/#6366f1/#8b5cf6 这类 AI 默认色），用户没提品牌色就留空用系统蓝。",
    currentJson
      ? `- 这是现有设计稿 JSON，按用户要求修改，未提及的部分保持原样（坐标/文案/层级尽量不动）：\n${currentJson}`
      : "",
    "",
    `用户要求：${instruction}`,
  ].filter(Boolean).join("\n");
}

/* Anti-slop enforcement on AI output (anti-slop-design skill):
   whatever the model returns, emoji decoration, vanity/placeholder
   copy and the indigo-purple default primary never reach the card.
   Mirrors the client critique rubric in lib/ui-design.ts. */
const UI_EMOJI_RE = /[\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}\u{2600}-\u{2604}\u{2614}\u{2615}\u{2693}\u{26A1}\u{2708}\u{2712}\u{2764}\u{2B50}\u{FE0F}]/gu;
const UI_SLOP_COPY = [
  "99.99%", "99.9%", "10x", "100x", "50k+", "行业领先", "业界领先",
  "极致体验", "赋能", "一站式", "全方位", "颠覆式", "重新定义",
  "Lorem ipsum", "lorem ipsum", "示例一", "示例二", "示例三", "占位文字", "占位图",
];
function deSlopText(s: string): string {
  let out = s.replace(UI_EMOJI_RE, "");
  for (const p of UI_SLOP_COPY) out = out.split(p).join("");
  return out.replace(/[ \t]{2,}/g, " ").trim();
}
function isIndigoPurpleHex(hex: string): boolean {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 0.18) return false;
  let hue = 0;
  if (max === r) hue = ((g - b) / (max - min)) % 6;
  else if (max === g) hue = (b - r) / (max - min) + 2;
  else hue = (r - g) / (max - min) + 4;
  hue = (hue * 60 + 360) % 360;
  return hue >= 238 && hue <= 292;
}

function buildUiDesign(
  plan: UiPlan,
  frame: { preset: string; w: number; h: number },
  themeKey: string,
  keepTheme?: Record<string, string | number> | null,
): { version: 1; name: string; frame: typeof frame; theme: Record<string, string | number>; elements: Record<string, unknown>[] } {
  const theme = { ...(UI_THEMES[themeKey] ?? UI_THEMES.dark), ...(keepTheme ?? {}) };
  // A model-picked indigo/purple primary is the AI default palette,
  // not a brand colour: keep the theme's own primary instead. (A
  // user-chosen indigo theme preset still applies via themeKey.)
  if (/^#[0-9a-fA-F]{6}$/.test(plan.primary.trim()) && !isIndigoPurpleHex(plan.primary.trim())) {
    theme.primary = plan.primary.trim().toLowerCase();
  }
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
  // HIG enforcement: snap font sizes onto the iOS type scale, give
  // controls their system corner radius and 44pt minimum height,
  // whatever the model returned.
  const IOS_SIZES = [34, 28, 22, 20, 17, 16, 15, 13, 12, 11];
  const snapFont = (v: number) => IOS_SIZES.reduce((best, n) => (Math.abs(n - v) < Math.abs(best - v) ? n : best), 17);
  const radiusOf = (type: string) =>
    type === "button" ? 14 : type === "input" || type === "select" ? 10
    : type === "badge" || type === "avatar" || type === "toggle" ? 999 : -1;
  const elements = plan.elements.map((e, i) => {
    const w = clamp(e.w, 4, frame.w);
    const minH = ["button", "input", "select", "checkbox", "tabs"].includes(e.type) ? 44 : 2;
    const h = clamp(Math.max(e.h, minH), 2, frame.h);
    return {
      id: `el-ai-${i + 1}`,
      type: e.type,
      name: deSlopText(e.name) || e.type,
      x: Math.round(clamp(e.x, 0, Math.max(0, frame.w - w))),
      y: Math.round(clamp(e.y, 0, Math.max(0, frame.h - h))),
      w: Math.round(w),
      h: Math.round(h),
      text: deSlopText(e.text),
      fill: isIndigoPurpleHex(e.fill) ? "primary" : e.fill,
      color: isIndigoPurpleHex(e.color) ? "primary" : e.color,
      fontSize: e.type === "icon" || e.type === "image" || e.type === "box" || e.type === "divider"
        ? clamp(e.fontSize, 8, 96)
        : snapFont(clamp(e.fontSize, 11, 40)),
      weight: [400, 500, 600, 700, 800].includes(e.weight) ? e.weight : 400,
      radius: radiusOf(e.type),
      opacity: 1,
      hidden: false,
      locked: false,
      align: e.align,
      items: e.items.map(deSlopText),
      rows: e.rows.map((row) => row.map(deSlopText)),
      data: e.data,
      chartKind: e.chartKind,
      checked: e.checked,
      icon: e.icon,
    };
  });
  return { version: 1, name: plan.name.slice(0, 60), frame, theme, elements };
}

function uiFrameOf(designJson: string): { preset: string; w: number; h: number } {
  try {
    const v = JSON.parse(designJson) as { frame?: { preset?: string; w?: number; h?: number } };
    const preset = v.frame?.preset ?? "phone";
    const base: UiFrame = UI_FRAMES[preset] ?? { preset: "phone", w: 390, h: 844 };
    const w = typeof v.frame?.w === "number" ? Math.min(3000, Math.max(200, v.frame.w)) : base.w;
    const h = typeof v.frame?.h === "number" ? Math.min(3000, Math.max(200, v.frame.h)) : base.h;
    return { preset, w, h };
  } catch {
    return { preset: "phone", w: 390, h: 844 };
  }
}
function uiThemeOf(designJson: string): Record<string, string | number> | null {
  try {
    const v = JSON.parse(designJson) as { theme?: Record<string, unknown> };
    if (!v.theme || typeof v.theme !== "object") return null;
    const out: Record<string, string | number> = {};
    for (const [k, val] of Object.entries(v.theme)) {
      if (typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val)) out[k] = val;
      if ((k === "radius" || k === "fontSize" || k === "space") && typeof val === "number") out[k] = val;
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}
function uiThemeKeyOf(designJson: string): string {
  try {
    const v = JSON.parse(designJson) as { theme?: { bg?: string } };
    const bg = v.theme?.bg ?? "";
    if (bg === "#f2f2f7") return "ios-light";
    if (bg === "#000000") return "ios-dark";
    if (bg === "#0b0f17") return "indigo";
    if (bg === "#f2f7f5") return "mint";
    if (bg === "#f6f6f8") return "light";
    return "dark";
  } catch {
    return "dark";
  }
}

export const Actions = {
  getWorkspace: defineAction({
    description: "列出所有项目画布；还没有项目时自动建一个空项目。",
    request: z.object({}),
    response: z.object({ boards: z.array(boardOut) }),
    async handler(ctx): Promise<{ boards: z.infer<typeof boardOut>[] }> {
      const db = ctx.db<typeof schema>();
      let rows = await db.select().from(schema.boards).orderBy(desc(schema.boards.updatedAt));
      if (rows.length === 0) {
        const [created] = await db
          .insert(schema.boards)
          .values({ name: "未命名项目" })
          .returning();
        if (created) rows = [created];
      }
      const allNodes = await db.select({ boardId: schema.nodes.boardId }).from(schema.nodes);
      return {
        boards: rows.map((b) => ({
          id: b.id,
          name: b.name,
          nodeCount: allNodes.filter((n) => n.boardId === b.id).length,
          updatedAt: b.updatedAt.toISOString(),
        })),
      };
    },
  }),

  createBoard: defineAction({
    description: "新建一个项目画布。",
    request: z.object({ name: z.string().trim().min(1).max(60) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const [row] = await ctx
        .db<typeof schema>()
        .insert(schema.boards)
        .values({ name: args.name })
        .returning();
      if (!row) throw new Error("新建项目失败，请再试一次。");
      await logActivity(ctx, row.id, "新建项目", `「${args.name}」`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  renameBoard: defineAction({
    description: "给项目画布改名。",
    request: z.object({ id: z.number().int(), name: z.string().trim().min(1).max(60) }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ctx
        .db<typeof schema>()
        .update(schema.boards)
        .set({ name: args.name, updatedAt: new Date() })
        .where(eq(schema.boards.id, args.id));
      await logActivity(ctx, args.id, "项目改名", `改名为「${args.name}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteBoard: defineAction({
    description: "删除一个项目画布；整项目先进回收站，可恢复，彻底删除才清图片。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [board] = await db
        .select()
        .from(schema.boards)
        .where(eq(schema.boards.id, args.id))
        .limit(1);
      if (!board) return { ok: true };
      const payload = await captureBoardPayload(ctx, args.id);
      await db.insert(schema.trashItems).values({
        boardId: board.id,
        boardName: board.name,
        kind: "board",
        title: board.name,
        payload: JSON.stringify({ name: board.name, ...payload }),
        nodeCount: payload.nodes.length,
      });
      // Blobs, snapshots, generations and bookmarks stay: restoring
      // from the trash reattaches them. Purge cleans them up.
      await db.batch([
        db.delete(schema.edges).where(eq(schema.edges.boardId, args.id)),
        db.delete(schema.nodes).where(eq(schema.nodes.boardId, args.id)),
        db.delete(schema.boards).where(eq(schema.boards.id, args.id)),
      ]);
      await logActivity(
        ctx,
        null,
        "删除项目",
        `「${board.name}」（${payload.nodes.length} 张卡）已移入回收站`,
      );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getBoard: defineAction({
    description: "读取一个画布的全部卡片与连线。",
    request: z.object({ boardId: z.number().int() }),
    response: z.object({
      nodes: z.array(nodeOut),
      edges: z.array(edgeOut),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const nodeRows = await db
        .select()
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId))
        .orderBy(asc(schema.nodes.z), asc(schema.nodes.id));
      const edgeRows = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.boardId, args.boardId))
        .orderBy(asc(schema.edges.id));
      return {
        nodes: await Promise.all(nodeRows.map((r) => nodeToOut(ctx, r))),
        edges: edgeRows.map((e) => ({
          id: e.id,
          fromId: e.fromId,
          toId: e.toId,
          label: e.label ?? "",
        })),
      };
    },
  }),

  createNode: defineAction({
    description:
      "在画布上新建一张卡片（文字/图形/音频/主体/UI 设计/人物/参考图/提示词/镜头/便签/IP-Adapter/InstantID）。",
    request: z.object({
      boardId: z.number().int(),
      kind: kindSchema,
      title: z.string().max(80).default(""),
      x: coordSchema,
      y: coordSchema,
      w: z.number().min(40).max(3000),
      h: z.number().min(24).max(3000),
      color: z.string().max(20).default("orange"),
      data: dataInSchema.default({}),
      z: zOrderSchema.optional(),
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const zTop =
        args.z ?? siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1;
      const [row] = await db
        .insert(schema.nodes)
        .values({
          boardId: args.boardId,
          kind: args.kind,
          title: args.title,
          x: args.x,
          y: args.y,
          w: args.w,
          h: args.h,
          z: zTop,
          color: args.color,
          data: JSON.stringify(args.data),
        })
        .returning();
      if (!row) throw new Error("新建卡片失败，请再试一次。");
      await logActivity(
        ctx,
        args.boardId,
        "新建卡片",
        `${KIND_LABELS[args.kind] ?? "卡片"}「${args.title || "未命名"}」`,
      );
      await touchBoard(ctx, args.boardId);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),

  updateNode: defineAction({
    description: "更新卡片的位置、大小、标题、颜色或字段内容。",
    request: z.object({
      id: z.number().int(),
      title: z.string().max(80).optional(),
      x: coordSchema.optional(),
      y: coordSchema.optional(),
      w: z.number().min(40).max(3000).optional(),
      h: z.number().min(24).max(3000).optional(),
      z: zOrderSchema.optional(),
      color: z.string().max(20).optional(),
      data: dataInSchema.optional(),
      // Optimistic lock: updatedAt the edit was based on (content
      // edits only; drags omit it so moving cards never conflicts).
      expectedUpdatedAt: expectedUpdatedAtSchema,
    }),
    response: z.object({ ok: z.literal(true), updatedAt: z.string() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; updatedAt: string }> {
      const { id, data, expectedUpdatedAt, ...rest } = args;
      const beforeRow = await getNodeRow(ctx, id).catch(() => null);
      if (
        beforeRow &&
        optimisticLockConflict(
          expectedUpdatedAt,
          beforeRow.updatedAt.getTime(),
        )
      ) {
        await recordOps(
          ctx,
          "conflict",
          "",
          "updateNode",
          beforeRow.boardId,
          `「${beforeRow.title || "未命名"}」在其他设备被修改，旧版本保存被拒绝`,
        );
        await logActivity(
          ctx,
          beforeRow.boardId,
          "保存冲突",
          `「${beforeRow.title || "未命名"}」已在其他设备修改，旧版本未覆盖`,
        );
        throw new Error(
          "这张卡已在其他设备修改，为避免覆盖已暂停保存。请刷新画布看最新版，再重新编辑（你刚输入的内容还在面板里）。",
        );
      }
      // A locked character card （锁定参考图与一致性提示词） refuses
      // prompt/negative changes until it is unlocked first. Other
      // fields (position, tags, favourite) still save normally.
      if (data) {
        const existing = await getNodeRow(ctx, id).catch(() => null);
        if (existing && (existing.kind === "character" || existing.kind === "subject")) {
          const before = parseData(existing.data);
          if (
            before.locked === "1" &&
            data.locked === "1" &&
            ((data.prompt ?? "") !== (before.prompt ?? "") ||
              (data.negative ?? "") !== (before.negative ?? ""))
          ) {
            throw new Error(
              "这张卡已锁定一致性提示词，先在面板里解锁再修改。",
            );
          }
        }
      }
      const now = new Date();
      await ctx
        .db<typeof schema>()
        .update(schema.nodes)
        .set({
          ...rest,
          ...(data ? { data: JSON.stringify(data) } : {}),
          updatedAt: now,
        })
        .where(eq(schema.nodes.id, id));
      // Audit: title edits and consistency-prompt edits are the
      // meaningful content changes; position/field bursts stay out
      // so the log remains readable.
      if (beforeRow) {
        const beforeData = parseData(beforeRow.data);
        const promptChanged =
          !!data &&
          ((data.prompt ?? "") !== (beforeData.prompt ?? "") ||
            (data.negative ?? "") !== (beforeData.negative ?? ""));
        if (args.title !== undefined || promptChanged) {
          await logActivity(
            ctx,
            beforeRow.boardId,
            "编辑卡片",
            `${KIND_LABELS[beforeRow.kind] ?? "卡片"}「${args.title || beforeRow.title || "未命名"}」${promptChanged ? "（提示词已更新）" : ""}`,
          );
        }
      }
      ctx.invalidateQueries();
      return { ok: true, updatedAt: now.toISOString() };
    },
  }),

  duplicateNode: defineAction({
    description: "复制一张卡片（图片引用同一份，不重复占空间）。",
    request: z.object({ id: z.number().int() }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const src = await getNodeRow(ctx, args.id);
      const [row] = await ctx
        .db<typeof schema>()
        .insert(schema.nodes)
        .values({
          boardId: src.boardId,
          kind: src.kind,
          title: src.title ? `${src.title} 副本` : "",
          x: src.x + 36,
          y: src.y + 36,
          w: src.w,
          h: src.h,
          z: src.kind === "frame" ? Math.min(src.z, 1) : src.z + 1,
          color: src.color,
          data: src.data,
          imageBlobKey: src.imageBlobKey,
          thumbBlobKey: src.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("复制失败，请再试一次。");
      await logActivity(
        ctx,
        src.boardId,
        "复制卡片",
        `${KIND_LABELS[src.kind] ?? "卡片"}「${src.title || "未命名"}」`,
      );
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),

  deleteNode: defineAction({
    description: "删除一张卡片和它身上的连线；卡片先进回收站，可恢复。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const trashed = await moveNodesToTrash(ctx, [args.id]);
      await db.batch([
        db
          .delete(schema.edges)
          .where(or(eq(schema.edges.fromId, args.id), eq(schema.edges.toId, args.id))),
        db.delete(schema.nodes).where(eq(schema.nodes.id, args.id)),
      ]);
      await logActivity(
        ctx,
        trashed.boardId,
        "删除卡片",
        `「${trashed.title}」已移入回收站`,
      );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createEdge: defineAction({
    description: "在两张卡片之间连一条线（例如人物 → 镜头）。",
    request: z.object({
      boardId: z.number().int(),
      fromId: z.number().int(),
      toId: z.number().int(),
      label: z.string().max(60).optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      if (args.fromId === args.toId) throw new Error("不能把卡片连到它自己。");
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.boardId, args.boardId));
      const dup = existing.find(
        (e) =>
          (e.fromId === args.fromId && e.toId === args.toId) ||
          (e.fromId === args.toId && e.toId === args.fromId),
      );
      if (dup) return { id: dup.id };
      const from = await getNodeRow(ctx, args.fromId);
      const to = await getNodeRow(ctx, args.toId);
      const label =
        args.label?.trim() || defaultEdgeLabel(from.kind, to.kind);
      const [row] = await db
        .insert(schema.edges)
        .values({
          boardId: args.boardId,
          fromId: args.fromId,
          toId: args.toId,
          label,
        })
        .returning();
      if (!row) throw new Error("连线失败，请再试一次。");
      await logActivity(ctx, args.boardId, "连线", `「${from.title || "未命名"}」→「${to.title || "未命名"}」（${label}）`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteEdge: defineAction({
    description: "删除一条连线。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [edge] = await db.select().from(schema.edges).where(eq(schema.edges.id, args.id)).limit(1);
      await db.delete(schema.edges).where(eq(schema.edges.id, args.id));
      if (edge) await logActivity(ctx, edge.boardId, "删除连线", edge.label || "引用关系");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),


  updateEdgeLabel: defineAction({
    description: "修改一条连线的标签文字（说明引用关系）。",
    request: z.object({
      id: z.number().int(),
      label: z.string().trim().max(60),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [edge] = await db.select().from(schema.edges).where(eq(schema.edges.id, args.id)).limit(1);
      await db.update(schema.edges).set({ label: args.label }).where(eq(schema.edges.id, args.id));
      if (edge) await logActivity(ctx, edge.boardId, "连线标签", `改为「${args.label || "（空）"}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  batchUpdateNodes: defineAction({
    description: "批量更新多张卡片的位置/大小/层级/字段（框选拖动、对齐、图层排序、时间线调序）。",
    request: z.object({
      updates: z
        .array(
          z.object({
            id: z.number().int(),
            x: coordSchema.optional(),
            y: coordSchema.optional(),
            w: z.number().min(40).max(3000).optional(),
            h: z.number().min(24).max(3000).optional(),
            z: zOrderSchema.optional(),
            title: batchTitleSchema.optional(),
            data: dataInSchema.optional(),
            expectedUpdatedAt: expectedUpdatedAtSchema,
          }),
        )
        .min(1)
        .max(500),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const guarded = args.updates.filter((u) => u.expectedUpdatedAt);
      if (guarded.length > 0) {
        const rows = await db
          .select()
          .from(schema.nodes)
          .where(inArray(schema.nodes.id, guarded.map((u) => u.id)));
        for (const u of guarded) {
          const row = rows.find((r) => r.id === u.id);
          if (
            row &&
            optimisticLockConflict(u.expectedUpdatedAt, row.updatedAt.getTime())
          ) {
            await recordOps(
              ctx,
              "conflict",
              "",
              "batchUpdateNodes",
              row.boardId,
              `批量保存时「${row.title || "未命名"}」已在其他设备修改，整批未覆盖`,
            );
            throw new Error(
              "有卡片已在其他设备修改，为避免覆盖，批量保存已暂停。请刷新画布看最新版再操作。",
            );
          }
        }
      }
      const statements: BatchItem<"sqlite">[] = args.updates.map((u) =>
        db
          .update(schema.nodes)
          .set({
            ...(u.x != null ? { x: u.x } : {}),
            ...(u.y != null ? { y: u.y } : {}),
            ...(u.w != null ? { w: u.w } : {}),
            ...(u.h != null ? { h: u.h } : {}),
            ...(u.z != null ? { z: u.z } : {}),
            ...(u.title != null ? { title: u.title } : {}),
            ...(u.data ? { data: JSON.stringify(u.data) } : {}),
            updatedAt: new Date(),
          })
          .where(eq(schema.nodes.id, u.id)),
      );
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      const contentEdits = args.updates.filter(
        (u) => u.title != null || u.data != null,
      );
      if (contentEdits.length > 0) {
        const [anyRow] = await db
          .select({ boardId: schema.nodes.boardId })
          .from(schema.nodes)
          .where(eq(schema.nodes.id, contentEdits[0]?.id ?? 0))
          .limit(1);
        await logActivity(
          ctx,
          anyRow?.boardId ?? null,
          "批量编辑",
          `${contentEdits.length} 张卡${contentEdits.some((u) => u.title != null) ? "改名" : ""}${contentEdits.some((u) => u.data != null) ? "更新字段/标签" : ""}`,
        );
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteNodes: defineAction({
    description: "批量删除多张卡片和它们身上的连线；先进回收站，可恢复。",
    request: z.object({
      ids: z.array(z.number().int()).min(1).max(500),
    }),
    response: z.object({ deleted: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const trashed = await moveNodesToTrash(ctx, args.ids);
      const statements: BatchItem<"sqlite">[] = [];
      for (const id of args.ids) {
        statements.push(
          db
            .delete(schema.edges)
            .where(
              or(eq(schema.edges.fromId, id), eq(schema.edges.toId, id)),
            ),
        );
      }
      statements.push(
        db.delete(schema.nodes).where(inArray(schema.nodes.id, args.ids)),
      );
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      await logActivity(
        ctx,
        trashed.boardId,
        "批量删除",
        `${trashed.title}已移入回收站`,
      );
      ctx.invalidateQueries();
      return { deleted: args.ids.length };
    },
  }),

  cloneNodes: defineAction({
    description:
      "把一组卡片（含组内连线和图片引用）复制到画布上，带偏移落位（复制粘贴/批量复制）。",
    request: z.object({
      boardId: z.number().int(),
      nodes: z
        .array(
          fullNodeSchema.extend({ sourceId: z.number().int() }),
        )
        .min(1)
        .max(500),
      edges: z
        .array(
          z.object({
            fromId: z.number().int(),
            toId: z.number().int(),
            label: z.string().max(60).default(""),
          }),
        )
        .max(1000)
        .default([]),
      dx: deltaSchema.default(36),
      dy: deltaSchema.default(36),
    }),
    response: z.object({ nodes: z.array(nodeOut) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      let zTop = siblings.reduce((m, s) => Math.max(m, s.z), 0);
      const idMap = new Map<number, number>();
      const created: NodeRow[] = [];
      for (const n of args.nodes) {
        zTop += 1;
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: args.boardId,
            kind: n.kind,
            title: n.title,
            x: n.x + args.dx,
            y: n.y + args.dy,
            w: n.w,
            h: n.h,
            z: n.kind === "frame" ? Math.min(n.z, 1) : zTop,
            color: n.color,
            data: JSON.stringify(stripCardLock(n.data)),
            imageBlobKey: n.imageBlobKey,
            thumbBlobKey: n.thumbBlobKey ?? null,
          })
          .returning();
        if (row) {
          idMap.set(n.sourceId, row.id);
          created.push(row);
        }
      }
      const seen = new Set<string>();
      for (const e of args.edges) {
        const fromId = idMap.get(e.fromId);
        const toId = idMap.get(e.toId);
        if (fromId == null || toId == null || fromId === toId) continue;
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await db.insert(schema.edges).values({
          boardId: args.boardId,
          fromId,
          toId,
          label: e.label ?? "",
        });
      }
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "批量复制", `复制了 ${created.length} 张卡`);
      ctx.invalidateQueries();
      return {
        nodes: await Promise.all(created.map((r) => nodeToOut(ctx, r))),
      };
    },
  }),

  replaceBoardState: defineAction({
    description:
      "把画布恢复成一份完整状态（撤销/重做用，保留卡片 id 与图片）。",
    request: z.object({
      boardId: z.number().int(),
      nodes: z.array(fullNodeSchema).max(500),
      edges: z.array(fullEdgeSchema).max(1000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await replaceBoardStateInternal(ctx, args.boardId, {
        nodes: args.nodes,
        edges: args.edges,
      });
      await logActivity(ctx, args.boardId, "撤销/重做", `画布恢复为 ${args.nodes.length} 张卡的状态`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listSnapshots: defineAction({
    description: "列出一个项目的版本快照（自动/手动），新到旧。",
    request: z.object({ boardId: z.number().int() }),
    response: z.object({ snapshots: z.array(snapshotOut) }),
    async handler(ctx, args) {
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.snapshots)
        .where(eq(schema.snapshots.boardId, args.boardId))
        .orderBy(desc(schema.snapshots.createdAt), desc(schema.snapshots.id))
        .limit(80);
      return { snapshots: rows.map(snapshotToOut) };
    },
  }),


  getSnapshotPreview: defineAction({
    description:
      "读取某个版本快照的预览（卡片清单、缩略图、内容哈希），用于恢复前与当前画布或另一版本对比，不改变画布。",
    request: z.object({ id: z.number().int() }),
    response: z.object({
      snapshot: snapshotOut,
      nodes: z.array(z.object({
        id: z.number(), kind: kindSchema, title: z.string(),
        x: z.number(), y: z.number(), w: z.number(), h: z.number(),
        hash: z.string(),
        imageBlobKey: z.string().nullable(),
        imageUrl: z.string().nullable(),
        thumbUrl: z.string().nullable(),
      })),
      edgeCount: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [snap] = await db
        .select()
        .from(schema.snapshots)
        .where(eq(schema.snapshots.id, args.id))
        .limit(1);
      if (!snap) throw new Error("这个版本不存在了，可能已被删除。");
      let payload: BoardPayload;
      try {
        const parsed: unknown = JSON.parse(snap.payload);
        payload = z
          .object({
            nodes: z.array(fullNodeSchema).max(500),
            edges: z.array(fullEdgeSchema).max(1000),
          })
          .parse(parsed);
      } catch {
        throw new Error("这个版本的数据损坏，无法预览。");
      }
      const nodes = await Promise.all(payload.nodes.map(async (n) => ({
        id: n.id, kind: n.kind, title: n.title,
        x: n.x, y: n.y, w: n.w, h: n.h,
        hash: stableDataHash(n.data),
        imageBlobKey: n.imageBlobKey,
        imageUrl: n.imageBlobKey
          ? await ctx.blobs.getUrl(n.imageBlobKey).catch(() => null)
          : null,
        thumbUrl: n.thumbBlobKey
          ? await ctx.blobs.getUrl(n.thumbBlobKey).catch(() => null)
          : null,
      })));
      return { snapshot: snapshotToOut(snap), nodes, edgeCount: payload.edges.length };
    },
  }),

  createSnapshot: defineAction({
    description:
      "给当前画布存一个版本快照；自动快照会去重并按间隔节流。",
    request: z.object({
      boardId: z.number().int(),
      name: z.string().trim().max(60).default(""),
      kind: z.enum(["auto", "manual"]).default("manual"),
      minIntervalMinutes: z.number().min(0).max(1440).default(0),
    }),
    response: z.object({
      snapshot: snapshotOut,
      created: z.boolean(),
    }),
    async handler(ctx, args) {
      const result = await createSnapshotInternal(
        ctx,
        args.boardId,
        args.name,
        args.kind,
        args.minIntervalMinutes,
      );
      if (args.kind === "manual" && result.created) {
        await logActivity(ctx, args.boardId, "保存版本", `「${args.name || "手动版本"}」`);
      }
      ctx.invalidateQueries();
      return result;
    },
  }),

  restoreSnapshot: defineAction({
    description:
      "把画布恢复到某个版本快照；恢复前会自动备份当前状态。",
    request: z.object({ id: z.number().int() }),
    response: z.object({ nodeCount: z.number(), edgeCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [snap] = await db
        .select()
        .from(schema.snapshots)
        .where(eq(schema.snapshots.id, args.id))
        .limit(1);
      if (!snap) throw new Error("这个版本不存在了，可能已被删除。");
      let payload: BoardPayload;
      try {
        const parsed: unknown = JSON.parse(snap.payload);
        payload = z
          .object({
            nodes: z.array(fullNodeSchema).max(500),
            edges: z.array(fullEdgeSchema).max(1000),
          })
          .parse(parsed);
      } catch {
        throw new Error("这个版本的数据损坏，无法恢复。");
      }
      await createSnapshotInternal(
        ctx,
        snap.boardId,
        "恢复前自动备份",
        "before-restore",
        0,
      );
      await replaceBoardStateInternal(ctx, snap.boardId, payload);
      await logActivity(
        ctx,
        snap.boardId,
        "恢复版本",
        `恢复到「${snap.name || "未命名版本"}」（${payload.nodes.length} 张卡）`,
      );
      ctx.invalidateQueries();
      return {
        nodeCount: payload.nodes.length,
        edgeCount: payload.edges.length,
      };
    },
  }),

  deleteSnapshot: defineAction({
    description: "删除一个版本快照。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [snap] = await db.select().from(schema.snapshots).where(eq(schema.snapshots.id, args.id)).limit(1);
      await db.delete(schema.snapshots).where(eq(schema.snapshots.id, args.id));
      if (snap) await logActivity(ctx, snap.boardId, "删除版本", `「${snap.name || "未命名版本"}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  uploadImage: defineAction({
    description: "把用户上传的图片存为卡片的参考图。",
    request: z.object({
      nodeId: z.number().int(),
      dataBase64: z.string().min(1).max(16_000_000),
      mimeType: z.string().max(60),
      thumbBase64: z.string().max(2_000_000).optional(),
      thumbMimeType: z.string().max(60).optional(),
    }),
    response: z.object({ imageUrl: z.string() }),
    async handler(ctx, args) {
      if (!IMAGE_MIMES.includes(args.mimeType)) {
        throw new Error("只支持 PNG、JPEG、WebP 或 GIF 图片。");
      }
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "uploadImage", node.boardId);
      if (node.kind === "audio") {
        throw new Error("音频卡不能放图片，请选一张图片卡。");
      }
      if (node.kind === "lottie") {
        throw new Error("Lottie 卡不能放图片，请上传 Lottie JSON 动画文件。");
      }
      const bytes = decodeBase64Strict(args.dataBase64);
      if (!bytes) throw new Error("图片数据损坏，请重新选择文件。");
      if (bytes.byteLength > 12 * 1024 * 1024) {
        throw new Error("图片太大了，请选 12MB 以内的图片。");
      }
      // Magic bytes must agree with the declared type: a renamed
      // HTML/SVG/script file is never stored as an "image".
      if (sniffImageMime(bytes) !== args.mimeType) {
        throw new Error("这个文件不是有效的图片，或格式和扩展名对不上。");
      }
      const ext = args.mimeType.split("/")[1] ?? "png";
      const key = `nodes/${args.nodeId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      // Thumbnail generated client-side so cards render a small image
      // and only the preview loads the full-size one.
      let thumbKey: string | null = null;
      if (
        args.thumbBase64 &&
        args.thumbMimeType &&
        /^image\/(png|jpeg|webp)$/.test(args.thumbMimeType)
      ) {
        const thumbBytes = decodeBase64Strict(args.thumbBase64);
        if (
          thumbBytes &&
          thumbBytes.byteLength <= 1024 * 1024 &&
          sniffImageMime(thumbBytes) === args.thumbMimeType
        ) {
          const text2 = args.thumbMimeType.split("/")[1] ?? "webp";
          thumbKey = `nodes/${args.nodeId}/thumb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${text2}`;
          await ctx.blobs.put(thumbKey, thumbBytes, {
            contentType: args.thumbMimeType,
          });
        }
      }
      if (node.imageBlobKey && node.imageBlobKey !== key) {
        // Only delete the old blob if no other card shares it (duplicates do).
        const sharers = await ctx
          .db<typeof schema>()
          .select({ id: schema.nodes.id })
          .from(schema.nodes)
          .where(eq(schema.nodes.imageBlobKey, node.imageBlobKey));
        if (sharers.length <= 1) {
          await ctx.blobs.delete(node.imageBlobKey).catch(() => undefined);
        }
      }
      if (node.thumbBlobKey && node.thumbBlobKey !== thumbKey) {
        const sharers = await ctx
          .db<typeof schema>()
          .select({ id: schema.nodes.id })
          .from(schema.nodes)
          .where(eq(schema.nodes.thumbBlobKey, node.thumbBlobKey));
        if (sharers.length <= 1) {
          await ctx.blobs.delete(node.thumbBlobKey).catch(() => undefined);
        }
      }
      await ctx
        .db<typeof schema>()
        .update(schema.nodes)
        .set({ imageBlobKey: key, thumbBlobKey: thumbKey, updatedAt: new Date() })
        .where(eq(schema.nodes.id, args.nodeId));
      await logActivity(
        ctx,
        node.boardId,
        "上传图片",
        `给「${node.title || KIND_LABELS[node.kind] || "卡片"}」换了图片`,
      );
      ctx.invalidateQueries();
      return { imageUrl: await ctx.blobs.getUrl(key) };
    },
  }),

  uploadAudio: defineAction({
    description: "把用户上传的音频存到音频卡上（配音/音效/配乐），带时长与波形峰值。",
    request: z.object({
      nodeId: z.number().int(),
      dataBase64: z.string().min(1).max(28_000_000),
      mimeType: z.string().max(60),
      fileName: z.string().max(120).default(""),
      durationSec: z.string().max(20).default(""),
      waveform: z.string().max(600).default(""),
    }),
    response: z.object({ audioUrl: z.string() }),
    async handler(ctx, args) {
      const family = audioFamilyOf(args.mimeType);
      if (!family) {
        throw new Error("只支持音频文件（MP3、WAV、M4A、OGG 等）。");
      }
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "uploadAudio", node.boardId);
      if (node.kind !== "audio") {
        throw new Error("音频只能放到音频卡上。");
      }
      const bytes = decodeBase64Strict(args.dataBase64);
      if (!bytes) throw new Error("音频数据损坏，请重新选择文件。");
      if (bytes.byteLength > 20 * 1024 * 1024) {
        throw new Error("音频太大了，请选 20MB 以内的文件。");
      }
      // Magic bytes must agree with the declared type, and the
      // stored content type is the sniffed canonical one — never
      // a client-supplied string.
      const sniffed = sniffAudioMime(bytes);
      if (sniffed !== family) {
        throw new Error("这个文件不是有效的音频，或格式和扩展名对不上。");
      }
      const ext = (args.fileName.split(".").pop() || sniffed.split("/")[1] || "mp3")
        .toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "mp3";
      const key = `nodes/${args.nodeId}/audio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      await ctx.blobs.put(key, bytes, { contentType: sniffed });
      if (node.imageBlobKey && node.imageBlobKey !== key) {
        const sharers = await ctx.db<typeof schema>().select({ id: schema.nodes.id })
          .from(schema.nodes).where(eq(schema.nodes.imageBlobKey, node.imageBlobKey));
        if (sharers.length <= 1) await ctx.blobs.delete(node.imageBlobKey).catch(() => undefined);
      }
      const data = { ...parseData(node.data), fileName: args.fileName, durationSec: args.durationSec, waveform: args.waveform };
      await ctx.db<typeof schema>().update(schema.nodes)
        .set({ imageBlobKey: key, thumbBlobKey: null, data: JSON.stringify(data), updatedAt: new Date() })
        .where(eq(schema.nodes.id, args.nodeId));
      await logActivity(ctx, node.boardId, "上传音频", `给「${node.title || "音频"}」换了音频`);
      ctx.invalidateQueries();
      return { audioUrl: await ctx.blobs.getUrl(key) };
    },
  }),

  uploadLottie: defineAction({
    description: "把用户上传的 Lottie JSON 动画存到 Lottie 卡上，校验格式并记录帧率/时长/图层数。",
    request: z.object({
      nodeId: z.number().int(),
      dataBase64: z.string().min(1).max(12_000_000),
      fileName: z.string().max(120).default(""),
    }),
    response: z.object({ lottieUrl: z.string() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "upload", "uploadLottie", node.boardId);
      if (node.kind !== "lottie") {
        throw new Error("Lottie 动画只能放到 Lottie 卡上。");
      }
      const bytes = decodeBase64Strict(args.dataBase64);
      if (!bytes) throw new Error("动画文件数据损坏，请重新选择文件。");
      if (bytes.byteLength > 8 * 1024 * 1024) {
        throw new Error("Lottie 文件太大了，请选 8MB 以内的 JSON。");
      }
      // Validate the real Lottie shape server-side (version, frame
      // rate, in/out frames, stage size, layers) — a renamed
      // project/design JSON is never stored as an animation.
      let parsed: unknown;
      try {
        parsed = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        throw new Error("这个文件不是有效的 JSON，Lottie 要选 .json 动画文件。");
      }
      const o = (parsed ?? {}) as Record<string, unknown>;
      const fr = typeof o.fr === "number" ? o.fr : 0;
      const ip = typeof o.ip === "number" ? o.ip : NaN;
      const op = typeof o.op === "number" ? o.op : NaN;
      const w = typeof o.w === "number" ? o.w : 0;
      const h = typeof o.h === "number" ? o.h : 0;
      const layers = Array.isArray(o.layers) ? o.layers.length : 0;
      if (
        typeof o.v !== "string" || !o.v || !(fr > 0) || !(w > 0) || !(h > 0) ||
        !Number.isFinite(ip) || !Number.isFinite(op) || op <= ip || layers === 0
      ) {
        throw new Error("这不是 Lottie 动画文件（缺帧率/图层），请选 AE Bodymovin 或 LottieFiles 导出的 .json。");
      }
      const key = `nodes/${args.nodeId}/lottie-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
      await ctx.blobs.put(key, bytes, { contentType: "application/json" });
      if (node.imageBlobKey && node.imageBlobKey !== key) {
        const sharers = await ctx.db<typeof schema>().select({ id: schema.nodes.id })
          .from(schema.nodes).where(eq(schema.nodes.imageBlobKey, node.imageBlobKey));
        if (sharers.length <= 1) await ctx.blobs.delete(node.imageBlobKey).catch(() => undefined);
      }
      const data = {
        ...parseData(node.data),
        fileName: args.fileName,
        lottieFr: String(fr),
        lottieDuration: ((op - ip) / fr).toFixed(2),
        lottieW: String(w),
        lottieH: String(h),
        lottieLayers: String(layers),
      };
      await ctx.db<typeof schema>().update(schema.nodes)
        .set({ imageBlobKey: key, thumbBlobKey: null, data: JSON.stringify(data), updatedAt: new Date() })
        .where(eq(schema.nodes.id, args.nodeId));
      await logActivity(ctx, node.boardId, "上传 Lottie", `给「${node.title || "Lottie 动画"}」换了动画`);
      ctx.invalidateQueries();
      return { lottieUrl: await ctx.blobs.getUrl(key) };
    },
  }),

  generateImage: defineAction({
    description: "按提示词 AI 生成一张人物参考图，存到卡片上。",
    request: z.object({
      nodeId: z.number().int(),
      prompt: z.string().trim().min(1).max(2000),
      orientation: z.enum(["square", "landscape", "portrait"]).default("portrait"),
      reference: referenceImageSchema.optional(),
    }),
    response: z.object({ imageUrl: z.string(), referenceUsed: z.boolean() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "generate", "generateImage", node.boardId);
      const ref = await referencePromptSuffix(ctx, args.reference, args.prompt);
      const media = await ctx.tool.generate_media(ref.prompt.slice(0, 3000), {
        orientation: args.orientation,
      });
      await ctx
        .db<typeof schema>()
        .update(schema.nodes)
        .set({ imageBlobKey: media.blobKey, thumbBlobKey: null, updatedAt: new Date() })
        .where(eq(schema.nodes.id, args.nodeId));
      await ctx.db<typeof schema>().insert(schema.generations).values({
        boardId: node.boardId,
        sourceNodeId: node.id,
        resultNodeId: node.id,
        instruction: "",
        prompt: ref.prompt.slice(0, 3000),
        orientation: args.orientation,
        imageBlobKey: media.blobKey,
      });
      await logActivity(
        ctx,
        node.boardId,
        "AI 生成参考图",
        `「${node.title || "未命名"}」`,
      );
      ctx.invalidateQueries();
      return { imageUrl: media.url, referenceUsed: ref.referenceUsed };
    },
  }),

  clearImage: defineAction({
    description: "移除卡片上的参考图（不删其他卡片共用的图片）。",
    request: z.object({ nodeId: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const node = await getNodeRow(ctx, args.nodeId);
      await ctx
        .db<typeof schema>()
        .update(schema.nodes)
        .set({ imageBlobKey: null, thumbBlobKey: null, updatedAt: new Date() })
        .where(eq(schema.nodes.id, args.nodeId));
      if (node.imageBlobKey) {
        const sharers = await ctx
          .db<typeof schema>()
          .select({ id: schema.nodes.id })
          .from(schema.nodes)
          .where(eq(schema.nodes.imageBlobKey, node.imageBlobKey));
        if (sharers.length === 0) {
          await ctx.blobs.delete(node.imageBlobKey).catch(() => undefined);
        }
      }
      await logActivity(ctx, node.boardId, "移除图片", `「${node.title || "未命名"}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  importBoard: defineAction({
    description:
      "导入导出的项目 JSON，新建一个项目画布并恢复卡片与连线（图片不随 JSON 导入，需按资产包重新上传）。",
    request: z.object({
      name: z.string().trim().min(1).max(60),
      nodes: z
        .array(
          z.object({
            id: z.number().int(),
            kind: kindSchema,
            title: z.string().max(80),
            x: coordSchema,
            y: coordSchema,
            w: z.number().min(40).max(3000),
            h: z.number().min(24).max(3000),
            z: zOrderSchema,
            color: z.string().max(20),
            data: dataInSchema,
          }),
        )
        .max(500),
      edges: z
        .array(
          z.object({
            fromId: z.number().int(),
            toId: z.number().int(),
            label: z.string().max(60).default(""),
          }),
        )
        .max(1000),
    }),
    response: z.object({ id: z.number(), nodeCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [board] = await db
        .insert(schema.boards)
        .values({ name: args.name })
        .returning();
      if (!board) throw new Error("导入失败，请再试一次。");
      const idMap = new Map<number, number>();
      for (const n of args.nodes) {
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: board.id,
            kind: n.kind,
            title: n.title,
            x: n.x,
            y: n.y,
            w: n.w,
            h: n.h,
            z: n.z,
            color: n.color,
            data: JSON.stringify(n.data),
          })
          .returning();
        if (row) idMap.set(n.id, row.id);
      }
      const seen = new Set<string>();
      for (const e of args.edges) {
        const fromId = idMap.get(e.fromId);
        const toId = idMap.get(e.toId);
        if (fromId == null || toId == null || fromId === toId) continue;
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await db.insert(schema.edges).values({
          boardId: board.id,
          fromId,
          toId,
          label: e.label ?? "",
        });
      }
      await logActivity(
        ctx,
        board.id,
        "导入项目",
        `「${args.name}」（${idMap.size} 张卡）`,
      );
      ctx.invalidateQueries();
      return { id: board.id, nodeCount: idMap.size };
    },
  }),

  generateFromCard: defineAction({
    description:
      "从人物/镜头/参考图/提示词卡直接 AI 生成一张新图，结果自动落回画布成新卡并记入生成历史。",
    request: z.object({
      sourceNodeId: z.number().int(),
      instruction: z.string().trim().max(500).default(""),
      orientation: z
        .enum(["square", "landscape", "portrait"])
        .optional(),
      reference: referenceImageSchema.optional(),
      titleOverride: z.string().trim().max(80).optional(),
    }),
    response: z.object({ node: nodeOut, generationId: z.number(), referenceUsed: z.boolean() }),
    async handler(ctx, args) {
      const source = await getNodeRow(ctx, args.sourceNodeId);
      await enforceRateLimit(ctx, "generate", "generateFromCard", source.boardId);
      const { prompt, orientation, resultTitle, boardNodes } =
        await composeGeneration(
          ctx,
          source,
          args.instruction,
          args.orientation,
        );
      const instruction = args.instruction.trim();
      const db = ctx.db<typeof schema>();
      const ref = await referencePromptSuffix(ctx, args.reference, prompt);
      const finalPrompt = ref.prompt;
      const media = await ctx.tool.generate_media(finalPrompt.slice(0, 3000), {
        orientation,
      });
      // Land beside the source card, stepping down until the spot is free.
      const w = orientation === "landscape" ? 340 : 264;
      const h = orientation === "landscape" ? 260 : 330;
      const overlaps = (x: number, y: number) =>
        boardNodes.some(
          (n) =>
            n.kind !== "frame" &&
            x < n.x + n.w + 24 &&
            x + w + 24 > n.x &&
            y < n.y + n.h + 24 &&
            y + h + 24 > n.y,
        );
      // Nearest free spot around the source card (right first, then
      // spiralling out), so the result lands where the eye expects it.
      const candidates: { x: number; y: number; d: number }[] = [];
      for (let ring = 0; ring <= 8; ring++) {
        for (let i = -ring; i <= ring; i++) {
          for (let j = -ring; j <= ring; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
            const cx = source.x + source.w + 56 + i * (w + 48);
            const cy = source.y + j * (h + 40);
            candidates.push({
              x: cx,
              y: cy,
              d: Math.hypot(cx - source.x, cy - source.y),
            });
          }
        }
      }
      candidates.sort((a, b) => a.d - b.d);
      const spot =
        candidates.find((c) => !overlaps(c.x, c.y)) ??
        candidates[candidates.length - 1] ?? {
          x: source.x + source.w + 56,
          y: source.y,
        };
      const x = spot.x;
      const y = spot.y;
      const zTop = boardNodes.reduce((m, n) => Math.max(m, n.z), 0) + 1;
      const [result] = await db
        .insert(schema.nodes)
        .values({
          boardId: source.boardId,
          kind: "image",
          title: (args.titleOverride?.trim() || resultTitle).slice(0, 80),
          x: Math.round(x),
          y: Math.round(y),
          w,
          h,
          z: zTop,
          color: "violet",
          data: JSON.stringify({
            caption: `由「${source.title || "卡片"}」生成${instruction ? `：${instruction}` : ""}${ref.referenceUsed ? "（带参考图）" : ""}`,
            prompt: finalPrompt.slice(0, 3900),
            generatedFrom: String(source.id),
            ...(ref.referenceUsed ? { referenceUsed: "1", referenceDesc: ref.referenceDesc.slice(0, 900) } : {}),
          }),
          imageBlobKey: media.blobKey,
        })
        .returning();
      if (!result) throw new Error("生成好了但落卡失败，请在生成历史里放回画布。");
      await db.insert(schema.edges).values({
        boardId: source.boardId,
        fromId: source.id,
        toId: result.id,
        label: "生成结果",
      });
      const [gen] = await db
        .insert(schema.generations)
        .values({
          boardId: source.boardId,
          sourceNodeId: source.id,
          resultNodeId: result.id,
          instruction,
          prompt: finalPrompt.slice(0, 3000),
          orientation,
          imageBlobKey: media.blobKey,
        })
        .returning();
      await touchBoard(ctx, source.boardId);
      await logActivity(
        ctx,
        source.boardId,
        "AI 生成新图",
        `从「${source.title || "卡片"}」生成「${resultTitle}」`,
      );
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, result), generationId: gen?.id ?? 0, referenceUsed: ref.referenceUsed };
    },
  }),

  listGenerations: defineAction({
    description: "列出一张卡的 AI 生成历史（新到旧），可对比挑选。",
    request: z.object({ nodeId: z.number().int() }),
    response: z.object({
      generations: z.array(
        z.object({
          id: z.number(),
          instruction: z.string(),
          prompt: z.string(),
          orientation: z.string(),
          imageUrl: z.string().nullable(),
          resultNodeId: z.number().nullable(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.generations)
        .where(eq(schema.generations.sourceNodeId, args.nodeId))
        .orderBy(desc(schema.generations.createdAt), desc(schema.generations.id))
        .limit(60);
      return {
        generations: await Promise.all(
          rows.map(async (r) => ({
            id: r.id,
            instruction: r.instruction,
            prompt: r.prompt,
            orientation: r.orientation,
            imageUrl: await ctx.blobs.getUrl(r.imageBlobKey).catch(() => null),
            resultNodeId: r.resultNodeId,
            createdAt: r.createdAt.toISOString(),
          })),
        ),
      };
    },
  }),

  placeGeneration: defineAction({
    description: "把生成历史里的一张图重新放回画布成卡片。",
    request: z.object({
      generationId: z.number().int(),
      x: coordSchema,
      y: coordSchema,
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [gen] = await db
        .select()
        .from(schema.generations)
        .where(eq(schema.generations.id, args.generationId))
        .limit(1);
      if (!gen) throw new Error("这条生成记录不存在了。");
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, gen.boardId));
      const landscape = gen.orientation === "landscape";
      const [row] = await db
        .insert(schema.nodes)
        .values({
          boardId: gen.boardId,
          kind: "image",
          title: gen.instruction
            ? gen.instruction.slice(0, 32)
            : "生成图",
          x: Math.round(args.x),
          y: Math.round(args.y),
          w: landscape ? 340 : 264,
          h: landscape ? 260 : 330,
          z: siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1,
          color: "violet",
          data: JSON.stringify({
            caption: gen.instruction
              ? `生成历史：${gen.instruction}`
              : "生成历史",
            prompt: gen.prompt,
          }),
          imageBlobKey: gen.imageBlobKey,
        })
        .returning();
      if (!row) throw new Error("放回画布失败，请再试一次。");
      if (gen.sourceNodeId != null) {
        await db.insert(schema.edges).values({
          boardId: gen.boardId,
          fromId: gen.sourceNodeId,
          toId: row.id,
          label: "生成结果",
        });
      }
      await touchBoard(ctx, gen.boardId);
      await logActivity(ctx, gen.boardId, "生成图放回画布", `「${row.title}」`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),

  applyGeneration: defineAction({
    description: "把生成历史里的一张图设为某张卡的参考图。",
    request: z.object({
      generationId: z.number().int(),
      nodeId: z.number().int(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [gen] = await db
        .select()
        .from(schema.generations)
        .where(eq(schema.generations.id, args.generationId))
        .limit(1);
      if (!gen) throw new Error("这条生成记录不存在了。");
      const target = await getNodeRow(ctx, args.nodeId);
      await db
        .update(schema.nodes)
        .set({
          imageBlobKey: gen.imageBlobKey,
          thumbBlobKey: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.nodes.id, args.nodeId));
      await logActivity(ctx, target.boardId, "设为参考图", `生成图设到「${target.title || "未命名"}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteGeneration: defineAction({
    description: "删除一条生成历史记录（画布上的卡片不受影响）。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [gen] = await db.select().from(schema.generations).where(eq(schema.generations.id, args.id)).limit(1);
      await db.delete(schema.generations).where(eq(schema.generations.id, args.id));
      if (gen) await logActivity(ctx, gen.boardId, "删除生成记录", gen.instruction.slice(0, 40) || "生成图");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listTemplates: defineAction({
    description: "列出保存的卡片模板，可跨项目复用。",
    request: z.object({}),
    response: z.object({
      templates: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          kind: kindSchema,
          title: z.string(),
          imageUrl: z.string().nullable(),
          updatedAt: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.cardTemplates)
        .orderBy(desc(schema.cardTemplates.updatedAt), desc(schema.cardTemplates.id))
        .limit(100);
      return {
        templates: await Promise.all(
          rows.map(async (r) => ({
            id: r.id,
            name: r.name,
            kind: r.kind,
            title: r.title,
            imageUrl: r.thumbBlobKey
              ? await ctx.blobs.getUrl(r.thumbBlobKey).catch(() => null)
              : r.imageBlobKey
                ? await ctx.blobs.getUrl(r.imageBlobKey).catch(() => null)
                : null,
            updatedAt: r.updatedAt.toISOString(),
          })),
        ),
      };
    },
  }),

  saveTemplate: defineAction({
    description: "把一张卡存为模板，之后在任何项目里一键复用（含图片引用）。",
    request: z.object({
      nodeId: z.number().int(),
      name: z.string().trim().max(60).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      const [row] = await ctx
        .db<typeof schema>()
        .insert(schema.cardTemplates)
        .values({
          name: args.name || node.title || "未命名模板",
          kind: node.kind,
          title: node.title,
          w: node.w,
          h: node.h,
          color: node.color,
          data: node.data,
          imageBlobKey: node.imageBlobKey,
          thumbBlobKey: node.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("存为模板失败，请再试一次。");
      await logActivity(ctx, node.boardId, "存为模板", `「${row.name}」`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  applyTemplate: defineAction({
    description: "把卡片模板放到当前画布上成一张新卡。",
    request: z.object({
      templateId: z.number().int(),
      boardId: z.number().int(),
      x: coordSchema,
      y: coordSchema,
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [tpl] = await db
        .select()
        .from(schema.cardTemplates)
        .where(eq(schema.cardTemplates.id, args.templateId))
        .limit(1);
      if (!tpl) throw new Error("这个模板不存在了，可能已被删除。");
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const [row] = await db
        .insert(schema.nodes)
        .values({
          boardId: args.boardId,
          kind: tpl.kind,
          title: tpl.title,
          x: Math.round(args.x),
          y: Math.round(args.y),
          w: tpl.w,
          h: tpl.h,
          z:
            tpl.kind === "frame"
              ? 0
              : siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1,
          color: tpl.color,
          data: stripCardLockJson(tpl.data),
          imageBlobKey: tpl.imageBlobKey,
          thumbBlobKey: tpl.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("使用模板失败，请再试一次。");
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "使用模板", `「${tpl.name}」放上画布`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),

  deleteTemplate: defineAction({
    description: "删除一个卡片模板（已放上画布的卡不受影响）。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [tpl] = await db.select().from(schema.cardTemplates).where(eq(schema.cardTemplates.id, args.id)).limit(1);
      await db.delete(schema.cardTemplates).where(eq(schema.cardTemplates.id, args.id));
      await logActivity(ctx, null, "删除模板", `「${tpl?.name || "模板"}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createBoardFromTemplate: defineAction({
    description:
      "用项目模板新建项目：短剧项目 / IP 表情包 / 人物 IP，预置卡片结构与连线。",
    request: z.object({
      template: z.enum(["short-drama", "sticker-pack", "character-ip"]),
      name: z.string().trim().min(1).max(60),
    }),
    response: z.object({ id: z.number(), nodeCount: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [board] = await db
        .insert(schema.boards)
        .values({ name: args.name })
        .returning();
      if (!board) throw new Error("新建项目失败，请再试一次。");
      type Seed = {
        key: string;
        kind: z.infer<typeof kindSchema>;
        title: string;
        x: number;
        y: number;
        w: number;
        h: number;
        color: string;
        data?: Record<string, string>;
      };
      let seeds: Seed[] = [];
      let links: [string, string, string][] = [];
      if (args.template === "short-drama") {
        seeds = [
          { key: "frame-chars", kind: "frame", title: "人物资产", x: 0, y: 0, w: 660, h: 520, color: "blue", data: { note: "主角与配角定稿放这里" } },
          { key: "lead", kind: "character", title: "主角", x: 40, y: 70, w: 272, h: 392, color: "orange", data: { role: "主角" } },
          { key: "support", kind: "character", title: "配角", x: 348, y: 70, w: 272, h: 392, color: "rose", data: { role: "配角" } },
          { key: "style", kind: "prompt", title: "画面风格", x: 720, y: 0, w: 280, h: 250, color: "blue", data: { prompt: "", params: "16:9 · 5s" } },
          { key: "shot1", kind: "shot", title: "镜头 01", x: 720, y: 300, w: 288, h: 300, color: "lime", data: {} },
          { key: "shot2", kind: "shot", title: "镜头 02", x: 1060, y: 300, w: 288, h: 300, color: "lime", data: {} },
          { key: "shot3", kind: "shot", title: "镜头 03", x: 1400, y: 300, w: 288, h: 300, color: "lime", data: {} },
          { key: "note", kind: "note", title: "制作备注", x: 1060, y: 0, w: 280, h: 190, color: "sand", data: { text: "先定人物，再逐镜填场景、动作、运镜；镜头卡连人物后可一键出分镜图。" } },
        ];
        links = [
          ["lead", "shot1", "出场"],
          ["lead", "shot2", "出场"],
          ["support", "shot2", "出场"],
          ["style", "shot1", "提示词"],
        ];
      } else if (args.template === "sticker-pack") {
        const names = ["01 打招呼", "02 开心", "03 委屈", "04 睡觉", "05 拥抱", "06 无语", "07 生气", "08 惊讶", "09 得意"];
        seeds = [
          { key: "lead", kind: "character", title: "IP 主角", x: 0, y: 0, w: 272, h: 392, color: "orange", data: { role: "IP 主角", consistency: "生成新表情时在人物卡点「生成」，写表情动作，结果自动落成新卡。" } },
          { key: "frame-grid", kind: "frame", title: "表情包九宫格", x: 340, y: 0, w: 940, h: 1120, color: "violet", data: { note: "九个表情排这里，整组可单独导出 ZIP" } },
          ...names.map((title, i): Seed => ({
            key: `expr-${i}`,
            kind: "image",
            title,
            x: 380 + (i % 3) * 300,
            y: 70 + Math.floor(i / 3) * 350,
            w: 264,
            h: 320,
            color: "violet",
            data: { caption: `表情：${title.slice(3)}` },
          })),
          { key: "note", kind: "note", title: "表情包备注", x: 0, y: 440, w: 272, h: 190, color: "sand", data: { text: "定稿图放人物卡；每个表情生成后拖进九宫格框对号入座。" } },
        ];
        links = [["lead", "expr-0", "参考图"]];
      } else {
        seeds = [
          { key: "lead", kind: "character", title: "IP 主角", x: 0, y: 0, w: 272, h: 392, color: "orange", data: { role: "IP 主角" } },
          { key: "final", kind: "image", title: "定稿图", x: 330, y: 0, w: 264, h: 330, color: "violet", data: { caption: "最终定稿，生成时以人物卡提示词为准" } },
          { key: "turnaround", kind: "image", title: "三视图", x: 650, y: 0, w: 320, h: 330, color: "violet", data: { caption: "正 / 侧 / 背三视图" } },
          { key: "rules", kind: "note", title: "IP 规则", x: 0, y: 440, w: 272, h: 220, color: "sand", data: { text: "比例、标志物、禁用项写这里；改版先看这张。" } },
          { key: "prompt", kind: "prompt", title: "一致性提示词", x: 330, y: 380, w: 300, h: 250, color: "blue", data: {} },
          { key: "frame-expr", kind: "frame", title: "表情与动作", x: 700, y: 380, w: 640, h: 520, color: "lime", data: { note: "生成的新表情新动作收这里" } },
        ];
        links = [
          ["final", "lead", "定妆参考"],
          ["prompt", "lead", "提示词"],
        ];
      }
      const idByKey = new Map<string, number>();
      let z = 1;
      for (const seed of seeds) {
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: board.id,
            kind: seed.kind,
            title: seed.title,
            x: seed.x,
            y: seed.y,
            w: seed.w,
            h: seed.h,
            z: seed.kind === "frame" ? 0 : z++,
            color: seed.color,
            data: JSON.stringify(seed.data ?? {}),
          })
          .returning();
        if (row) idByKey.set(seed.key, row.id);
      }
      for (const [fromKey, toKey, label] of links) {
        const fromId = idByKey.get(fromKey);
        const toId = idByKey.get(toKey);
        if (fromId != null && toId != null) {
          await db.insert(schema.edges).values({
            boardId: board.id,
            fromId,
            toId,
            label,
          });
        }
      }
      await logActivity(ctx, board.id, "模板新建项目", `${idByKey.size} 张预置卡`);
      ctx.invalidateQueries();
      return { id: board.id, nodeCount: idByKey.size };
    },
  }),

  listLibrary: defineAction({
    description:
      "跨项目资产库：列出所有项目里的人物/参考图/提示词/镜头等资产，可按分类和关键词找，拖入或放入当前画布复用。",
    request: z.object({}),
    response: z.object({
      items: z.array(
        z.object({
          id: z.number(),
          boardId: z.number(),
          boardName: z.string(),
          kind: kindSchema,
          title: z.string(),
          category: z.string(),
          tags: z.string(),
          favorite: z.boolean(),
          imageUrl: z.string().nullable(),
          summary: z.string(),
          updatedAt: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const boardRows = await db.select().from(schema.boards);
      const boardName = new Map(boardRows.map((b) => [b.id, b.name]));
      const rows = await db
        .select()
        .from(schema.nodes)
        .orderBy(desc(schema.nodes.updatedAt), desc(schema.nodes.id))
        .limit(600);
      const kindCategory: Record<string, string> = {
        character: "人物",
        image: "参考图",
        prompt: "提示词",
        shot: "镜头",
        ipadapter: "适配器",
        instantid: "适配器",
        subject: "主体",
        audio: "音频",
        lottie: "Lottie 动画",
        ui: "UI 设计",
      };
      const items = [];
      for (const r of rows) {
        if (r.kind === "frame" || r.kind === "comment" || r.kind === "note" || r.kind === "shape" || r.kind === "text") {
          continue;
        }
        const d = parseData(r.data);
        const summary = [
          d.caption,
          d.appearance,
          d.scene,
          d.prompt,
          d.role,
          d.note,
          d.fileName,
        ]
          .map((v) => (v ?? "").trim())
          .filter(Boolean)
          .join(" · ")
          .slice(0, 160);
        items.push({
          id: r.id,
          boardId: r.boardId,
          boardName: boardName.get(r.boardId) ?? "项目",
          kind: r.kind,
          title: r.title,
          category: (d.category ?? "").trim() || kindCategory[r.kind] || "其他",
          tags: d.tags ?? "",
          favorite: d.favorite === "1",
          imageUrl: r.kind === "audio" || r.kind === "lottie"
            ? null
            : r.thumbBlobKey
              ? await ctx.blobs.getUrl(r.thumbBlobKey).catch(() => null)
              : r.imageBlobKey
                ? await ctx.blobs.getUrl(r.imageBlobKey).catch(() => null)
                : null,
          summary,
          updatedAt: r.updatedAt.toISOString(),
        });
      }
      return { items };
    },
  }),

  insertFromLibrary: defineAction({
    description:
      "把资产库里的一张卡复制到当前画布（图片引用同一份），原项目里的卡不受影响。",
    request: z.object({
      sourceNodeId: z.number().int(),
      boardId: z.number().int(),
      x: coordSchema,
      y: coordSchema,
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const src = await getNodeRow(ctx, args.sourceNodeId);
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const data = parseData(src.data);
      // Board-local references do not travel: frame/slot/cover ids and
      // shot sequence numbers belong to the source board.
      for (const key of [
        "firstFrameId",
        "lastFrameId",
        "slotFront",
        "slotSide",
        "slotBack",
        "slotExpressions",
        "coverNodeId",
        "seq",
        "pinned",
        "layerLocked",
        "refIds",
      ]) {
        delete data[key];
      }
      const [row] = await db
        .insert(schema.nodes)
        .values({
          boardId: args.boardId,
          kind: src.kind,
          title: src.title,
          x: Math.round(args.x),
          y: Math.round(args.y),
          w: src.w,
          h: src.h,
          z:
            src.kind === "frame"
              ? 0
              : siblings.reduce((m, s2) => Math.max(m, s2.z), 0) + 1,
          color: src.color,
          data: JSON.stringify(data),
          imageBlobKey: src.imageBlobKey,
          thumbBlobKey: src.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("放入画布失败，请再试一次。");
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "资产库放入", `「${src.title || "未命名"}」`);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),

  listBookmarks: defineAction({
    description: "列出这个项目保存的书签视角（常用区域一键跳回）。",
    request: z.object({ boardId: z.number().int() }),
    response: z.object({
      bookmarks: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          x: z.number(),
          y: z.number(),
          k: z.number(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId))
        .orderBy(asc(schema.viewBookmarks.id));
      return {
        bookmarks: rows.map((r) => ({
          id: r.id,
          name: r.name,
          x: r.x,
          y: r.y,
          k: r.k,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  createBookmark: defineAction({
    description: "把当前画布视角存为书签，之后一键跳回这块区域。",
    request: z.object({
      boardId: z.number().int(),
      name: z.string().trim().max(40).default(""),
      x: coordSchema,
      y: coordSchema,
      k: z.number().min(0.05).max(4),
    }),
    response: z.object({ id: z.number(), name: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ id: schema.viewBookmarks.id })
        .from(schema.viewBookmarks)
        .where(eq(schema.viewBookmarks.boardId, args.boardId));
      const name = args.name || `视角 ${existing.length + 1}`;
      const [row] = await db
        .insert(schema.viewBookmarks)
        .values({
          boardId: args.boardId,
          name,
          x: args.x,
          y: args.y,
          k: args.k,
        })
        .returning();
      if (!row) throw new Error("保存视角失败，请再试一次。");
      await logActivity(ctx, args.boardId, "保存书签视角", `「${row.name}」`);
      ctx.invalidateQueries();
      return { id: row.id, name: row.name };
    },
  }),

  deleteBookmark: defineAction({
    description: "删除一个书签视角。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [bm] = await db.select().from(schema.viewBookmarks).where(eq(schema.viewBookmarks.id, args.id)).limit(1);
      await db.delete(schema.viewBookmarks).where(eq(schema.viewBookmarks.id, args.id));
      if (bm) await logActivity(ctx, bm.boardId, "删除书签视角", `「${bm.name}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),


  generateVariant: defineAction({
    description:
      "同一张卡多版本生成：只生成一张候选图记入生成历史，不落卡，供九宫格挑选后再放回画布或设为参考图。",
    request: z.object({
      sourceNodeId: z.number().int(),
      instruction: z.string().trim().max(500).default(""),
      orientation: z
        .enum(["square", "landscape", "portrait"])
        .optional(),
      variantIndex: z.number().int().min(0).max(20).default(0),
      reference: referenceImageSchema.optional(),
    }),
    response: z.object({
      generationId: z.number(),
      imageUrl: z.string(),
      prompt: z.string(),
    }),
    async handler(ctx, args) {
      const source = await getNodeRow(ctx, args.sourceNodeId);
      await enforceRateLimit(ctx, "generate", "generateVariant", source.boardId);
      const composed = await composeGeneration(
        ctx,
        source,
        args.instruction,
        args.orientation,
      );
      const twists = [
        "slightly different pose and camera angle",
        "different expression, closer framing",
        "wider framing, more environment visible",
        "three-quarter view, dynamic pose",
        "gentle smile, head tilted",
        "side profile view",
        "looking back over the shoulder",
        "arms raised in a cheerful gesture",
        "sitting pose, relaxed mood",
      ];
      const twist = twists[args.variantIndex % twists.length] ?? twists[0];
      const basePrompt = `${composed.prompt}, variation ${args.variantIndex + 1}: ${twist}`;
      const ref = await referencePromptSuffix(ctx, args.reference, basePrompt);
      const prompt = ref.prompt;
      const media = await ctx.tool.generate_media(prompt.slice(0, 3000), {
        orientation: composed.orientation,
      });
      const [gen] = await ctx
        .db<typeof schema>()
        .insert(schema.generations)
        .values({
          boardId: source.boardId,
          sourceNodeId: source.id,
          resultNodeId: null,
          instruction: args.instruction.trim(),
          prompt,
          orientation: composed.orientation,
          imageBlobKey: media.blobKey,
        })
        .returning();
      await logActivity(
        ctx,
        source.boardId,
        "AI 多版本生成",
        `「${source.title || "卡片"}」第 ${args.variantIndex + 1} 版候选图`,
      );
      ctx.invalidateQueries();
      return {
        generationId: gen?.id ?? 0,
        imageUrl: media.url,
        prompt,
      };
    },
  }),

  aiAssist: defineAction({
    description:
      "AI 助手进画布：选中卡片改提示词、想台词、拆镜头或直接提问，结果返回草稿供用户写回卡片。",
    request: z.object({
      nodeId: z.number().int(),
      mode: z.enum(["rewrite-prompt", "dialogue", "split-shots", "ask"]),
      instruction: z.string().trim().max(500).default(""),
    }),
    response: z.object({
      text: z.string(),
      shots: z.array(
        z.object({
          title: z.string(),
          scene: z.string(),
          action: z.string(),
          camera: z.string(),
          dialogue: z.string(),
          duration: z.string(),
          shotSize: z.string(),
          angle: z.string(),
          lighting: z.string(),
          beats: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "ai", "aiAssist", node.boardId);
      const d = parseData(node.data);
      const db = ctx.db<typeof schema>();
      const boardEdges = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.boardId, node.boardId));
      const linkedIds = new Set<number>();
      for (const e of boardEdges) {
        if (e.fromId === node.id) linkedIds.add(e.toId);
        if (e.toId === node.id) linkedIds.add(e.fromId);
      }
      const linked =
        linkedIds.size > 0
          ? await db
              .select()
              .from(schema.nodes)
              .where(inArray(schema.nodes.id, [...linkedIds]))
          : [];
      const skipKeys = new Set([
        "locked", "favorite", "pinned", "coverNodeId", "tags",
        "slotFront", "slotSide", "slotBack", "slotExpressions",
        "firstFrameId", "lastFrameId", "generatedFrom", "annotations", "uiDesign", "layers", "layerOrder",
      ]);
      const fieldLines = Object.entries(d)
        .filter(([k, v]) => v.trim() && !skipKeys.has(k))
        .map(([k, v]) => `- ${k}：${v.slice(0, 600)}`);
      const context = [
        `卡片类型：${KIND_LABELS[node.kind] ?? node.kind}`,
        `卡片名称：${node.title || "未命名"}`,
        ...(fieldLines.length > 0 ? ["卡片内容：", ...fieldLines] : ["卡片内容：（还空着）"]),
        ...(linked.length > 0
          ? [
              "连线关联的卡片：",
              ...linked.map((n) => {
                const ld = parseData(n.data);
                const bits = [
                  ld.prompt, ld.appearance, ld.scene, ld.action, ld.text,
                ]
                  .map((v) => (v ?? "").trim())
                  .filter(Boolean)
                  .join("；")
                  .slice(0, 300);
                return `- ${KIND_LABELS[n.kind] ?? n.kind}「${n.title || "未命名"}」${bits ? `：${bits}` : ""}`;
              }),
            ]
          : []),
      ].join("\n");
      const modeGuide: Record<typeof args.mode, string> = {
        "rewrite-prompt":
          node.kind === "note" || node.kind === "comment"
            ? "把这张卡的文字改写得更清楚、更具体，保留原意和语气。text 只放改写后的正文，不要解释。shots 返回空数组。"
            : "改写并优化这张卡的生成提示词：人物/镜头/参考图/提示词卡输出一段连贯的英文提示词（保留原设定，补齐构图、光线、质感与一致性约束，结尾带 no text, no watermark）；如果原内容是中文场景描述，先理解再用英文写。text 只放提示词正文，不要解释。shots 返回空数组。",
        dialogue:
          node.kind === "shot"
            ? "为这一镜想台词：贴合场景、动作和出场人物性格，口语化、有记忆点，一到三句。text 格式为「人物名：台词」逐行；没有明确人物就只写台词。不要解释。shots 返回空数组。"
            : "为这个人物想标志性台词：贴合气质与性格，给 3 句不同情绪的口头禅式台词，逐行写。不要解释。shots 返回空数组。",
        "split-shots":
          "把这张卡的内容拆成 3-6 个连续镜头（分镜）：shots 逐个填写 title（镜头名）、scene（场景）、action（动作与表演）、camera（运镜，一镜一个运动，固定机位也要明说）、dialogue（台词，可空，长度要能在时长内说完）、duration（如 5 秒）、shotSize（远景/全景/中景/近景/特写/大特写之一）、angle（机位角度：平视/俯拍/仰拍/过肩/主观视角/鸟瞰之一）、lighting（光线：时间、光源、软硬，如黄昏侧光暖色）、beats（节拍：按秒分段，如 0-2s 推门，2-5s 回头）。相邻镜头运动方向不要无故翻转。text 用一句话概括拆分思路。",
        ask: "结合卡片上下文，直接回答用户的问题，给可执行的建议，不要空话。text 放回答。shots 返回空数组。",
      };
      if (args.mode === "ask" && !args.instruction) {
        throw new Error("先写下想问 AI 的问题。");
      }
      const result = await ctx.inference.complete(
        [
          "你是 AI 视频生成工作台里的助手，正在帮用户打磨画布上的一张卡片。",
          "",
          context,
          "",
          `任务：${modeGuide[args.mode]}`,
          ...(args.instruction
            ? [`用户补充要求：${args.instruction}`]
            : []),
        ].join("\n"),
        {
          schema: z.object({
            text: z.string(),
            shots: z
              .array(
                z.object({
                  title: z.string(),
                  scene: z.string(),
                  action: z.string(),
                  camera: z.string(),
                  dialogue: z.string(),
                  duration: z.string(),
                  shotSize: z.string(),
                  angle: z.string(),
                  lighting: z.string(),
                  beats: z.string(),
                }),
              )
              .max(8),
          }),
          timeout_secs: 120,
        },
      );
      const modeLabel: Record<typeof args.mode, string> = {
        "rewrite-prompt": "AI 改提示词",
        dialogue: "AI 想台词",
        "split-shots": "AI 拆镜头",
        ask: "AI 问答",
      };
      await logActivity(
        ctx,
        node.boardId,
        modeLabel[args.mode],
        `「${node.title || "未命名"}」${args.instruction ? `：${args.instruction.slice(0, 60)}` : ""}`,
      );
      return result;
    },
  }),

  createProjectFromStory: defineAction({
    description:
      "一句话建项目：输入剧情梗概，AI 自动生成人物卡和分镜镜头卡并排好、连好线，新建一个项目。",
    request: z.object({
      story: z.string().trim().min(4).max(2000),
      name: z.string().trim().max(60).default(""),
    }),
    response: z.object({
      id: z.number(),
      name: z.string(),
      nodeCount: z.number(),
    }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "createProjectFromStory", null);
      const plan = await ctx.inference.complete(
        [
          "你是 AI 短剧/视频生成的策划。根据下面的剧情梗概，拆出一套可直接开工的人物资产与分镜：",
          "- name：项目名，简短有记忆点（不超过 12 个字）。",
          "- characters：1-5 个主要人物。name 人物名，role 定位，appearance 外貌（中文，具体到发型、脸型、标志物），outfit 服装，vibe 气质性格，style 画面风格，prompt 英文人物一致性提示词（只写人物本身，结尾带 consistent character design, same face, same outfit），negative 英文负面提示词。",
          "- shots：4-10 个镜头，按剧情顺序。title 如「镜头 01 · 雨夜相遇」，scene 场景，action 动作与表演，camera 运镜（一镜一个运动），dialogue 台词（可空，时长内说得完），sound 音效/配乐，duration 如「5 秒」，shotSize 从远景/全景/中景/近景/特写/大特写里选，angle 机位角度（平视/俯拍/仰拍/过肩/主观视角/鸟瞰），lighting 光线（时间、光源、软硬），beats 节拍（按秒分段），characters 出场人物名数组（必须和 characters 里的 name 完全一致）。",
          "所有人物与镜头都要贴合梗概，不要编造梗概之外的重大剧情。",
          "",
          `剧情梗概：${args.story}`,
        ].join("\n"),
        {
          schema: z.object({
            name: z.string().min(1),
            characters: z
              .array(
                z.object({
                  name: z.string().min(1),
                  role: z.string(),
                  appearance: z.string(),
                  outfit: z.string(),
                  vibe: z.string(),
                  style: z.string(),
                  prompt: z.string(),
                  negative: z.string(),
                }),
              )
              .min(1)
              .max(6),
            shots: z
              .array(
                z.object({
                  title: z.string().min(1),
                  scene: z.string(),
                  action: z.string(),
                  camera: z.string(),
                  dialogue: z.string(),
                  sound: z.string(),
                  duration: z.string(),
                  shotSize: z.string(),
                  angle: z.string(),
                  lighting: z.string(),
                  beats: z.string(),
                  characters: z.array(z.string()).max(6),
                }),
              )
              .min(1)
              .max(12),
          }),
          timeout_secs: 180,
        },
      );
      const db = ctx.db<typeof schema>();
      const boardName = (args.name || plan.name || "AI 新项目").slice(0, 60);
      const [board] = await db
        .insert(schema.boards)
        .values({ name: boardName })
        .returning();
      if (!board) throw new Error("建项目失败，请再试一次。");
      const colors = ["orange", "rose", "blue", "lime", "violet", "sand"];
      const charIdByName = new Map<string, number>();
      let zTop = 1;
      for (let i = 0; i < plan.characters.length; i++) {
        const c = plan.characters[i];
        if (!c) continue;
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: board.id,
            kind: "character",
            title: c.name.slice(0, 80),
            x: 0,
            y: i * 440,
            w: 272,
            h: 392,
            z: zTop++,
            color: colors[i % colors.length] ?? "orange",
            data: JSON.stringify({
              role: c.role,
              appearance: c.appearance,
              outfit: c.outfit,
              vibe: c.vibe,
              style: c.style,
              prompt: c.prompt,
              negative: c.negative,
            }),
          })
          .returning();
        if (row) charIdByName.set(c.name, row.id);
      }
      const shotIds: number[] = [];
      for (let i = 0; i < plan.shots.length; i++) {
        const shot = plan.shots[i];
        if (!shot) continue;
        const col = i % 3;
        const rowIdx = Math.floor(i / 3);
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: board.id,
            kind: "shot",
            title: shot.title.slice(0, 80),
            x: 420 + col * 336,
            y: rowIdx * 348,
            w: 288,
            h: 300,
            z: zTop++,
            color: "lime",
            data: JSON.stringify({
              seq: String(i + 1),
              shotSize: shot.shotSize,
              scene: shot.scene,
              action: shot.action,
              camera: shot.camera,
              dialogue: shot.dialogue,
              sound: shot.sound,
              duration: shot.duration,
              angle: shot.angle,
              lighting: shot.lighting,
              beats: shot.beats,
            }),
          })
          .returning();
        if (!row) continue;
        shotIds.push(row.id);
        for (const charName of shot.characters) {
          const charId = charIdByName.get(charName);
          if (charId != null) {
            await db.insert(schema.edges).values({
              boardId: board.id,
              fromId: charId,
              toId: row.id,
              label: "出场",
            });
          }
        }
      }
      await db.insert(schema.nodes).values({
        boardId: board.id,
        kind: "note",
        title: "剧情梗概",
        x: 0,
        y: plan.characters.length * 440,
        w: 272,
        h: 220,
        z: zTop++,
        color: "sand",
        data: JSON.stringify({
          text: `${args.story}\n\n（AI 按梗概拆的人物与分镜，逐张检查改好后，人物卡补定妆图、镜头卡点「出图」。）`,
        }),
      });
      const nodeCount = charIdByName.size + shotIds.length + 1;
      await logActivity(
        ctx,
        board.id,
        "一句话建项目",
        `「${boardName}」${plan.characters.length} 个人物、${shotIds.length} 个镜头`,
      );
      ctx.invalidateQueries();
      return { id: board.id, name: boardName, nodeCount };
    },
  }),

  listTrash: defineAction({
    description: "列出回收站里的已删除卡片与项目，新到旧，可恢复或彻底删除。",
    request: z.object({}),
    response: z.object({ items: z.array(trashOut) }),
    async handler(ctx) {
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.trashItems)
        .orderBy(desc(schema.trashItems.createdAt), desc(schema.trashItems.id))
        .limit(100);
      return {
        items: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          title: r.title,
          boardName: r.boardName,
          nodeCount: r.nodeCount,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  restoreTrash: defineAction({
    description:
      "从回收站恢复卡片或整个项目：图片与连线一起回来，卡片回到原项目（原项目不在了就新建一个）。",
    request: z.object({ id: z.number().int() }),
    response: z.object({
      boardId: z.number(),
      nodeCount: z.number(),
      kind: z.enum(["nodes", "board"]),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [item] = await db
        .select()
        .from(schema.trashItems)
        .where(eq(schema.trashItems.id, args.id))
        .limit(1);
      if (!item) throw new Error("回收站里没有这一项了。");
      let payload: BoardPayload & { name?: string };
      try {
        const parsed: unknown = JSON.parse(item.payload);
        payload = z
          .object({
            name: z.string().max(60).optional(),
            nodes: z.array(fullNodeSchema).max(500),
            edges: z.array(fullEdgeSchema).max(1000),
          })
          .parse(parsed);
      } catch {
        throw new Error("这一项的数据损坏，无法恢复。");
      }
      let targetBoardId: number;
      if (item.kind === "board") {
        const [board] = await db
          .insert(schema.boards)
          .values({
            name: (payload.name || item.title || "恢复的项目").slice(0, 60),
          })
          .returning();
        if (!board) throw new Error("恢复失败，请再试一次。");
        targetBoardId = board.id;
        if (item.boardId != null) {
          // Reattach the versions / generation history / bookmarks that
          // were kept with the deleted board.
          await db.batch([
            db
              .update(schema.snapshots)
              .set({ boardId: targetBoardId })
              .where(eq(schema.snapshots.boardId, item.boardId)),
            db
              .update(schema.generations)
              .set({ boardId: targetBoardId })
              .where(eq(schema.generations.boardId, item.boardId)),
            db
              .update(schema.viewBookmarks)
              .set({ boardId: targetBoardId })
              .where(eq(schema.viewBookmarks.boardId, item.boardId)),
          ]);
        }
      } else {
        const existing =
          item.boardId != null
            ? await db
                .select({ id: schema.boards.id })
                .from(schema.boards)
                .where(eq(schema.boards.id, item.boardId))
                .limit(1)
            : [];
        if (existing[0]) {
          targetBoardId = existing[0].id;
        } else {
          const [board] = await db
            .insert(schema.boards)
            .values({
              name: `${item.boardName || "回收站"}（恢复）`.slice(0, 60),
            })
            .returning();
          if (!board) throw new Error("恢复失败，请再试一次。");
          targetBoardId = board.id;
        }
      }
      const siblings = await db
        .select({ id: schema.nodes.id, z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, targetBoardId));
      const existingIds = new Set(siblings.map((n) => n.id));
      let zTop = siblings.reduce((m, n) => Math.max(m, n.z), 0);
      const idMap = new Map<number, number>();
      for (const n of payload.nodes) {
        zTop += 1;
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: targetBoardId,
            kind: n.kind,
            title: n.title,
            x: n.x,
            y: n.y,
            w: n.w,
            h: n.h,
            z: n.kind === "frame" ? Math.min(n.z, 1) : zTop,
            color: n.color,
            data: JSON.stringify(n.data),
            imageBlobKey: n.imageBlobKey,
            thumbBlobKey: n.thumbBlobKey ?? null,
          })
          .returning();
        if (row) idMap.set(n.id, row.id);
      }
      const seen = new Set<string>();
      for (const e of payload.edges) {
        const fromId =
          idMap.get(e.fromId) ??
          (existingIds.has(e.fromId) ? e.fromId : null);
        const toId =
          idMap.get(e.toId) ?? (existingIds.has(e.toId) ? e.toId : null);
        if (fromId == null || toId == null || fromId === toId) continue;
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await db.insert(schema.edges).values({
          boardId: targetBoardId,
          fromId,
          toId,
          label: e.label ?? "",
        });
      }
      await db
        .delete(schema.trashItems)
        .where(eq(schema.trashItems.id, item.id));
      await touchBoard(ctx, targetBoardId);
      await logActivity(
        ctx,
        targetBoardId,
        "回收站恢复",
        item.kind === "board"
          ? `项目「${item.title}」（${idMap.size} 张卡）`
          : `「${item.title}」`,
      );
      ctx.invalidateQueries();
      return {
        boardId: targetBoardId,
        nodeCount: idMap.size,
        kind: item.kind,
      };
    },
  }),

  purgeTrash: defineAction({
    description: "彻底删除回收站里的一项，图片一并清理，无法再恢复。",
    request: z.object({ id: z.number().int() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const [item] = await ctx
        .db<typeof schema>()
        .select({ title: schema.trashItems.title })
        .from(schema.trashItems)
        .where(eq(schema.trashItems.id, args.id))
        .limit(1);
      await purgeTrashInternal(ctx, args.id);
      await logActivity(
        ctx,
        null,
        "彻底删除",
        `回收站「${item?.title ?? ""}」`,
      );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  emptyTrash: defineAction({
    description: "清空回收站，全部彻底删除，无法再恢复。",
    request: z.object({}),
    response: z.object({ purged: z.number() }),
    async handler(ctx) {
      const rows = await ctx
        .db<typeof schema>()
        .select({ id: schema.trashItems.id })
        .from(schema.trashItems);
      let purged = 0;
      for (const r of rows) {
        if (await purgeTrashInternal(ctx, r.id)) purged += 1;
      }
      if (purged > 0) {
        await logActivity(ctx, null, "清空回收站", `彻底删除 ${purged} 项`);
      }
      ctx.invalidateQueries();
      return { purged };
    },
  }),

  listActivity: defineAction({
    description: "列出操作记录（谁改了什么），可只看当前项目或全部，新到旧。",
    request: z.object({
      boardId: z.number().int().nullable().default(null),
    }),
    response: z.object({ entries: z.array(activityOut) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows =
        args.boardId != null
          ? await db
              .select()
              .from(schema.activityLog)
              .where(eq(schema.activityLog.boardId, args.boardId))
              .orderBy(
                desc(schema.activityLog.createdAt),
                desc(schema.activityLog.id),
              )
              .limit(120)
          : await db
              .select()
              .from(schema.activityLog)
              .orderBy(
                desc(schema.activityLog.createdAt),
                desc(schema.activityLog.id),
              )
              .limit(120);
      return {
        entries: rows.map((r) => ({
          id: r.id,
          boardId: r.boardId,
          boardName: r.boardName,
          action: r.action,
          detail: r.detail,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  logClientActivity: defineAction({
    description:
      "把客户端发生的操作（导出、自动备份、批量生成等）记入操作记录。",
    request: z.object({
      boardId: z.number().int().nullable().default(null),
      action: z.string().trim().min(1).max(40),
      detail: z.string().trim().max(200).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await logActivity(ctx, args.boardId, args.action, args.detail);
      return { ok: true };
    },
  }),

  expandPrompt: defineAction({
    description:
      "把人物卡的中文设定扩写成可直接用于视频/图像生成的英文提示词与负面提示词，返回草稿供用户修改。",
    request: z.object({
      name: z.string().max(80).default(""),
      appearance: z.string().max(1000).default(""),
      outfit: z.string().max(1000).default(""),
      vibe: z.string().max(1000).default(""),
      style: z.string().max(200).default(""),
    }),
    response: z.object({ prompt: z.string(), negative: z.string() }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "expandPrompt", null);
      const parts = [
        args.name && `人物名：${args.name}`,
        args.appearance && `外貌：${args.appearance}`,
        args.outfit && `服装与标志物：${args.outfit}`,
        args.vibe && `气质与性格：${args.vibe}`,
        args.style && `画面风格：${args.style}`,
      ].filter(Boolean);
      if (parts.length === 0) {
        throw new Error("先在人物卡里写一点外貌或服装，再让我扩写提示词。");
      }
      const result = await ctx.inference.complete(
        [
          "你是 AI 视频生成的人物资产提示词专家。根据下面的人物设定，写一段英文人物一致性提示词（character consistency prompt），供文生视频/图生视频工具复用：",
          "- prompt：一段连贯的英文描述，依次包含年龄感与体型、发型发色、面部特征、服装与标志物、气质；只写人物本身，不写具体场景和动作；结尾加上 consistent character design, same face, same outfit 之类的一致性约束。不要出现人物姓名。",
          "- negative：英文负面提示词，逗号分隔，覆盖变形的手、额外手指、面部扭曲、换装、换发型、水印、文字等常见问题。",
          "",
          ...parts,
        ].join("\n"),
        {
          schema: z.object({
            prompt: z.string().min(1),
            negative: z.string().min(1),
          }),
        },
      );
      return result;
    },
  }),


  getSyncStatus: defineAction({
    description: "查询项目同步状态：服务端更新时间、卡片数，供客户端显示已同步/冲突提示。",
    request: z.object({ boardId: z.number().int() }),
    response: z.object({
      boardId: z.number(),
      updatedAt: z.string(),
      nodeCount: z.number(),
      serverTime: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [board] = await db.select().from(schema.boards).where(eq(schema.boards.id, args.boardId)).limit(1);
      if (!board) throw new Error("这个项目不存在了。");
      const rows = await db.select({ id: schema.nodes.id, updatedAt: schema.nodes.updatedAt }).from(schema.nodes).where(eq(schema.nodes.boardId, args.boardId));
      const newest = rows.reduce((m, r) => Math.max(m, r.updatedAt.getTime()), board.updatedAt.getTime());
      return {
        boardId: board.id,
        updatedAt: new Date(newest).toISOString(),
        nodeCount: rows.length,
        serverTime: new Date().toISOString(),
      };
    },
  }),

  reportOps: defineAction({
    description: "客户端上报一条错误/慢操作记录到运行状态日志（不含卡片内容）。",
    request: z.object({
      kind: z.enum(["error", "slow"]),
      action: z.string().trim().min(1).max(40),
      message: z.string().max(200).default(""),
      durationMs: z.number().min(0).max(600_000).default(0),
      boardId: z.number().int().nullable().default(null),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await recordOps(ctx, args.kind, "", args.action, args.boardId, args.message, args.durationMs);
      return { ok: true };
    },
  }),

  listOps: defineAction({
    description: "列出运行状态：限流、保存冲突、错误与慢操作记录（新到旧）。",
    request: z.object({ limit: z.number().int().min(1).max(200).default(80) }),
    response: z.object({
      entries: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          bucket: z.string(),
          action: z.string(),
          detail: z.string(),
          durationMs: z.number(),
          createdAt: z.string(),
        }),
      ),
      counts: z.object({
        rateRejected: z.number(),
        conflicts: z.number(),
        errors: z.number(),
        slow: z.number(),
        generateLastHour: z.number(),
        aiLastHour: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.opsLog)
        .orderBy(desc(schema.opsLog.id))
        .limit(1000);
      const hourAgo = Date.now() - 3_600_000;
      const visible = rows.filter((r) => r.kind !== "rate");
      return {
        entries: visible.slice(0, args.limit).map((r) => ({
          id: r.id,
          kind: r.kind,
          bucket: r.bucket,
          action: r.action,
          detail: r.detail,
          durationMs: r.durationMs,
          createdAt: r.createdAt.toISOString(),
        })),
        counts: {
          rateRejected: rows.filter((r) => r.kind === "rate-rejected").length,
          conflicts: rows.filter((r) => r.kind === "conflict").length,
          errors: rows.filter((r) => r.kind === "error").length,
          slow: rows.filter((r) => r.kind === "slow").length,
          generateLastHour: rows.filter(
            (r) => r.kind === "rate" && r.bucket === "generate" && r.createdAt.getTime() > hourAgo,
          ).length,
          aiLastHour: rows.filter(
            (r) => r.kind === "rate" && r.bucket === "ai" && r.createdAt.getTime() > hourAgo,
          ).length,
        },
      };
    },
  }),

  getHealth: defineAction({
    description: "健康检查：数据库可达、项目/卡片计数、服务端时间。",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      boards: z.number(),
      nodes: z.number(),
      serverTime: z.string(),
    }),
    async handler(ctx): Promise<{ ok: true; boards: number; nodes: number; serverTime: string }> {
      const db = ctx.db<typeof schema>();
      const boardRows = await db.select({ id: schema.boards.id }).from(schema.boards);
      const nodeRows = await db.select({ id: schema.nodes.id }).from(schema.nodes);
      return {
        ok: true,
        boards: boardRows.length,
        nodes: nodeRows.length,
        serverTime: new Date().toISOString(),
      };
    },
  }),

  generateUiDesign: defineAction({
    description:
      "AI 一句话生成 UI 界面设计稿（默认 iOS 规范 + 去 AI 味：大标题/语义色/安全区/标签栏/字阶，禁紫蓝渐变、emoji 图标、三等分功能卡和虚荣指标，参考 Apple 健康/微信/支付宝/Linear 的真实布局；手机/平板/桌面尺寸、主题令牌），返回 design JSON 供客户端落成 UI 设计卡。",
    request: z.object({
      instruction: z.string().trim().min(2).max(1000),
      preset: z.enum(["phone", "phone-sm", "tablet", "desktop", "desktop-sm", "square"]).default("phone"),
      theme: z.enum(["ios-light", "ios-dark", "dark", "light", "indigo", "mint"]).default("ios-light"),
    }),
    response: z.object({ title: z.string(), designJson: z.string(), elementCount: z.number() }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "generateUiDesign", null);
      const frame: UiFrame = UI_FRAMES[args.preset] ?? { preset: "phone", w: 390, h: 844 };
      const plan = await ctx.inference.complete(uiDesignPrompt(args.instruction, frame, null), {
        schema: uiPlanSchema,
        timeout_secs: 180,
      });
      const design = buildUiDesign(plan, frame, args.theme);
      return { title: design.name, designJson: JSON.stringify(design), elementCount: design.elements.length };
    },
  }),

  reviseUiDesign: defineAction({
    description:
      "AI 改稿：按一句话要求修改选中 UI 设计卡的界面（保留未提及部分），返回新 design JSON 供客户端写回卡片。",
    request: z.object({
      nodeId: z.number().int(),
      instruction: z.string().trim().min(2).max(1000),
    }),
    response: z.object({ title: z.string(), designJson: z.string(), elementCount: z.number() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      if (node.kind !== "ui") throw new Error("这张卡不是 UI 设计卡。");
      await enforceRateLimit(ctx, "ai", "reviseUiDesign", node.boardId);
      const current = parseData(node.data).uiDesign ?? "";
      const frame = uiFrameOf(current);
      const plan = await ctx.inference.complete(
        uiDesignPrompt(args.instruction, frame, current.slice(0, 24000)),
        { schema: uiPlanSchema, timeout_secs: 180 },
      );
      const design = buildUiDesign(plan, frame, uiThemeKeyOf(current), uiThemeOf(current));
      await logActivity(ctx, node.boardId, "AI 改 UI 设计", `「${node.title || design.name}」：${args.instruction.slice(0, 80)}`);
      return { title: design.name, designJson: JSON.stringify(design), elementCount: design.elements.length };
    },
  }),

  critiqueUiDesign: defineAction({
    description:
      "AI 品评 UI 设计卡：按 iOS HIG（层级/安全区/字阶/对比度/点击区）+ 去 AI 味（紫蓝配色/emoji 图标/三等分卡/虚荣指标/徽章堆砌）给出 3-6 条可执行建议（不直接改稿）。",
    request: z.object({ nodeId: z.number().int() }),
    response: z.object({
      summary: z.string(),
      findings: z.array(z.object({
        severity: z.enum(["high", "medium", "low"]),
        title: z.string(),
        detail: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      if (node.kind !== "ui") throw new Error("这张卡不是 UI 设计卡。");
      await enforceRateLimit(ctx, "ai", "critiqueUiDesign", node.boardId);
      const current = (parseData(node.data).uiDesign ?? "").slice(0, 24000);
      const result = await ctx.inference.complete(
        [
          "你是资深 iOS UI 设计评审，按 Apple 人机界面规范（HIG）+ 去 AI 味（anti-slop）评审下面这份界面设计稿（JSON：画板尺寸、主题令牌、元素列表，坐标为画板内像素）：",
          "1 目标与信息层级（首屏能否看出这是什么、主 CTA 是否唯一最重）；2 安全区与布局（顶部 59/底部 34 安全区、16 边距、8pt 网格、标签栏≤5 个）；3 语义色与对比度（正文≥4.5:1，大字或粗体≥3:1，不只靠颜色表状态）；4 iOS 字阶（34/28/22/20/17/16/15/13/12/11，最小 11）；5 组件规范（行高≥44、按钮高 50 圆角 14、搜索栏高 44 圆角 10、分组卡圆角 12、分割线缩进）；6 状态完备性（空/加载/错误/禁用）；7 可访问性（点击区≥44×44）。",
          "8 去 AI 味：靛蓝/紫色主色或渐变感配色、emoji 当图标、三等分等宽等高功能卡、虚荣指标（99.9%/10x/50k+）和空话（赋能/一站式/行业领先）、全大写眉题、同一指标重复出现、徽章/标签堆砌、全居中排版、全屏大圆角——命中就指出，并给真实大厂的替代做法（Apple 健康/微信/支付宝/Linear 的布局密度与层级）。",
          "给 summary 一句话总评，findings 3-6 条覆盖不同维度：severity 为 high/medium/low，title 简短，detail 指出具体元素和可直接执行的最小修复（改哪个值到多少）。不要泛泛而谈，不要编造稿里没有的元素。",
          "",
          `设计稿：${current}`,
        ].join("\n"),
        {
          schema: z.object({
            summary: z.string().min(1),
            findings: z.array(z.object({
              severity: z.enum(["high", "medium", "low"]),
              title: z.string().min(1),
              detail: z.string().min(1),
            })).min(1).max(8),
          }),
          timeout_secs: 120,
        },
      );
      await logActivity(ctx, node.boardId, "AI 品评 UI 设计", `「${node.title || "UI 设计"}」${result.findings.length} 条建议`);
      return result;
    },
  }),

  sendToChat: defineAction({
    description:
      "画布「与 AI 对话」输入框发送：选中的图片作为引用和用户的话一起发到主对话，Muse 在对话里收到卡片名和原图位置直接改图，改好的新图放回画布新卡；没引用图片时就是一句普通对话。",
    request: z.object({
      boardId: z.number().int(),
      nodeIds: z.array(z.number().int()).max(12).default([]),
      // One selected non-picture card referenced as context.
      contextNodeId: z.number().int().nullable().default(null),
      instruction: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ ok: z.literal(true), count: z.number(), titles: z.array(z.string()) }),
    async handler(ctx, args): Promise<{ ok: true; count: number; titles: string[] }> {
      await enforceRateLimit(ctx, "ai", "sendToChat", args.boardId);
      const db = ctx.db<typeof schema>();
      const rows =
        args.nodeIds.length > 0
          ? await db
              .select()
              .from(schema.nodes)
              .where(inArray(schema.nodes.id, args.nodeIds))
          : [];
      // Keep the user's selection order; only cards that actually
      // carry a picture can be sent (audio cards store audio in the
      // same blob column, so they are excluded).
      const byId = new Map(rows.map((r) => [r.id, r]));
      const picked = args.nodeIds
        .map((id) => byId.get(id))
        .filter(
          (r): r is NodeRow =>
            r != null && r.boardId === args.boardId && !!r.imageBlobKey && r.kind !== "audio",
        );
      if (args.nodeIds.length > 0 && picked.length === 0) {
        throw new Error("引用的卡还没有图片，先上传或生成一张再发送。");
      }
      if (picked.length === 0 && !args.instruction) {
        throw new Error("先写一句想说什么，再发送。");
      }
      const boardName = (await boardNameOf(ctx, args.boardId)) || "未命名项目";
      // A referenced non-picture card (character / shot / note…)
      // travels as context: identity + its written fields.
      let contextLines: string[] = [];
      if (args.contextNodeId != null) {
        const [row] = await db
          .select()
          .from(schema.nodes)
          .where(eq(schema.nodes.id, args.contextNodeId));
        if (row && row.boardId === args.boardId) {
          const data = parseData(row.data);
          const fields = [
            data.prompt,
            data.appearance,
            data.text,
            data.scene,
            data.action,
            data.dialogue,
            data.lines,
          ]
            .filter(Boolean)
            .join(" / ")
            .slice(0, 600);
          contextLines = [
            `引用的卡片：「${row.title || KIND_LABELS[row.kind] || "未命名卡片"}」（${KIND_LABELS[row.kind] ?? row.kind}卡，nodeId=${row.id}，位置 x=${Math.round(row.x)} y=${Math.round(row.y)}）`,
            fields ? `卡片文字：${fields}` : "",
          ].filter(Boolean);
        }
      }
      const titles = picked.map(
        (r) => r.title || KIND_LABELS[r.kind] || "未命名卡片",
      );
      const cardLines = picked.map((r, i) => {
        const data = parseData(r.data);
        const extra = [data.prompt, data.appearance, data.text]
          .filter(Boolean)
          .join(" / ")
          .slice(0, 300);
        return [
          `${i + 1}. 「${titles[i]}」（${KIND_LABELS[r.kind] ?? r.kind}卡，nodeId=${r.id}，位置 x=${Math.round(r.x)} y=${Math.round(r.y)}，尺寸 ${Math.round(r.w)}x${Math.round(r.h)}）`,
          `   原图 imageBlobKey=${r.imageBlobKey}`,
          extra ? `   卡片文字：${extra}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      });
      const message =
        picked.length === 0
          ? [
              `[画布对话] 用户在「无限画布工作台」（Space slug: wu-xian-hua-bu-gong-zuo-tai）的项目「${boardName}」（boardId=${args.boardId}）里打开「与 AI 对话」输入框${contextLines.length > 0 ? "，引用了下面这张卡" : "（没有引用图片）"}，发来一句话：`,
              "",
              ...contextLines,
              ...(contextLines.length > 0 ? [""] : []),
              args.instruction,
              "",
              "请在主对话里直接回复/处理。如果涉及这个画布项目（建卡、改卡、整理资产），用该 Space 的 artifact 动作操作（slug 同上，boardId 见上），做完告诉用户结果；不要让用户再重复一遍。",
            ].join("\n")
          : [
        `[画布发图] 用户在「无限画布工作台」（Space slug: wu-xian-hua-bu-gong-zuo-tai）的项目「${boardName}」（boardId=${args.boardId}）里选中了 ${picked.length} 张图，图片作为引用出现在「与 AI 对话」输入框里，用户打字后一起发送。这是用户主动把图发进主对话让你改图，不用再下载上传，也不要再问用户要不要发送。`,
        "",
        "选中的卡片：",
        ...cardLines,
        "",
        args.instruction
          ? `用户随图写的要求：${args.instruction}`
          : "用户没有随图写要求，会在对话里接着打字说想怎么改。",
        "",
        "请这样处理：",
        "1. 先在主对话里简短回复用户，确认收到哪几张图（带卡片名），让用户知道图已经到了对话里。" +
          (args.instruction
            ? "然后直接按上面的要求处理。"
            : "然后问用户想怎么改（比如换表情、加字幕、换背景），不要自行改图，等用户回复。"),
        "2. 需要看原图时：用 artifact 动作 getBoard（slug 同上，boardId 见上）按 nodeId 找到这张卡的 imageBlobKey，再从该 Space 的 blobs 存储取原图文件查看/编辑。不要凭卡片名猜图的内容。",
        "3. 改图时遵守用户对这个角色/项目的既有约定（记忆里有的话）。改好的新图放回画布：在同一项目用 createNode 新建一张图片卡（放在原卡右侧附近，坐标参考上面给的位置），再用 uploadImage 把新图传到新卡上；不要覆盖原卡。标题用「原卡名 · 改动说明」。",
        "4. 做完在对话里告诉用户新卡的标题，让他回画布查看；没做完或做不到就直说原因。",
            ].join("\n");
      const sent = await ctx.agent.spawnTask(message, { allowParallel: true });
      if (!sent.ok) {
        throw new Error("没能发到对话，请再试一次。");
      }
      await logActivity(
        ctx,
        args.boardId,
        "发到对话",
        (picked.length > 0
          ? `${picked.length} 张图：${titles.join("、")}`
          : args.instruction
        ).slice(0, 200),
      );
      return { ok: true, count: picked.length, titles };
    },
  }),
} satisfies ActionsModule;
