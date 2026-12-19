// Component engineering round 3 (v0.11.0): shared schemas and
// helpers for the server actions, extracted verbatim from
// actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { z, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, gt, inArray, or } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";
import { blobKeySchema, coordSchema, dataInSchema, parseData, redactLogText, withReferenceDescription, zOrderSchema, RATE_LIMITS, rateLimitDecision } from "./core";
import { idSchema, cardWidthSchema, cardHeightSchema, titleSchema } from "./validation";


export const kindSchema = z.enum([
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
export const dataSchema = z.record(z.string(), z.string().max(120_000));

export const nodeOut = z.object({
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

export const boardOut = z.object({
  id: z.number(),
  name: z.string(),
  nodeCount: z.number(),
  updatedAt: z.string(),
});

export type NodeRow = typeof schema.nodes.$inferSelect;


export async function nodeToOut(ctx: Ctx, row: NodeRow): Promise<z.infer<typeof nodeOut>> {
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

export async function touchBoard(ctx: Ctx, boardId: number) {
  await ctx
    .db<typeof schema>()
    .update(schema.boards)
    .set({ updatedAt: new Date() })
    .where(eq(schema.boards.id, boardId));
}

export async function getNodeRow(ctx: Ctx, id: number): Promise<NodeRow> {
  const [row] = await ctx
    .db<typeof schema>()
    .select()
    .from(schema.nodes)
    .where(eq(schema.nodes.id, id))
    .limit(1);
  if (!row) throw new Error("这张卡片不存在了，可能已被删除。");
  return row;
}

export const okResponse = z.object({ ok: z.literal(true) });

export const edgeOut = z.object({
  id: z.number(),
  fromId: z.number(),
  toId: z.number(),
  label: z.string(),
});

export const snapshotOut = z.object({
  id: z.number(),
  boardId: z.number(),
  name: z.string(),
  kind: z.enum(["auto", "manual", "before-restore"]),
  nodeCount: z.number(),
  edgeCount: z.number(),
  createdAt: z.string(),
});

/** A full node as carried by undo/redo, clone and snapshot payloads. */
export const fullNodeSchema = z.object({
  id: idSchema,
  kind: kindSchema,
  title: titleSchema,
  x: coordSchema,
  y: coordSchema,
  w: cardWidthSchema,
  h: cardHeightSchema,
  z: zOrderSchema,
  color: z.string().max(20),
  data: dataInSchema,
  imageBlobKey: blobKeySchema.nullable(),
  thumbBlobKey: blobKeySchema.nullable().optional().default(null),
});
export const fullEdgeSchema = z.object({
  id: idSchema,
  fromId: idSchema,
  toId: idSchema,
  label: z.string().max(60).default(""),
});
export type FullNode = z.infer<typeof fullNodeSchema>;
export type FullEdge = z.infer<typeof fullEdgeSchema>;
export interface BoardPayload {
  nodes: FullNode[];
  edges: FullEdge[];
}



export async function captureBoardPayload(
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
export async function replaceBoardStateInternal(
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
export function stableDataHash(data: Record<string, string>): string {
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

export type SnapshotRow = typeof schema.snapshots.$inferSelect;

export function snapshotToOut(row: SnapshotRow): z.infer<typeof snapshotOut> {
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

export async function createSnapshotInternal(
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
export async function composeGeneration(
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
export const referenceDescCache = new Map<string, string>();
export async function referencePromptSuffix(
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

export const KIND_LABELS: Record<string, string> = {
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

export async function boardNameOf(ctx: Ctx, boardId: number | null): Promise<string> {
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
export async function logActivity(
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
      detail: redactLogText(detail).slice(0, 200),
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
export async function recordOps(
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
      detail: redactLogText(detail).slice(0, 200),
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

export async function enforceRateLimit(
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

export function rowToFull(r: NodeRow): FullNode {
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
export async function moveNodesToTrash(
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

export const trashOut = z.object({
  id: z.number(),
  kind: z.enum(["nodes", "board"]),
  title: z.string(),
  boardName: z.string(),
  nodeCount: z.number(),
  createdAt: z.string(),
});

export const activityOut = z.object({
  id: z.number(),
  boardId: z.number().nullable(),
  boardName: z.string(),
  action: z.string(),
  detail: z.string(),
  createdAt: z.string(),
});

/** Permanently delete one trash entry and its unreferenced blobs. */
export async function purgeTrashInternal(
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
