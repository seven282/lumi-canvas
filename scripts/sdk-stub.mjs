// CI test stub for `@hatch/space-sdk` (v1.3.8).
//
// GitHub Actions cannot install the SDK (a `file:` dependency,
// not on npm), yet tests reach it transitively: server core /
// validation import `{ z }`, client image-tools imports
// `{ fileToBase64 }` from `/client`. Without the SDK, 8 test
// files errored in CI before running an assertion.
//
// ensureSdkStub materialises a minimal node_modules stub that
// re-exports tests/sdk-shim.ts — but only when no SDK package
// is installed. Locally / in the Space runtime the real SDK
// exists and this is a no-op, so tests there run against real
// zod. node_modules is gitignored: the stub is never committed
// or synced, and a later real install overwrites it.
//
// Callers: scripts/check-coverage.mjs (before spawning
// `bun test`, because module resolution for the test graph
// happens before preloads run) and tests/preload.ts (so a
// direct `bun test` in a fresh clone self-heals on re-run).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function ensureSdkStub(root) {
  const dir = join(root, "node_modules/@hatch/space-sdk");
  if (existsSync(join(dir, "package.json"))) return false;
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify(
      {
        name: "@hatch/space-sdk",
        version: "0.0.0-test-shim",
        private: true,
        type: "module",
        exports: { ".": "./index.ts", "./client": "./client.ts" },
      },
      null,
      2,
    ) + "\n",
  );
  writeFileSync(
    join(dir, "index.ts"),
    'export * from "../../../tests/sdk-shim.ts";\n',
  );
  writeFileSync(
    join(dir, "client.ts"),
    'export { fileToBase64 } from "../../../tests/sdk-shim.ts";\n',
  );
  return true;
}
