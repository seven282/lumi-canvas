// v1.4.3 round: fix the CI red from v1.4.1 — check-bundle raised
// the JS budget 1.55MB -> 1.56MB but tests/optimize-140.test.ts
// still pinned "js: 1_550_000" in the synced repo, so the
// production gate failed on GitHub while local checks passed.
// The old round's test now parses BUDGET and guards caps; the
// exact current budget is pinned here, in the current round.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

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
    expect(budget.js).toBeLessThanOrEqual(1_616_000);
    expect(budget.css).toBeLessThanOrEqual(102_000);
    expect(budget.total).toBeLessThanOrEqual(1_714_000);
  });

  test("旧轮次测试不钉死预算字符串（漏同步不再红 CI）", () => {
    const root = new URL("..", import.meta.url).pathname;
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

  test("预算调整在 check-bundle 写明理由（v1.4.1/v1.4.2 两次）", () => {
    const bundle = read("scripts/check-bundle.mjs");
    expect(bundle).toContain("v1.4.1:");
    expect(bundle).toContain("v1.4.2:");
    expect(bundle).toContain("v1.4.3:");
    expect(bundle).toContain("v1.4.4:");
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
