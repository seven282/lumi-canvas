// bun test preload (wired in bunfig.toml [test], v1.3.8).
//
// In CI the real `@hatch/space-sdk` cannot be installed (a
// `file:` dependency, not on npm); scripts/sdk-stub.mjs then
// materialises a node_modules stub re-exporting
// tests/sdk-shim.ts. The gate (scripts/check-coverage.mjs)
// does this before spawning `bun test` because test-graph
// module resolution precedes preloads; this preload call
// makes a direct `bun test` in a fresh clone self-heal too.
// When the real SDK is installed both calls are no-ops.
import { ensureSdkStub } from "../scripts/sdk-stub.mjs";

ensureSdkStub(new URL("..", import.meta.url).pathname);
