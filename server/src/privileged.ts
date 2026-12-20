// Host-only capabilities (BYOK SSRF guard, review item 108):
// DNS resolution for the pre-call rebinding check lives here
// because action code must stay portable (no node: imports).
// Action code imports only the generated descriptors from
// "@space/privileged" and calls ctx.executePrivileged.
import { lookup } from "node:dns/promises";
import {
  definePrivilegedContracts,
  definePrivilegedHandlers,
  z,
} from "@hatch/space-sdk";

export const privilegedContracts = definePrivilegedContracts({
  resolveHost: {
    request: z.object({ host: z.string().min(1).max(253) }),
    response: z.object({ addresses: z.array(z.string()).max(64) }),
    timeoutMs: 10_000,
  },
});

export const privilegedHandlers = definePrivilegedHandlers(
  privilegedContracts,
  {
    resolveHost: async ({ host }) => {
      const rows = await lookup(host, { all: true });
      return { addresses: rows.map((row) => row.address).slice(0, 64) };
    },
  },
);
