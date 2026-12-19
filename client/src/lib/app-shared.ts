// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { type CanvasEdge, type CanvasNode, type Kind } from "./types";
import type { referencePayloadFor } from "./image-tools";

export const GENERATABLE_KINDS: Kind[] = ["subject", "character", "shot", "image", "prompt"];

export async function copyText(text: string): Promise<boolean> {
try {
await navigator.clipboard.writeText(text);
return true;
} catch {
const ta = document.createElement("textarea");
ta.value = text;
ta.style.position = "fixed";
ta.style.opacity = "0";
document.body.appendChild(ta);
ta.select();
let ok = false;
try {
ok = document.execCommand("copy");
} catch {
ok = false;
}
ta.remove();
return ok;
}
}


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

/** History comparison key: ignores z-order and timestamps so a plain
 * click (bring-to-front) doesn't become an undo step. */
export function boardStateKey(state: BoardStateSnapshot): string {
  return JSON.stringify({
    nodes: [...state.nodes]
      .sort((a, b) => a.id - b.id)
      .map((n) => [
        n.id, n.kind, n.title, n.x, n.y, n.w, n.h, n.color, n.data,
        n.imageBlobKey,
      ]),
    edges: [...state.edges]
      .sort((a, b) => a.id - b.id)
      .map((e) => [e.id, e.fromId, e.toId, e.label ?? ""]),
  });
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
  orientation?: "square" | "landscape" | "portrait";
  titleOverride?: string;
  reference?: Awaited<ReturnType<typeof referencePayloadFor>>;
  /** Queue priority label （置顶优先 / 收藏优先）, shown in the queue. */
  priority?: string;
}

/** One row of the generation queue (v1.2.1: one shared type —
 *  previously copy-pasted inline in four files). */
export interface BatchGenItem {
  key: string;
  nodeId: number;
  title: string;
  status: "waiting" | "running" | "done" | "failed" | "cancelled";
  instruction: string;
  orientation?: "square" | "landscape" | "portrait";
  titleOverride?: string;
  attempts: number;
  priority?: string;
  errorLabel?: string;
  errorHint?: string;
  /** Fallback suggestion for stubborn failures （换说法/减张数…). */
  errorFallback?: string;
}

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
