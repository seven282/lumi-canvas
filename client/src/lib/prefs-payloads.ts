// Runtime validation for localStorage payloads (review item
// 18), split from prefs.ts when theme/minimap/smooth/auto-backup
// joined it (item 89) so neither file regrows past the cap.
// prefs.ts re-exports these, so importers do not change.
import type { Board, BoardData } from "./types";

/** Runtime validation for localStorage payloads (review item
 *  18): JSON.parse + `as` assertions let a corrupted offline
 *  cache crash the very fallback meant to survive a network
 *  drop (boards.find on a non-array), and a corrupted
 *  inspector draft could push non-string values into card
 *  data that the server then rejects on save. These parsers
 *  check structure field by field and return null / drop the
 *  bad entries instead of trusting the stored shape. */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** True when every value is a string (card data invariant). */
export function isStringRecord(
  value: unknown,
): value is Record<string, string> {
  return (
    isRecord(value) &&
    Object.values(value).every((v) => typeof v === "string")
  );
}

/** Keep only the string-valued entries of a stored record. */
export function stringRecordOf(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, v] of Object.entries(value)) {
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

export interface InspectorDraft {
  title?: string;
  data?: Record<string, string>;
  color?: string;
  savedAt: number;
  baseline?: string;
}

/** Parse a stored inspector draft (`canvas-draft-<nodeId>`).
 *  Null when unparseable or not an object; wrong-typed fields
 *  are dropped, non-string data values are filtered out so
 *  the restored draft always satisfies the card-data shape. */
export function parseInspectorDraft(raw: string | null): InspectorDraft | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const draft: InspectorDraft = {
    savedAt: isFiniteNumber(parsed.savedAt) ? parsed.savedAt : 0,
  };
  if (typeof parsed.title === "string") draft.title = parsed.title;
  if (isRecord(parsed.data)) draft.data = stringRecordOf(parsed.data);
  if (typeof parsed.color === "string") draft.color = parsed.color;
  if (typeof parsed.baseline === "string") draft.baseline = parsed.baseline;
  return draft;
}

export interface OfflineCache {
  boards: Board[];
  boardId: number;
  boardData: BoardData;
  savedAt: number;
}

function parseCachedBoard(value: unknown): Board | null {
  if (!isRecord(value)) return null;
  if (
    !isFiniteNumber(value.id) ||
    typeof value.name !== "string" ||
    !isFiniteNumber(value.nodeCount) ||
    typeof value.updatedAt !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    nodeCount: value.nodeCount,
    // Caches written before boards carried a revision have no
    // rev; 0 marks "unknown" and loses any revision check.
    rev: isFiniteNumber(value.rev) ? value.rev : 0,
    updatedAt: value.updatedAt,
  };
}

function parseCachedNode(
  value: unknown,
): BoardData["nodes"][number] | null {
  if (!isRecord(value)) return null;
  const numeric = ["id", "boardId", "x", "y", "w", "h", "z"] as const;
  if (!numeric.every((key) => isFiniteNumber(value[key]))) return null;
  if (
    typeof value.kind !== "string" ||
    typeof value.title !== "string" ||
    typeof value.color !== "string" ||
    typeof value.updatedAt !== "string" ||
    !isRecord(value.data)
  ) {
    return null;
  }
  const nullableString = (v: unknown): string | null =>
    typeof v === "string" ? v : null;
  return {
    id: value.id as number,
    boardId: value.boardId as number,
    kind: value.kind as BoardData["nodes"][number]["kind"],
    title: value.title,
    x: value.x as number,
    y: value.y as number,
    w: value.w as number,
    h: value.h as number,
    z: value.z as number,
    color: value.color,
    data: stringRecordOf(value.data),
    imageUrl: nullableString(value.imageUrl),
    thumbUrl: nullableString(value.thumbUrl),
    imageBlobKey: nullableString(value.imageBlobKey),
    thumbBlobKey: nullableString(value.thumbBlobKey),
    updatedAt: value.updatedAt,
  };
}

function parseCachedEdge(
  value: unknown,
): BoardData["edges"][number] | null {
  if (!isRecord(value)) return null;
  if (
    !isFiniteNumber(value.id) ||
    !isFiniteNumber(value.fromId) ||
    !isFiniteNumber(value.toId)
  ) {
    return null;
  }
  return {
    id: value.id,
    fromId: value.fromId,
    toId: value.toId,
    label: typeof value.label === "string" ? value.label : "",
  };
}

/** Parse the offline workspace cache (`canvas-offline-cache`).
 *  Null when anything structural is off — boards/boardData
 *  must be arrays of well-formed entries, boardId a finite
 *  number — so the caller falls back to the error/retry UI
 *  instead of crashing on a corrupted cache. Individual
 *  malformed boards/nodes/edges are dropped, not fatal. */
export function parseOfflineCache(raw: string | null): OfflineCache | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  if (!Array.isArray(parsed.boards) || !isFiniteNumber(parsed.boardId)) {
    return null;
  }
  if (!isRecord(parsed.boardData)) return null;
  if (
    !Array.isArray(parsed.boardData.nodes) ||
    !Array.isArray(parsed.boardData.edges)
  ) {
    return null;
  }
  const boards = parsed.boards
    .map(parseCachedBoard)
    .filter((b): b is Board => b !== null);
  const nodes = parsed.boardData.nodes
    .map(parseCachedNode)
    .filter((n): n is BoardData["nodes"][number] => n !== null);
  const edges = parsed.boardData.edges
    .map(parseCachedEdge)
    .filter((e): e is BoardData["edges"][number] => e !== null);
  return {
    boards,
    boardId: parsed.boardId,
    boardData: {
      nodes,
      edges,
      // Pre-revision caches have no rev; 0 loses revision checks.
      rev: isFiniteNumber(parsed.boardData.rev) ? parsed.boardData.rev : 0,
      // Completeness markers (item 106); older caches default
      // to "everything cached is everything there is".
      totalNodes: isFiniteNumber(parsed.boardData.totalNodes)
        ? parsed.boardData.totalNodes
        : nodes.length,
      totalEdges: isFiniteNumber(parsed.boardData.totalEdges)
        ? parsed.boardData.totalEdges
        : edges.length,
      truncated: parsed.boardData.truncated === true,
    },
    savedAt: isFiniteNumber(parsed.savedAt) ? parsed.savedAt : 0,
  };
}
