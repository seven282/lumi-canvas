// Server-side viewer-role guard (v1.6.34, review item 64).
// The platform contract (SDK server-contract.d.ts, verified
// 2026-12-20): ctx.viewer carries a SpaceRole for peer
// connections (PeerViewer.role) and for work the owner's Muse
// does on a connection's behalf (LocalViewer.onBehalfOf.role),
// and the SDK explicitly leaves authorization to the action
// side. The canvas "只读" toggle is client state only, so a
// view-role connection calling write actions directly must be
// refused here. Owner / cloudflare / no-viewer (agent tasks,
// schedules) are unaffected. "use"/"edit" roles may run
// actions; only "view" is restricted to reads.
import type { Ctx } from "@hatch/space-sdk";

/** Actions a view-role viewer may run: pure reads, plus the two
 *  bounded telemetry sinks the client fires on errors (redacted,
 *  rate-limited, no canvas data changes). Everything else —
 *  create/update/delete/generate/upload/restore/import — is a
 *  write and refused. New actions are writes by default: add
 *  pure reads here explicitly. */
export const VIEWER_READ_ACTIONS = new Set([
  "getWorkspace",
  "getBoard",
  "getSnapshotPreview",
  "getSyncStatus",
  "getHealth",
  "generationStats",
  "listSnapshots",
  "listTemplates",
  "listLibrary",
  "listSubjectAssets",
  "listBookmarks",
  "listTrash",
  "listGenerations",
  "listActivity",
  "listOps",
  "reportOps",
  "logClientActivity",
]);

export function viewerRole(ctx: Ctx): string | null {
  const viewer = ctx.viewer;
  if (!viewer) return null;
  if (viewer.source === "peer") return viewer.role;
  if (viewer.source === "local") return viewer.onBehalfOf?.role ?? null;
  return null;
}

/** BYOK configs/keys are owner-only: editors may edit the
 *  canvas but must not list, redirect, or spend the owner's
 *  provider key. No viewer (owner's own session/agent) passes. */
export function isOwnerViewer(ctx: Ctx): boolean {
  const role = viewerRole(ctx);
  return role === null || role === "owner";
}

export function assertViewerMayRun(ctx: Ctx, actionName: string): void {
  if (viewerRole(ctx) === "view" && !VIEWER_READ_ACTIONS.has(actionName)) {
    throw new Error("你只有查看权限，不能修改这个画布。");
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
        assertViewerMayRun(ctx, name);
        return action.handler(ctx, args);
      },
    };
  }
  return wrapped as T;
}
