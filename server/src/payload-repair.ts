// Tolerant payload repair + board existence guard (code-review
// fixes 3/6): snapshot/trash payloads written by older server
// paths may exceed today's strict payload schema (long duplicate
// titles, clone offsets past the coord bound, long AI fields).
// Restoring must clamp those values back into bounds instead of
// declaring the whole payload "" and losing the cards.
import type { Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import {
  blobKeySchema,
  clampCardH,
  clampCardW,
  clampCoord,
  clampData,
  clampTitle,
  clampZOrder,
} from "./core";
import type { BoardPayload, FullEdge, FullNode } from "./payload-schema";

const KINDS = new Set([
  "text", "character", "image", "prompt", "shot", "note",
  "ipadapter", "instantid", "frame", "comment", "shape",
  "audio", "subject", "ui", "lottie",
]);

/** Every write carrying a boardId must prove the board exists —
 *  there are no FK constraints yet, so a deleted/typo'd boardId
 *  otherwise lands orphan cards/bookmarks/snapshots that board
 *  scans never clean up. */
export async function assertBoardExists(
  ctx: Ctx,
  boardId: number,
): Promise<void> {
  const [board] = await ctx
    .db<typeof schema>()
    .select({ id: schema.boards.id })
    .from(schema.boards)
    .where(eq(schema.boards.id, boardId))
    .limit(1);
  if (!board) {
    throw new Error("这个项目不存在了，可能已在其他设备删除。刷新看最新版。");
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
const num = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function repairBlobKey(v: unknown): string | null {
  return typeof v === "string" && blobKeySchema.safeParse(v).success
    ? v
    : null;
}

/** Repair one stored node into fullNodeSchema bounds, or null
 *  when it is irreparable (no usable id / unknown kind). */
export function repairFullNode(raw: unknown): FullNode | null {
  if (!isRecord(raw)) return null;
  const id = raw.id;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) return null;
  if (typeof raw.kind !== "string" || !KINDS.has(raw.kind)) return null;
  const data: Record<string, string> = {};
  if (isRecord(raw.data)) {
    for (const [k, v] of Object.entries(raw.data)) {
      if (typeof v === "string") data[k] = v;
      else if (typeof v === "number" || typeof v === "boolean") {
        data[k] = String(v);
      }
    }
  }
  return {
    id,
    kind: raw.kind as FullNode["kind"],
    title: clampTitle(str(raw.title)),
    x: clampCoord(num(raw.x, 0)),
    y: clampCoord(num(raw.y, 0)),
    w: clampCardW(num(raw.w, 260)),
    h: clampCardH(num(raw.h, 320)),
    z: clampZOrder(num(raw.z, 1)),
    color: (str(raw.color) || "orange").slice(0, 20),
    data: clampData(data),
    imageBlobKey: repairBlobKey(raw.imageBlobKey),
    thumbBlobKey: repairBlobKey(raw.thumbBlobKey),
  };
}

function repairFullEdge(raw: unknown): FullEdge | null {
  if (!isRecord(raw)) return null;
  const { id, fromId, toId } = raw;
  const okId = (v: unknown): v is number =>
    typeof v === "number" && Number.isInteger(v) && v > 0;
  if (!okId(id) || !okId(fromId) || !okId(toId)) return null;
  return { id, fromId, toId, label: str(raw.label).slice(0, 60) };
}

/** Parse a stored snapshot/trash payload tolerantly: clamp every
 *  node/edge into bounds, drop only irreparable entries. Returns
 *  null only when the payload is not a payload at all. */
export function parseBoardPayloadTolerant(
  raw: unknown,
  maxNodes: number,
  maxEdges: number,
): (BoardPayload & {
  name?: string;
  droppedNodes: number;
  droppedEdges: number;
}) | null {
  if (!isRecord(raw) || !Array.isArray(raw.nodes)) return null;
  if (raw.nodes.length > maxNodes) return null;
  const nodes = raw.nodes
    .map(repairFullNode)
    .filter((n): n is FullNode => n != null);
  const rawEdges = Array.isArray(raw.edges) ? raw.edges : [];
  const edges = rawEdges
    .slice(0, maxEdges)
    .map(repairFullEdge)
    .filter((e): e is FullEdge => e != null);
  return {
    ...(typeof raw.name === "string"
      ? { name: raw.name.slice(0, 60) }
      : {}),
    nodes,
    edges,
    // Never truncate silently (item 43): callers surface these
    // counts so a restore that lost entries says so.
    droppedNodes: raw.nodes.length - nodes.length,
    droppedEdges: rawEdges.length - edges.length,
  };
}

/** Blob keys from a trash payload, extracted loosely so a
 *  payload that fails strict parsing still purges its pictures
 *  instead of leaking them. */
export function extractBlobKeysTolerant(payloadJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(payloadJson);
    if (!isRecord(parsed) || !Array.isArray(parsed.nodes)) return [];
    const keys: string[] = [];
    for (const n of parsed.nodes) {
      if (!isRecord(n)) continue;
      for (const k of [n.imageBlobKey, n.thumbBlobKey]) {
        const key = repairBlobKey(k);
        if (key) keys.push(key);
      }
    }
    return keys;
  } catch {
    return [];
  }
}
