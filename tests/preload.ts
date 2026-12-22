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
// Probe fetch wrapper first: client/src/api.ts captures
// globalThis.fetch at load (via i18n below), and probe tests
// route it to the rich stub while a fake DOM is installed.
import "./probe-media";

ensureSdkStub(new URL("..", import.meta.url).pathname);

// Review17 #570: glossary is server-delivered in production;
// tests register it directly so translateText stays sync.
import { registerGlossary } from "../client/src/lib/i18n";
import { GLOSSARY_A } from "../server/src/i18n-glossary";
import { GLOSSARY_B } from "../server/src/i18n-glossary2";
import { GLOSSARY_C } from "../server/src/i18n-glossary3";
import { GLOSSARY_D } from "../server/src/i18n-glossary4";
import { GLOSSARY_E } from "../server/src/i18n-glossary5";
import { GLOSSARY_F } from "../server/src/i18n-glossary6";
registerGlossary([GLOSSARY_A, GLOSSARY_B, GLOSSARY_C, GLOSSARY_D, GLOSSARY_E, GLOSSARY_F]);
