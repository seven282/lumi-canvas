// Card grouping （编组） + locked reference guides （参考线锁定，
// v1.2.3). A group is a shared data.groupId on its member cards:
// clicking one member selects the whole group and dragging moves
// it together (the multi-drag path already does the moving).
// This is distinct from the frame kind （分组框）, which groups by
// geometry. Locked guides are world-coordinate lines the user
// pinned from a card's edges; drags snap to them with priority
// and they stay drawn on the canvas until cleared. Pure logic —
// persistence lives in prefs.ts, rendering in CanvasWorld.

import { LOCKED_GUIDES_CAP } from "./constants";
export { LOCKED_GUIDES_CAP };
export interface GroupableNode {
  id: number;
  data: Record<string, string>;
}

export function groupIdOf(node: GroupableNode): string {
  return (node.data.groupId ?? "").trim();
}

/** All members of the group `node` belongs to (itself included);
 *  an ungrouped card is its own one-card group. */
export function groupMembers<T extends GroupableNode>(
  nodes: T[],
  node: T,
): T[] {
  const gid = groupIdOf(node);
  if (!gid) return [node];
  const members = nodes.filter((n) => groupIdOf(n) === gid);
  return members.length > 0 ? members : [node];
}

/** Expand a selection so every touched group is fully selected —
 *  group members never travel alone. Order-stable, de-duplicated. */
export function expandSelectionToGroups<T extends GroupableNode>(
  nodes: T[],
  ids: number[],
): number[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: number[] = [];
  const seen = new Set<number>();
  for (const id of ids) {
    const node = byId.get(id);
    const members = node ? groupMembers(nodes, node) : [];
    for (const m of members.length > 0 ? members : [{ id }]) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        out.push(m.id);
      }
    }
  }
  return out;
}

/** Next free group id on this board (`g1`, `g2`, …) — readable in
 *  exports and stable across devices, no clock involved. */
export function nextGroupId(nodes: GroupableNode[]): string {
  let max = 0;
  for (const n of nodes) {
    const m = /^g(\d+)$/.exec(groupIdOf(n));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `g${max + 1}`;
}

/** Data patches that put `targets` into one group. Cards already
 *  in another group move over (a card belongs to one group). */
export function groupPatches<T extends GroupableNode>(
  nodes: T[],
  targets: T[],
): { id: number; data: Record<string, string> }[] {
  if (targets.length < 2) return [];
  const gid = nextGroupId(nodes);
  return targets.map((n) => ({
    id: n.id,
    data: { ...n.data, groupId: gid },
  }));
}

/** Data patches that dissolve the groups `targets` belong to —
 *  every member is ungrouped, not just the selected ones, so no
 *  orphan groupId is left behind. */
export function ungroupPatches<T extends GroupableNode>(
  nodes: T[],
  targets: T[],
): { id: number; data: Record<string, string> }[] {
  const gids = new Set(targets.map(groupIdOf).filter(Boolean));
  if (gids.size === 0) return [];
  return nodes
    .filter((n) => gids.has(groupIdOf(n)))
    .map((n) => ({ id: n.id, data: { ...n.data, groupId: "" } }));
}

/* ---- Locked reference guides ---- */

export interface LockedGuide {
  axis: "x" | "y";
  /** World coordinate of the line. */
  pos: number;
}


/** Guides pinned from a card: its left/right edges (vertical
 *  lines) and top/bottom edges (horizontal lines). */
export function guidesFromRect(rect: {
  x: number;
  y: number;
  w: number;
  h: number;
}): LockedGuide[] {
  return [
    { axis: "x", pos: Math.round(rect.x) },
    { axis: "x", pos: Math.round(rect.x + rect.w) },
    { axis: "y", pos: Math.round(rect.y) },
    { axis: "y", pos: Math.round(rect.y + rect.h) },
  ];
}

/** Merge new guides into the locked set: de-duplicated by
 *  axis+position (within 1px), capped so the canvas stays clean. */
export function mergeGuides(
  current: LockedGuide[],
  added: LockedGuide[],
): LockedGuide[] {
  const out = [...current];
  for (const g of added) {
    if (!Number.isFinite(g.pos)) continue;
    const dup = out.some(
      (o) => o.axis === g.axis && Math.abs(o.pos - g.pos) <= 1,
    );
    if (!dup) out.push({ axis: g.axis, pos: Math.round(g.pos) });
  }
  return out.slice(-LOCKED_GUIDES_CAP);
}

export function parseLockedGuides(raw: string | null): LockedGuide[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (g): g is LockedGuide =>
          typeof g === "object" &&
          g != null &&
          ((g as LockedGuide).axis === "x" ||
            (g as LockedGuide).axis === "y") &&
          Number.isFinite((g as LockedGuide).pos),
      )
      .map((g) => ({ axis: g.axis, pos: Math.round(g.pos) }))
      .slice(-LOCKED_GUIDES_CAP);
  } catch {
    return [];
  }
}
