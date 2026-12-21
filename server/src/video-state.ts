// Video generation state persistence (review #427): strict
// stored-data reads so a corrupt card is never cleared by a
// generation write-back.
import type { Ctx } from "@hatch/space-sdk";
import { clampData, parseDataStrict } from "./core";
import { casUpdateNodeAndTouchBoard, getNodeRow } from "./shared";

export function strictData(row: { data: string }): Record<string, string> {
  const data = parseDataStrict(row.data);
  if (data == null) throw new Error("video:corrupt-data");
  return data;
}

export async function stampGenState(
  ctx: Ctx, nodeId: number, patch: Record<string, string>,
) {
  const fresh = await getNodeRow(ctx, nodeId);
  const data = strictData(fresh);
  await casUpdateNodeAndTouchBoard(ctx, fresh, {
    data: JSON.stringify(clampData({
      ...data, ...patch, genUpdatedAt: new Date().toISOString(),
    })),
  });
  ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["activity"]] });
}

