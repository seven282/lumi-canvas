// v1.7.17 public edition: flavor defaults to the original,
// the server blocks BYOK/sendToChat in public, the client
// copies prompt text instead, fetch is allowlisted, and the
// sensitive-surface gate catches regressions.
import { describe, expect, test } from "bun:test";
import { scanPublicSurface, SECRET_MODULES } from
  "../scripts/check-public.mjs";
import { PUBLIC_BUILD as CLIENT_PUBLIC } from "../client/src/lib/flavor";
import { PUBLIC_BLOCKED_ACTIONS, PUBLIC_BUILD as SERVER_PUBLIC } from
  "../server/src/flavor";
import { publicFetchAllowed } from "../client/src/lib/export-fetch";

const clean = [
  { path: "client/src/lib/flavor.ts", text: "PUBLIC_BUILD = false" },
  { path: "server/src/flavor.ts",
    text: 'PUBLIC_BUILD = false "saveAiModel" "clearAiModelKeys" "sendToChat"' },
  { path: "server/src/viewer-guard.ts", text: "PUBLIC_BLOCKED_ACTIONS" },
  { path: "client/src/components/panels/AiChatComposer.tsx",
    text: "!PUBLIC_BUILD copyTextCompat" },
  { path: "client/src/components/panels/AiComposerBar.tsx",
    text: "!PUBLIC_BUILD" },
  { path: "client/src/components/panels/VideoGenDialog.tsx",
    text: "PUBLIC_BUILD" },
  { path: "client/src/lib/export-fetch.ts", text: "publicFetchAllowed" },
  { path: "README.md", text: "badges only" },
  { path: "README.en.md", text: "badges only" },
];

describe("公开版双版本", () => {
  test("原版默认：开关关，BYOK/sendToChat 不受影响", () => {
    expect(CLIENT_PUBLIC).toBe(false);
    expect(SERVER_PUBLIC).toBe(false);
    expect(publicFetchAllowed("https://example.com/x.png")).toBe(true);
  });
  test("公开版拦截清单含填密钥与 sendToChat", () => {
    for (const a of ["listAiModels", "saveAiModel", "deleteAiModel",
      "clearAiModelKeys", "testAiModel", "sendToChat"])
      expect(PUBLIC_BLOCKED_ACTIONS.has(a)).toBe(true);
    expect(SECRET_MODULES.length).toBe(10);
  });
  test("敏感面门禁：干净树通过", () => {
    expect(scanPublicSurface(clean)).toEqual([]);
  });
  test("敏感面门禁：开关被翻/入口回潮/隔离漏引用被拦", () => {
    const flipped = clean.map((f) => f.path.endsWith("flavor.ts")
      ? { ...f, text: f.text.replace("false", "true") } : f);
    expect(scanPublicSurface(flipped).length).toBeGreaterThan(0);
    const leaked = [...clean,
      { path: "client/src/lib/evil.ts",
        text: 'import { x } from "./ai-byok";' }];
    expect(scanPublicSurface(leaked).join()).toContain("隔离清单");
    const readmeImg = clean.map((f) => f.path === "README.md"
      ? { ...f, text: "![lumi](deer.png)" } : f);
    expect(scanPublicSurface(readmeImg).join()).toContain("README");
  });
});
