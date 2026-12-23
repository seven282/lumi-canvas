// Workflow generation guard (v1.3.7): CI / Release /
// Dependabot files exist with safe triggers and permissions,
// and the check-workflows gate passes. The files are pasted
// into GitHub by hand once (App lacks Workflows permission),
// so these tests keep the local source of truth correct.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { read, root } from "./source-read";
import {
  isLegacyWorkflow,
  LEGACY_PACKS,
} from "../scripts/workflow-shape.mjs";

const ci = read(".github/workflows/ci.yml");
const release = read(".github/workflows/release.yml");
const dependabot = read(".github/dependabot.yml");

describe("CI workflow", () => {
  test("triggers on push to main, PR and manual dispatch", () => {
    expect(ci).toContain("branches: [main]");
    expect(ci).toContain("pull_request:");
    expect(ci).toContain("workflow_dispatch:");
  });

  test("read-only, cancellable, timed out, same gate as local", () => {
    expect(ci).toContain("contents: read");
    expect(ci).not.toContain("contents: write");
    expect(ci).toContain("cancel-in-progress: true");
    expect(ci).toContain("timeout-minutes:");
    expect(ci).toContain("bun scripts/check.mjs");
  });
});

describe("Release workflow", () => {
  test("tag trigger, tag must match VERSION, full gate first", () => {
    expect(release).toContain('tags: ["v*.*.*"]');
    expect(release).toContain("cat VERSION");
    expect(release).toContain("bun scripts/check.mjs");
    expect(release).toContain("cancel-in-progress: false");
  });

  test("notes from CHANGELOG, published with built-in gh", () => {
    expect(release).toContain("CHANGELOG.md");
    expect(release).toContain("gh release create");
    expect(release).toContain("gh release edit");
    expect(release).not.toContain("softprops/");
  });
});

describe("Dependabot + safety invariants", () => {
  test("weekly actions updates only, grouped, Shanghai time", () => {
    // npm ecosystem off (v1.6.54): file: deps break the
    // updater (Updates #7); actions major ignored (PR #1).
    expect(dependabot).not.toContain('package-ecosystem: "npm"');
    expect(dependabot).toContain("version-update:semver-major");
    expect(dependabot).toContain('package-ecosystem: "github-actions"');
    expect(dependabot).toContain('interval: "weekly"');
    expect(dependabot).toContain('timezone: "Asia/Shanghai"');
    expect(dependabot).toContain("groups:");
  });

  test("no pull_request_target, Bun pinned not latest", () => {
    for (const text of [ci, release, dependabot]) {
      expect(text).not.toContain("pull_request_target");
      expect(text).not.toContain("bun-version: latest");
    }
    expect(ci).toContain("bun-version: 1.4.4");
    expect(release).toContain("bun-version: 1.4.4");
  });

  test("Bun pin matches packageManager and the running toolchain (v1.6.99)", () => {
    // CI #413 root cause: floors were measured with local
    // bun 1.4.4 lcov, but CI pinned 1.3.10 whose lcov counts
    // type-annotation lines as executable DA rows (0 hits),
    // inflating every denominator ~8% (total 87.34% vs
    // 95.03% in the same isolated CI simulation). The pin,
    // packageManager and the bun running the gate must be
    // one version; upgrading bun means re-measuring floors
    // in the same round, never silently drifting.
    const pkg = JSON.parse(read("package.json")) as {
      packageManager?: string;
    };
    expect(pkg.packageManager).toBe("bun@1.4.4");
    expect(Bun.version).toBe("1.4.4");
  });

  test("check-workflows gate is wired into check.mjs and passes", () => {
    expect(read("scripts/check.mjs")).toContain("check-workflows.mjs");
    const run = spawnSync("bun", ["scripts/check-workflows.mjs"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("工作流护栏通过");
  });

  test("gate dependency packs pinned and identical (v1.6.37)", () => {
    const packs = (text: string) =>
      [...text.matchAll(/npm pack (\S+) --silent/g)].map((m) => m[1]).sort();
    // The old 3-pack set never passed in CI: bun-types +
    // @types/node (typecheck subset) and react/lucide/
    // react-query (behaviour tests) were missing.
    // Canonical shape: one shared gate-deps composite,
    // workflows carry no packs. Until the owner pastes the
    // canonical workflows, the remote repo runs the exact
    // legacy fingerprint (inline 11-pack list, v1.6.49 /
    // CI #216); assert that shape precisely instead of
    // pretending it is canonical. Any other shape fails.
    for (const text of [ci, release]) {
      if (isLegacyWorkflow(text)) {
        expect(packs(text)).toEqual(LEGACY_PACKS);
        expect(text).toContain('BUNDLE_BUDGET_SKIP: "1"');
      } else {
        expect(packs(text)).toEqual([]);
        expect(text).toContain("uses: ./.github/actions/gate-deps");
      }
    }
    const gateDeps = read(".github/actions/gate-deps/action.yml");
    for (const spec of [
      "bun-types@1.4.2",
      "@types/node@26.6.5",
      "react@19.2.5",
      "react-dom@19.2.5",
      "scheduler@0.27.0",
      "lucide-react@0.469.0",
      "@tanstack/react-query@5.100.10",
      "@tanstack/query-core@5.100.10",
      "@types/react@19.2.14",
      "@types/react-dom@19.2.3",
      "csstype@3.2.3",
    ]) {
      expect(packs(gateDeps)).toContain(spec);
    }
  });

  test("paste-once instructions documented", () => {
    const doc = read("docs/WORKFLOWS.md");
    expect(doc).toContain(".github/workflows/ci.yml");
    expect(doc).toContain(".github/workflows/release.yml");
    expect(doc).toContain("Workflows 权限");
  });
});
