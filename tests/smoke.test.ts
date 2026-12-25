// E2E smoke (static layer, v1.1.0): the boot path, action
// registry and migrations are intact. The live layer is the
// Space audit probe (real browser, desktop + phone) run on every
// build; this file catches structural breakage in CI where no
// browser/runtime is available.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");


describe("boot smoke", () => {
  test("index.html has boot fallback, viewport and root mount", () => {
    const html = read("client/index.html");
    expect(html).toContain("data-generated-space-root");
    expect(html).toContain("打开画布中");
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('lang="zh-CN"');
  });

  test("main.tsx mounts App inside error boundary + query provider", () => {
    const main = read("client/src/main.tsx");
    expect(main).toContain("BootErrorBoundary");
    expect(main).toContain("QueryClientProvider");
    expect(main).toContain("installGlobalErrorReporting");
    expect(main).toContain("./styles/index.css");
  });

  test("App is composition: chrome + hooks, no inline panels", () => {
    const app = read("client/src/App.tsx");
    expect(read("client/src/components/chrome/AppShell.tsx")).toContain('data-app-mounted="true"');
    expect(app).toContain("./components/chrome/AppShell");
    expect(app).toContain("./hooks/useCanvasUiState");
  });
});

describe("action registry smoke", () => {
  const domains = ["boards", "boards-viewport", "boards-snapshots", "nodes", "nodes-edges", "nodes-clone", "media", "generation", "generation-place", "library", "ai", "ai-ui", "ops", "ops-trash", "bookmarks", "subject-assets", "ai-models", "import-cards"];

  test("every action has description + request schema (input boundary)", () => {
    let total = 0;
    for (const domain of domains) {
      const src = read(`server/src/actions/${domain}.ts`);
      const actions = (src.match(/defineAction\(\{/g) ?? []).length;
      const descriptions = (src.match(/description:/g) ?? []).length;
      const requests = (src.match(/request: z\.object/g) ?? []).length;
      const responses = (src.match(/response:/g) ?? []).length;
      expect(descriptions).toBe(actions);
      expect(requests).toBe(actions);
      expect(responses).toBe(actions);
      total += actions;
    }
    expect(total).toBe(79); // all domains incl. subject-assets + ai-models + import-cards
  });

  test("entry merges all domains; API docs list every action", () => {
    const entry = read("server/src/actions.ts");
    // ai-ui merges through ai.ts (v1.4.0 split), not the entry.
    for (const domain of domains.filter((d) => d !== "ai-ui")) {
      expect(entry).toContain(`./actions/${domain}`);
    }
    const apiDoc = read("docs/API.md");
    for (const name of ["getWorkspace", "getBoard", "getHealth", "reportOps"]) {
      expect(apiDoc).toContain(`\`${name}\``);
    }
  });
});

describe("data layer smoke", () => {
  test("migrations are sequential and schema tables exist", () => {
    const files = readdirSync(join(root, "drizzle"))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    expect(files.length).toBeGreaterThanOrEqual(8);
    files.forEach((f, i) => {
      expect(f.startsWith(String(i + 1).padStart(4, "0"))).toBe(true);
    });
    const schema = read("server/src/schema.ts");
    for (const table of [
      "boards", "nodes", "edges", "snapshots", "generations",
      "cardTemplates", "viewBookmarks", "trashItems",
      "activityLog", "opsLog",
    ]) {
      expect(schema).toContain(`export const ${table}`);
    }
  });

  test("engineering gates and docs are in place", () => {
    for (const f of [
      "scripts/check.mjs",
      "scripts/lint.mjs",
      "scripts/format-check.mjs",
      "scripts/check-deps.mjs",
      "scripts/check-coverage.mjs",
      "scripts/check-bundle.mjs",
      "scripts/check-migrations.mjs",
      "scripts/gen-api-docs.mjs",
      "docs/ENGINEERING.md",
      "docs/API.md",
      "docs/RUNBOOK.md",
      "docs/COMPONENTS.md",
      ".editorconfig",
      ".prettierrc.json",
      ".githooks/pre-commit",
      ".github/dependabot.yml",
      ".github/workflows/ci.yml",
    ]) {
      expect(existsSync(join(root, f))).toBe(true);
    }
  });
});
