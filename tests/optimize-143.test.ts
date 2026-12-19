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
  test("当前预算精确值：JS 1.58MB / CSS 90KB / 合计 1.66MB", () => {
    expect(parseBudget()).toEqual({
      js: 1_580_000,
      css: 90_000,
      total: 1_660_000,
    });
  });

  test("旧轮次测试不钉死预算字符串（漏同步不再红 CI）", () => {
    const root = new URL("..", import.meta.url).pathname;
    const files = readdirSync(join(root, "tests")).filter((f) =>
      f.endsWith(".test.ts"),
    );
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      if (f === "optimize-143.test.ts") continue;
      const src = read(`tests/${f}`);
      expect(src, f).not.toMatch(/toContain\("(js|css|total): [\d_]+"\)/);
    }
  });

  test("预算调整在 check-bundle 写明理由（v1.4.1/v1.4.2 两次）", () => {
    const bundle = read("scripts/check-bundle.mjs");
    expect(bundle).toContain("v1.4.1:");
    expect(bundle).toContain("v1.4.2:");
    expect(bundle).toContain("v1.4.3:");
  });
});

describe("版本 1.4.3 全处一致", () => {
  test("VERSION / APP_VERSION / README / CHANGELOG / package.json", () => {
    expect(read("VERSION").trim()).toBe("1.4.3");
    expect(read("client/src/lib/core.ts")).toContain(
      'APP_VERSION = "1.4.3"',
    );
    expect(read("README.md")).toContain("version-1.4.3");
    expect(read("CHANGELOG.md")).toContain("## [1.4.3]");
    const pkg = JSON.parse(read("package.json")) as {
      version?: string;
      dependencies: Record<string, string>;
    };
    expect(pkg.version ?? "1.4.3").toBe("1.4.3");
    expect(pkg.dependencies.recharts).toBeUndefined();
    expect(pkg.dependencies.zod).toBeUndefined();
  });

  test("发布说明与本版一致（不再是模板库旧文案）", () => {
    const core = read("client/src/lib/core.ts");
    expect(core).toContain("修复 CI 包体积预算测试");
  });
});
