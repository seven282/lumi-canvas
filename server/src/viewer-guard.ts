// Server-side viewer-role guard (v1.6.34, review item 64).
// The platform contract (SDK server-contract.d.ts, verified
// 2026-12-20): ctx.viewer carries a SpaceRole for peer
// connections (PeerViewer.role) and for work the owner's Muse
// does on a connection's behalf (LocalViewer.onBehalfOf.role),
// and the SDK explicitly leaves authorization to the action
// side. The canvas "" toggle is client state only, so a
// view-role connection calling write actions directly must be
// refused here. Fix 265 (default-deny): a present viewer who
// is not the owner and whose role is not "use"/"edit" —
// Cloudflare share visitors (isOwner=false, no role) and local
// viewers without onBehalfOf included — is read-only, exactly
// like "view". "use" may run ordinary writes but not the
// destructive set below; those need owner or "edit".
// Owner-only surfaces (BYOK)
// check viewer.isOwner whenever a viewer is present — a
// Cloudflare share visitor has no role but isOwner=false and
// must not pass as the owner (v1.6.40, review item 107).
// No viewer at all means the owner's own page task / agent /
// schedule (SDK contract: such work runs with no ctx.viewer),
// so it is treated as the owner; see SECURITY.md.
import type { Ctx } from "@hatch/space-sdk";
import { PUBLIC_BLOCKED_ACTIONS, PUBLIC_BUILD } from "./flavor";

/** Actions a read-only viewer may run: pure reads, plus the two
 *  bounded telemetry sinks the client fires on errors (redacted,
 *  30/min-capped in ops.ts, no canvas data changes). Everything
 *  else — create/update/delete/generate/upload/restore/import —
 *  is a write and refused. New actions are writes by default:
 *  add pure reads here explicitly. Fix 265 removed listOps
 *  (rate/error detail) and listTrash (deleted cross-project
 *  titles) from this list; listActivity stays (details are
 *  redactLogText-masked at write time), listGenerations stays
 *  (scoped to one card the viewer can already see) and
 *  getSnapshotPreview stays (history diff; its blobKeys are the
 *  same keys getBoard already returns). */
const VIEWER_READ_ACTIONS = new Set([
  "getWorkspace",
  "getBoard",
  "getBoardViewport",
  "getSnapshotPreview",
  "getSyncStatus",
  "getHealth",
  "generationStats",
  "listSnapshots",
  "listTemplates",
  "listLibrary",
  "listSubjectAssets",
  "listBookmarks",
  "listGenerations",
  // Review17 #579: board-scoped pure read, same class as
  // listGenerations (scoped to a board the viewer can see).
  "listBoardGenerations",
  "getGlossary", // review17 #570: public UI strings, pure read
  "getShotVideoUrl",
  "listActivity",
  "reportOps",
  "logClientActivity",
]);

function viewerRole(ctx: Ctx): string | null {
  const viewer = ctx.viewer;
  if (!viewer) return null;
  if (viewer.source === "peer") return viewer.role;
  if (viewer.source === "local") return viewer.onBehalfOf?.role ?? null;
  return null;
}

/** BYOK configs/keys are owner-only: editors and share-link
 *  visitors may use the canvas but must not list, redirect, or
 *  spend the owner's provider key. */
export function isOwnerViewer(ctx: Ctx): boolean {
  const viewer = ctx.viewer;
  if (!viewer) return true;
  if (viewer.source === "local" && viewer.onBehalfOf) return false;
  return viewer.isOwner === true;
}

/** Owner-only actions (review17 #549): sendToChat spawns an
 *  owner agent task framed as the user speaking, so use/edit
 *  visitors must never reach it. */
const OWNER_ONLY_ACTIONS = new Set(["sendToChat"]);

/** Permanent / whole-board-replacing actions: owner or "edit"
 *  only. A "use" viewer keeps ordinary editing but cannot purge
 *  the trash, delete a project, or replace/restore whole-board
 *  state over other people's work (fix 265). */
const DESTRUCTIVE_ACTIONS = new Set([
  "deleteBoard",
  "purgeTrash",
  "emptyTrash",
  "replaceBoardState",
  "restoreSnapshot",
  "restoreTrash",
  "deleteSnapshot",
  "deleteTemplate",
  "deleteGeneration",
  "clearAiModelKeys",
]);

/** Present viewer, not owner, role not use/edit => read-only.
 *  No viewer at all is the owner's own task/agent (allowed);
 *  a local viewer acting on behalf of an edit peer is writable
 *  via its role even though isOwnerViewer() is false for BYOK. */
function isReadOnlyViewer(ctx: Ctx): boolean {
  if (!ctx.viewer) return false;
  if (isOwnerViewer(ctx)) return false;
  const role = viewerRole(ctx);
  return role !== "use" && role !== "edit";
}

function assertViewerMayRun(
  ctx: Ctx,
  actionName: string,
  args?: unknown,
): void {
  if (PUBLIC_BUILD && PUBLIC_BLOCKED_ACTIONS.has(actionName)) {
    throw new Error("Not available in the public edition.");
  }
  if (isReadOnlyViewer(ctx) && !VIEWER_READ_ACTIONS.has(actionName)) {
    throw new Error("你只有查看权限，不能修改这个画布。");
  }
  // Review11: cross-project reads are scoped for read-only
  // viewers — listActivity without a boardId would leak every
  // project's titles (the reason listTrash/listOps were
  // removed from the whitelist). Templates/library/workspace
  // stay readable: the share view renders them, and they carry
  // no deleted-content or ops detail (SECURITY.md matrix).
  if (
    isReadOnlyViewer(ctx) &&
    actionName === "listActivity" &&
    (args as { boardId?: unknown } | undefined)?.boardId == null
  ) {
    throw new Error("查看权限只能看当前项目的操作记录。");
  }
  if (ctx.viewer && !isOwnerViewer(ctx) && OWNER_ONLY_ACTIONS.has(actionName)) {
    throw new Error("Owner only.");
  }
  if (
    ctx.viewer &&
    !isOwnerViewer(ctx) &&
    viewerRole(ctx) !== "edit" &&
    DESTRUCTIVE_ACTIONS.has(actionName)
  ) {
    throw new Error("这个操作需要项目所有者或编辑权限。");
  }
}

type ActionLike = {
  handler: (ctx: Ctx, args: never) => Promise<unknown>;
};

/** Wrap every action handler with the viewer check, preserving
 *  description/request/response so the client contract and the
 *  generated API docs are unchanged. */
export function guardActions<T extends Record<string, ActionLike>>(
  actions: T,
): T {
  const wrapped: Record<string, ActionLike> = {};
  for (const [name, action] of Object.entries(actions)) {
    wrapped[name] = {
      ...action,
      handler: async (ctx: Ctx, args: never) => {
        assertViewerMayRun(ctx, name, args);
        return action.handler(ctx, args);
      },
    };
  }
  return wrapped as T;
}

/** Audit actor (review14 #465): role + kind only, never PII
 *  (no name/museId/shareId). No viewer = owner's own task /
 *  agent / schedule per the SDK contract. A present non-owner
 *  without a role (Cloudflare share) audits as view. */
export function actorOf(ctx: Ctx): { role: string; kind: string } {
  const viewer = ctx.viewer;
  if (!viewer) return { role: "owner", kind: "none" };
  if (viewer.source === "peer") return { role: viewer.role, kind: "peer" };
  if (viewer.source === "local") {
    const kind = viewer.delegate ? `local-${viewer.delegate}` : "local";
    if (viewer.onBehalfOf) return { role: viewer.onBehalfOf.role, kind };
    return { role: viewer.isOwner ? "owner" : "view", kind };
  }
  return { role: viewer.isOwner ? "owner" : "view", kind: "cloudflare" };
}
