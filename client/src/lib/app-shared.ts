import type { CSSProperties, Dispatch, RefObject, SetStateAction } from "react";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import type { api } from "../api";
import { type BoardData, type CanvasEdge, type CanvasNode, type GenOrientation, type Kind, type NodeMap, type Point, type Rect, type StringMap, type Viewport } from "./types";
import type { referencePayloadFor } from "./image-tools";
import type { CardStatusKey } from "./card-status";
import { copyTextCompat } from "./compat";

/** Shared prop-callback types: one declaration for the signatures every panel/hook used to copy inline — the source
 *  budget is guarded by deleting duplicates, not raising it. Mutation types derive from the server contract via
 *  api. */
export type ShowNotice = (
  text: string,
  opts?: {
    kind?: "success" | "error" | "info";
    actionLabel?: string;
    onAction?: () => void;
  },
) => void;
export type AddNodeFn = (
  kind: Kind,
  at?: { x: number; y: number },
  opts?: { data?: StringMap; w?: number; h?: number; title?: string },
) => void;
export type UpdateNodeMutation = UseMutationResult<
  Awaited<ReturnType<typeof api.updateNode>>,
  Error,
  Parameters<typeof api.updateNode>[0],
  unknown
>;
export type BatchUpdateNodesMutation = UseMutationResult<
  Awaited<ReturnType<typeof api.batchUpdateNodes>>,
  Error,
  Parameters<typeof api.batchUpdateNodes>[0],
  unknown
>;
export type SetSelectedId = (id: number | null) => void;
export type SetIdState = Dispatch<SetStateAction<number | null>>;
export type SetBoolState = Dispatch<SetStateAction<boolean>>;
export type SetStringState = Dispatch<SetStateAction<string>>;
export type IdFn = (id: number) => void;
export type NodeFn = (node: CanvasNode) => void;
export type Setter<T> = Dispatch<SetStateAction<T>>;
export type VoidFn = () => void;
export type { StringMap };
/** Props every board-level surface shares (chrome, hooks, exports). */
export interface BoardChromeProps {
  activeBoardId: number | null;
  nodes: CanvasNode[];
  setSelectedId: SetSelectedId;
  showNotice: ShowNotice;
}
export type SetCardData = Dispatch<SetStateAction<StringMap>>;
/** Shot-card data patch callback shared by timeline/editor panels. */
export type UpdateShotDataFn = (shot: CanvasNode, patch: StringMap) => void;
export type SetOverridesFn = Setter<Record<number, Rect>>;
/** Optimistic position overrides for a batch move (align/flip/arrows). */
export function applyPosOverrides(
  setOverrides: SetOverridesFn, nodeById: NodeMap,
  updates: { id: number; x?: number; y?: number }[],
): void {
  setOverrides((prev) => {
    const next = { ...prev };
    for (const u of updates) {
      if (u.x == null && u.y == null) continue;
      const n = nodeById.get(u.id);
      if (n) next[u.id] = { x: u.x ?? n.x, y: u.y ?? n.y, w: n.w, h: n.h };
    }
    return next;
  });
}
export type SetSelectionFn = (ids: number[], primary?: number | null | undefined) => void;
export type OpenPngExportFn = (id: number, mode?: "transparent" | "original") => void;
export type OpenImageEditorFn = (id: number, tab?: "text" | "crop" | "upscale" | "annotate") => void;
export type AnimateViewportFn = (target: Viewport, baseMs?: number) => void;
/** Asset column tabs. */
export type AssetsTab = "list" | "library" | "subjects" | "history";
/** Mount/leave presence pair driving chrome enter-exit animation. */
export type Presence = { mounted: boolean; leaving: boolean };
/** Right-panel target (generate / inspector for one card). */
export type PanelRef = { kind: "generate" | "inspector"; nodeId: number };
/** Transient menus that must never stack. */
export type MenuKey = "boards" | "export" | "topMore" | "moreTools" | "shape" | "bookmarks" | "zoom" | "batch";
export type CloseMenusFn = (except?: MenuKey | undefined) => void;
export type SetContextMenuFn = Setter<ContextMenuState | null>;
/** Data panel tabs （回收站/记录/备份/运行状态）. */
export type DataPanelKind = "trash" | "activity" | "backup" | "ops";
export type CanvasRef = RefObject<HTMLDivElement | null>;
export type FileInputRef = RefObject<HTMLInputElement | null>;
export type LayerVisFn = (id: string) => CSSProperties;
export type CenterWorldFn = () => Point;
export type FindFreeSpotFn = (w: number, h: number, center: Point) => Point;
export type DownloadTextFn = (filename: string, text: string, mime?: string) => void;
export type MoveLayerFn = (node: CanvasNode, mode: "top" | "up" | "down" | "bottom") => void;
export type FlushInspectorFn = () => Promise<boolean>;
export type TidyLayoutFn = (mode?: "type" | "grid" | "rows") => void;
export type OnBatchShotDataFn = (u: { shot: CanvasNode; patch: StringMap }[]) => void;
export type RunBatchGenerateFn = (targets: CanvasNode[]) => Promise<void>;
export type CopyNodePackFn = (node: CanvasNode) => Promise<void>;
/** Pick a media file for a card (null = new card at centre). */
export type PickForFn = (nodeId: number | null) => void;
export type NodesFn = (targets: CanvasNode[]) => void;
export type DeleteNodesMutation = UseMutationResult<{ deleted: number }, Error, number[], unknown>;
export type DeleteEdgeMutation = UseMutationResult<{ ok: true }, Error, number, unknown>;
export type BoolFn = (on: boolean) => void;
export type AsyncVoidFn = () => Promise<void>;
/** Plain notice callback (no options) for editor/export surfaces. */
export type NoticeFn = (msg: string) => void;
export type FitAllFn = (animate?: boolean) => void;
export type ZoomStepFn = (factor: number) => void;
export type ExportMarkdownFn = (scope?: ExportScope | undefined) => Promise<void>;
export type SetCardStatusFn = (targets: CanvasNode[], status: CardStatusKey | "") => void;
export type SetCardDueFn = (targets: CanvasNode[], due: string) => void;
export type BoardQuery = UseQueryResult<BoardData, Error>;
export type InvalidateBoard = (reason: string) => void;
export type LogClient = (action: string, detail: string) => void;
export type RevealSpot = (x: number, y: number, w: number, h: number) => void;

/** Copy with old-WebView fallback (lib/compat.ts). */
export const copyText = copyTextCompat;

// Single source in card-actions.ts (action gating registry);
// re-exported so existing importers keep one import site.
export { GENERATABLE_KINDS } from "./card-actions";

export interface BoardStateSnapshot {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

export interface ContextMenuState {
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  nodeId: number | null;
  edgeId: number | null;
  createOnly: boolean;
}

export interface ExportScope {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  label: string;
}

export type ExportZipFn = (
  scope?: ExportScope,
  opts?: { directDownload?: boolean },
) => Promise<boolean>;

/** History comparison key: ignores z-order and timestamps so a plain click (bring-to-front) doesn't become an undo
 *  step. incremental FNV-1a hash instead of JSON.stringify-ing the whole board (every card's full data) on every
 *  observed change — that serialization was the big-board jank root. Two independent 32-bit lanes + counts make an
 *  accidental collision negligible; field set is unchanged from the serialized version. per-card/per-edge hashes
 *  are cached by object identity (WeakMap). Local board patches keep untouched cards' identity (lib/board-patch),
 *  so an edit rehashes only the changed cards and recombines numbers; a full refetch (new identities) still hashes
 *  everything once, exactly as before. The key itself stays content-derived: equal boards key equal either way. */
type HashPair = readonly [number, number];
const nodeHashCache = new WeakMap<CanvasNode, HashPair>();
const edgeHashCache = new WeakMap<CanvasEdge, HashPair>();
/** Cache observability for tests/perf checks. */
export const boardStateKeyCacheStats = { hits: 0, misses: 0 };
export function resetBoardStateKeyCacheStats(): void {
  boardStateKeyCacheStats.hits = 0;
  boardStateKeyCacheStats.misses = 0;
}

function hashFields(fields: readonly string[]): HashPair {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const str of fields) {
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 = Math.imul(h2 ^ c, 0x85ebca6b);
      h2 ^= h2 >>> 13;
    }
    h1 ^= 0x2c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= 0x2c;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return [h1, h2];
}

function nodeHash(n: CanvasNode): HashPair {
  const hit = nodeHashCache.get(n);
  if (hit) {
    boardStateKeyCacheStats.hits += 1;
    return hit;
  }
  boardStateKeyCacheStats.misses += 1;
  const keys = Object.keys(n.data ?? {}).sort();
  const fields = [
    String(n.id), n.kind ?? "", n.title ?? "",
    String(n.x), String(n.y), String(n.w), String(n.h),
    n.color ?? "", n.imageBlobKey ?? "", String(keys.length),
  ];
  for (const k of keys) fields.push(k, String(n.data[k] ?? ""));
  const pair = hashFields(fields);
  nodeHashCache.set(n, pair);
  return pair;
}

function edgeHash(e: CanvasEdge): HashPair {
  const hit = edgeHashCache.get(e);
  if (hit) {
    boardStateKeyCacheStats.hits += 1;
    return hit;
  }
  boardStateKeyCacheStats.misses += 1;
  const pair = hashFields([String(e.id), String(e.fromId), String(e.toId), e.label ?? "",]);
  edgeHashCache.set(e, pair);
  return pair;
}

export function boardStateKey(state: BoardStateSnapshot): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const combine = (pair: HashPair) => {
    h1 = Math.imul(h1 ^ pair[0], 0x01000193);
    h2 = Math.imul(h2 ^ pair[1], 0x85ebca6b);
    h2 ^= h2 >>> 13;
  };
  const nodes = [...state.nodes].sort((a, b) => a.id - b.id);
  for (const n of nodes) combine(nodeHash(n));
  const edges = [...state.edges].sort((a, b) => a.id - b.id);
  for (const e of edges) combine(edgeHash(e));
  return `${nodes.length}:${edges.length}:${(h1 >>> 0).toString(16)}:${(h2 >>> 0).toString(16)}`;
}

export function nodeToFull(n: CanvasNode) {
  return {
    id: n.id,
    kind: n.kind,
    title: n.title,
    x: n.x,
    y: n.y,
    w: n.w,
    h: n.h,
    z: n.z,
    color: n.color,
    data: n.data,
    imageBlobKey: n.imageBlobKey,
    thumbBlobKey: n.thumbBlobKey,
  };
}

/** One queued AI generation job (batch queue / variant runs). */
export interface GenJob {
  key: string;
  nodeId: number;
  title: string;
  instruction: string;
  orientation?: GenOrientation;
  titleOverride?: string;
  reference?: Awaited<ReturnType<typeof referencePayloadFor>>;
  /** Queue priority label （置顶优先 / 收藏优先）, shown in the queue. */
  priority?: string;
}

/** One row of the generation queue. */
interface BatchGenItem {
  key: string;
  nodeId: number;
  title: string;
  status: "waiting" | "running" | "done" | "failed" | "cancelled";
  instruction: string;
  orientation?: GenOrientation;
  titleOverride?: string;
  attempts: number;
  priority?: string;
  errorLabel?: string;
  errorHint?: string;
  /** Fallback suggestion for stubborn failures （换说法/减张数…). */
  errorFallback?: string;
}

export type RunGenerationQueueFn = (
  label: string,
  jobs: GenJob[],
) => Promise<Map<string, number> | null>;

/** Whole generation-queue state shown by the queue capsule. */
export interface BatchGenState {
  label: string;
  total: number;
  done: number;
  current: string;
  failed: { id: number; title: string }[];
  finished: boolean;
  cancelled: boolean;
  startedAt: number;
  items: BatchGenItem[];
}
