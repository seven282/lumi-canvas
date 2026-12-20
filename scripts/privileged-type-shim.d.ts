// CI-only type shim for "@space/privileged" (v1.6.46).
//
// Locally the build generates server/.generated/
// privileged.contract.ts from server/src/privileged.ts and the
// tsconfigs path-map "@space/privileged" to it; that generated
// file is not in the GitHub repo, so a CI clone cannot resolve
// the module. check-typecheck.mjs maps it here instead when no
// generated contract exists. Keep this shape in step with
// server/src/privileged.ts: same contract names, same request
// and response payloads (schema refinements like min/max live
// in the real contract and are checked locally).
import type { PrivilegedContract, z } from "@hatch/space-sdk";

export declare const privilegedContracts: {
  readonly resolveHost: PrivilegedContract<
    "resolveHost",
    z.Schema<{ host: string }>,
    z.Schema<{ addresses: string[] }>
  >;
};
