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
 * click (bring-to-front) doesn't become an undo step.
 * v1.5.4: incremental FNV-1a hash instead of JSON.stringify-ing the
 * whole board (every card's full data) on every observed change —
 * that serialization was the big-board jank root. Two independent
 * 32-bit lanes + counts make an accidental collision negligible;
 * field set is unchanged from the serialized version. */
export function boardStateKey(state: BoardStateSnapshot): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const mix = (str: string) => {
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
  };
  const nodes = [...state.nodes].sort((a, b) => a.id - b.id);
  for (const n of nodes) {
    mix(String(n.id));
    mix(n.kind);
    mix(n.title);
    mix(String(n.x));
    mix(String(n.y));
    mix(String(n.w));
    mix(String(n.h));
    mix(n.color);
    mix(n.imageBlobKey ?? "");
    const keys = Object.keys(n.data).sort();
    mix(String(keys.length));
    for (const k of keys) {
      mix(k);
      mix(n.data[k] ?? "");
    }
  }
  const edges = [...state.edges].sort((a, b) => a.id - b.id);
  for (const e of edges) {
    mix(String(e.id));
    mix(String(e.fromId));
    mix(String(e.toId));
    mix(e.label ?? "");
  }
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
