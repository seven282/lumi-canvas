// Generation composition (v1.3.9 review split): prompt composition
// and reference-picture vision description, split verbatim out of
// shared.ts so every source file stays under the 700-line cap.
// shared.ts re-exports this module; existing imports hold.
import { z, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import { parseData, withReferenceAnnotations, withReferenceDescription } from "./core";
import type { NodeRow } from "./node-row";
import { inheritedFlowSources } from "./node-flow";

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
    // Image cards have no / box in the sidebar any more:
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
  reference:
    | {
        dataBase64: string;
        mimeType: "image/jpeg" | "image/png";
        title: string;
        annotations?: string;
      }
    | undefined,
  prompt: string,
): Promise<{ prompt: string; referenceUsed: boolean; referenceDesc: string }> {
  if (!reference) return { prompt, referenceUsed: false, referenceDesc: "" };
  const cacheKey = `${reference.dataBase64.length}:${reference.dataBase64.slice(0, 64)}:${reference.dataBase64.slice(-64)}`;
  const cached = referenceDescCache.get(cacheKey);
  if (cached) {
    return {
      prompt: withReferenceAnnotations(
        withReferenceDescription(prompt, cached, reference.title),
        reference.annotations ?? "",
      ),
      referenceUsed: true,
      referenceDesc: cached,
    };
  }
  try {
    const desc = await ctx.inference.complete(
      [
        "Describe the character/subject in this reference picture as one dense English image-generation prompt fragment.",
        "Cover exactly: species/type, body proportions and shape, head/face shape, ears/horns/hair, eyes and expression, fur/skin colours and markings, outfit and accessories, art style and rendering (e.g. Pixar-style 3D plush).",
        "Only the subject itself: no background, no pose, no text. Under 120 words, comma-separated phrases.",
        "Numbered orange circles, if present, are user annotations marking spots to pay attention to; never describe the circles or numbers themselves.",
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
      prompt: withReferenceAnnotations(
        withReferenceDescription(prompt, desc, reference.title),
        reference.annotations ?? "",
      ),
      referenceUsed: true,
      referenceDesc: desc.replace(/\s+/g, " ").trim().slice(0, 900),
    };
  } catch {
    // Vision failed: the annotation notes still constrain the prompt.
    const notes = (reference.annotations ?? "").trim();
    return {
      prompt: withReferenceAnnotations(prompt, notes),
      referenceUsed: notes.length > 0,
      referenceDesc: "",
    };
  }
}

export async function inheritedEdgeInserts(ctx: Ctx, boardId: number, sourceId: number, resultId: number, startEdgeId: number) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.nodes).where(eq(schema.nodes.boardId, boardId));
  const edges = await db.select().from(schema.edges).where(eq(schema.edges.boardId, boardId));
  const inherited = inheritedFlowSources(sourceId, rows.map((n) => ({ id: n.id, kind: n.kind, title: n.title, x: n.x, y: n.y, w: n.w, data: parseData(n.data) })), edges).filter((s) => s.fromId !== sourceId);
  let next = startEdgeId;
  return inherited.map((s) => db.insert(schema.edges).values({ id: next++, boardId, fromId: s.fromId, toId: resultId, label: s.label }));
}
