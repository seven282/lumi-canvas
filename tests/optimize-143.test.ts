// v1.4.3 round: fix the CI red from v1.4.1 — check-bundle raised
// the JS budget 1.55MB -> 1.56MB but tests/optimize-140.test.ts
// still pinned "js: 1_550_000" in the synced repo, so the
// production gate failed on GitHub while local checks passed.
// The old round's test now parses BUDGET and guards caps; the
// exact current budget is pinned here, in the current round.
import { describe, expect, test } from "bun:test";
import { read, root } from "./source-read";
import { readdirSync } from "node:fs";
import { join } from "node:path";


const parseBudget = () => {
  const bundle = read("scripts/check-bundle.mjs");
  const m = bundle.match(
    /const BUDGET = \{ js: ([\d_]+), css: ([\d_]+), total: ([\d_]+) \}/,
  );
  const num = (s: string | undefined) =>
    Number((s ?? "0").replaceAll("_", ""));
  return { js: num(m?.[1]), css: num(m?.[2]), total: num(m?.[3]) };
};

describe("CI 修复：包体积预算不再钉死旧字符串", () => {
  test("预算守上限（精确值钉在本轮 optimize-144）", () => {
    const budget = parseBudget();
    expect(budget.js).toBeLessThanOrEqual(1_715_000);
    expect(budget.css).toBeLessThanOrEqual(112_000);
    expect(budget.total).toBeLessThanOrEqual(1_823_500);
  });

  test("旧轮次测试不钉死预算字符串（漏同步不再红 CI）", () => {
        const files = readdirSync(join(root, "tests")).filter((f) =>
      f.endsWith(".test.ts"),
    );
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      if (f === "optimize-144.test.ts") continue;
      const src = read(`tests/${f}`);
      expect(src, f).not.toMatch(/toContain\("(js|css|total): [\d_]+"\)/);
    }
  });

  test("预算调整理由可追溯（v1.7.10 历史注释精简，步进史在 CHANGELOG）", () => {
    const bundle = read("scripts/check-bundle.mjs");
    expect(bundle).toContain("remove weight, not raise silently");
    expect(bundle).toContain("history lives in CHANGELOG");
    expect(read("CHANGELOG.md")).toContain("v1.4.1");
  });
});

describe("版本全处一致（以 VERSION 为准，v1.4.4 起动态校验）", () => {
  test("VERSION / APP_VERSION / README / CHANGELOG / package.json", () => {
    const version = read("VERSION").trim();
    expect(read("client/src/lib/constants.ts")).toContain(
      `APP_VERSION = "${version}"`,
    );
    expect(read("README.md")).toContain(`version-${version}`);
    expect(read("CHANGELOG.md")).toContain(`## [${version}]`);
    const pkg = JSON.parse(read("package.json")) as {
      version?: string;
      dependencies: Record<string, string>;
    };
    expect(pkg.version ?? version).toBe(version);
    expect(pkg.dependencies.recharts).toBeUndefined();
    expect(pkg.dependencies.zod).toBeUndefined();
  });
});
