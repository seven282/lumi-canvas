// One-command production gate (v1.1.0): version consistency,
// lint, typecheck, format, dependency hygiene, API-docs
// freshness, bundle budget and the full test suite with
// coverage floor. This is what the pre-commit hook and CI run.
// Typecheck is full client+server: real SDK types locally,
// in-repo React/SDK type shims in CI (SDK is file:-only there)
// — see scripts/check-typecheck.mjs.
import { spawnSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
/** @type {[string,string[]][]} */ const steps = [
  ["版本一致性", ["scripts/check-version.mjs"]],
  ["lint", ["scripts/lint.mjs"]],
  ["typecheck", ["scripts/check-typecheck.mjs"]],
  ["令牌覆盖", ["scripts/check-tokens.mjs"]],
  ["format", ["scripts/format-check.mjs"]],
  ["依赖卫生", ["scripts/check-deps.mjs"]],
  ["资产防泄漏", ["scripts/check-leak.mjs"]],
  ["工作流护栏", ["scripts/check-workflows.mjs"]],
  ["shim 漂移", ["scripts/check-shim-drift.mjs"]],
  ["迁移备份表", ["scripts/check-migrations.mjs"]],
  ["API 文档新鲜度", ["scripts/gen-api-docs.mjs", "--check"]],
  ["性能预算", ["scripts/check-bundle.mjs"]],
  ["测试 + 覆盖率", ["scripts/check-coverage.mjs"]],
];

for (const [label, args] of steps) {
  console.log(`\n== ${label} ==`);
  const run = spawnSync("bun", args, { cwd: root, stdio: "inherit" });
  if (run.status !== 0) {
    console.error(`\n检查未通过：${label}`);
    process.exit(run.status ?? 1);
  }
}
console.log("\n全部检查通过");
