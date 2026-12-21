// Node row lookup with a typed missing-card error (review
// #417): callers that tolerate a concurrent delete use
// getNodeRowOrNull, which converts ONLY NodeNotFoundError to
// null; database/runtime failures still surface.
import type { Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

// searchText is a DB-maintained projection (0017), never part
// of the wire/payload row shape.
export type NodeRow = Omit<typeof schema.nodes.$inferSelect, "searchText">;

export class NodeNotFoundError extends Error {
  readonly nodeId: number;
  constructor(nodeId: number) {
    super("这张卡片不存在了，可能已被删除。");
    this.name = "NodeNotFoundError";
    this.nodeId = nodeId;
  }
}

export async function getNodeRow(ctx: Ctx, id: number): Promise<NodeRow> {
  const [row] = await ctx
    .db<typeof schema>()
    .select()
    .from(schema.nodes)
    .where(eq(schema.nodes.id, id))
    .limit(1);
  if (!row) throw new NodeNotFoundError(id);
  return row;
}

/** Review #417: only a genuine missing card becomes null.
 *  Database/runtime failures must surface instead of being
 *  misreported as a concurrent delete. */
export async function getNodeRowOrNull(
  ctx: Ctx,
  id: number,
): Promise<NodeRow | null> {
  try {
    return await getNodeRow(ctx, id);
  } catch (err) {
    if (err instanceof NodeNotFoundError) return null;
    throw err;
  }
}

