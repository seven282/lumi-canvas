// BYOK DNS re-check wiring (review item 108): action code
// holds only the generated descriptor; the lookup itself runs
// in the privileged bundle (server/src/privileged.ts).
import type { Ctx } from "@hatch/space-sdk";
import { privilegedContracts } from "@space/privileged";

/** Declare on every action that may call a BYOK endpoint. */
export const byokPrivileged = [privilegedContracts.resolveHost];


/** resolveFn for callByokChat, backed by ctx.executePrivileged. */
export function byokResolveFn(
  ctx: Ctx,
): (host: string) => Promise<string[]> {
  return async (host) =>
    (await ctx.executePrivileged(privilegedContracts.resolveHost, { host }))
      .addresses;
}
