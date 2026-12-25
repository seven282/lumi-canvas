// One-command production gate (v1.1.0): version consistency, lint,
// typecheck, format, dependency hygiene, API-docs freshness, bundle
// budget and the full test suite with coverage floor (pre-commit
// and CI run this). Typecheck: real SDK types locally, in-repo
// shims in CI — see scripts/check-typecheck.mjs. Steps stream with
// a bounded tail; CI failure writes summary + error annotation.
import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname;
/** @type {[string,string[]][]} */ const steps = [
  ["版本一致性", ["scripts/check-version.mjs"]], ["lint", ["scripts/lint.mjs"]], ["typecheck", ["scripts/check-typecheck.mjs"]],
  ["令牌覆盖", ["scripts/check-tokens.mjs"]], ["format", ["scripts/format-check.mjs"]], ["依赖卫生", ["scripts/check-deps.mjs"]],
  ["资产防泄漏", ["scripts/check-leak.mjs"]], ["公开版敏感面", ["scripts/check-public.mjs"]], ["工作流护栏", ["scripts/check-workflows.mjs"]], ["shim 漂移", ["scripts/check-shim-drift.mjs"]],
  ["迁移备份表", ["scripts/check-migrations.mjs"]], ["API 文档新鲜度", ["scripts/gen-api-docs.mjs", "--check"]],
  ["性能预算", ["scripts/check-bundle.mjs"]], ["测试 + 覆盖率", ["scripts/check-coverage.mjs"]],
];
for (const [label, args] of steps) {
  console.log(`\n== ${label} ==`);
  let tail = "";
  const status = await new Promise((resolve) => {
    const child = spawn("bun", args, { cwd: root });
    const keep = (/** @type {Buffer} */ d, /** @type {NodeJS.WriteStream} */ out) => { out.write(d); tail = (tail + d.toString()).slice(-262144); };
    child.stdout.on("data", (d) => keep(d, process.stdout)); child.stderr.on("data", (d) => keep(d, process.stderr));
    child.on("error", () => resolve(1)); child.on("close", (code) => resolve(code ?? 1));
  });
  if (status !== 0) {
    console.error(`\n检查未通过：${label}`);
    const key = tail.split("\n").filter((l) => /\(fail\)|未通过|低于|error/i.test(l)).slice(-30);
    const sum = process.env.GITHUB_STEP_SUMMARY;
    if (sum) appendFileSync(sum, `\n- 门禁失败步：${label}\n\n\`\`\`\n${key.join("\n")}\n\`\`\`\n`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=门禁失败 ${label}::${key.join("%0A").slice(0, 900)}`);
    process.exit(1);
  }
}
console.log("\n全部检查通过");
