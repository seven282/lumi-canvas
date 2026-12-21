// Version consistency: VERSION, package.json, APP_VERSION in
// client/src/lib/constants.ts, the newest CHANGELOG heading and the
// README version badges (Chinese README.md + English
// README.en.md, v1.6.38) must agree, so every release syncs
// both GitHub READMEs. Also guards README facts that drifted
// silently (review item 35): action counts in both languages
// match the defineAction registry and docs/API.md, the two
// READMEs link to each other, no hard-coded test count, and
// the carry rule stated as 满 100 / "carries at 100".
import { readdirSync, readFileSync } from "node:fs";

/** @param {string} path */ const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const version = read("VERSION").trim();
const pkg = JSON.parse(read("package.json"));
const readme = read("README.md");
const readmeEn = read("README.en.md");
/** @param {string} text */ const badge = (text) => text.match(/badge\/version-(\d+\.\d+\.\d+)-/)?.[1];

const found = {
  VERSION: version,
  // package.json is rewritten by the Space runtime on build and
  // may carry no version locally; when present it must match.
  ...(pkg.version ? { "package.json": pkg.version } : {}),
  APP_VERSION: read("client/src/lib/constants.ts").match(/APP_VERSION = "([^"]+)"/)?.[1],
  "CHANGELOG 最新条目": read("CHANGELOG.md").match(/^## \[([^\]]+)\]/m)?.[1],
  "README 版本徽章": badge(readme),
  "README.en 版本徽章": badge(readmeEn),
};
const mismatched = Object.entries(found).filter(([, v]) => v !== version);
if (!/^\d+\.\d+\.\d+$/.test(version) || mismatched.length > 0) {
  console.error("版本不一致：", found);
  process.exit(1);
}
// Review item 28: README test-count / coverage badges had no
// gate keeping them fresh and drifted silently. They were
// removed; this guard stops them coming back without a
// freshness gate. Live numbers: `bun scripts/check.mjs`.
if (/badge\/(tests|coverage)-/.test(readme + readmeEn)) {
  console.error(
    "README 出现测试数/覆盖率徽章：无门禁保证其新鲜，不要加回（实时数字看 check.mjs 输出）",
  );
  process.exit(1);
}
const problems = [];
// Action count: registry vs generated API docs vs every
// "N 个 action" / "N actions" claim in the two READMEs.
let actionCount = 0;
for (const file of readdirSync(new URL("../server/src/actions", import.meta.url))) {
  if (!file.endsWith(".ts")) continue;
  actionCount += (read(`server/src/actions/${file}`).match(/defineAction\(\{/g) ?? []).length;
}
const apiDocCount = Number(read("docs/API.md").match(/共 (\d+) 个 action/)?.[1]);
if (apiDocCount !== actionCount) {
  problems.push(
    `docs/API.md 写 ${apiDocCount} 个 action，注册表实际 ${actionCount} 个（跑 bun scripts/gen-api-docs.mjs）`,
  );
}
for (const m of readme.matchAll(/(\d+) 个 action/g)) {
  if (Number(m[1]) !== actionCount) problems.push(`README 写 ${m[1]} 个 action，实际 ${actionCount} 个`);
}
for (const m of readmeEn.matchAll(/(\d+) actions?\b/g)) {
  if (Number(m[1]) !== actionCount) problems.push(`README.en 写 ${m[1]} actions，实际 ${actionCount} 个`);
}
// Bilingual pair (v1.6.38): each README links to the other at
// the top, so neither language becomes a stale orphan.
if (!readme.includes("](README.en.md)")) problems.push("README 缺少指向 README.en.md 的语言切换链接");
if (!readmeEn.includes("](README.md)")) problems.push("README.en 缺少指向 README.md 的语言切换链接");
// No hard-coded test counts: they drift every round and no
// gate can keep them fresh (live number: check.mjs output).
if (/（\d+ 项）|\d+ 项测试|\d+ 个测试|bun:test，\d+ 文件/.test(readme)) {
  problems.push("README 写死了测试数量，删掉数字（实时项数看 bun test 输出）");
}
if (/\b\d+ (tests|test files)\b/.test(readmeEn)) {
  problems.push("README.en 写死了测试数量，删掉数字（实时项数看 bun test 输出）");
}
// Version carry rule: patch carries at 100 (1.6.99 -> 1.7.0).
if (!readme.includes("满 100") || /满 10(?!0)/.test(readme)) {
  problems.push("README 版本进位规则须写「满 100 进次版本」，不要写旧的满 10");
}
if (!readmeEn.includes("carries at 100")) {
  problems.push("README.en 版本进位规则须写 patch carries at 100");
}
if (problems.length > 0) {
  console.error("README 与代码脱节：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
// Domain-file list freshness: README architecture section
// names every server/src/actions domain file; a new split
// file must be listed in both READMEs in the same round.
{
  const domains = readdirSync(new URL("../server/src/actions", import.meta.url))
    .filter((f) => f.endsWith(".ts"))
    .map((f) => f.replace(/\.ts$/, ""));
  for (const [label, text] of /** @type {[string,string][]} */ ([["README", readme], ["README.en", readmeEn]])) {
    for (const d of domains) {
      if (!text.includes(d)) {
        problems.push(`${label} 架构清单漏域文件 ${d}（actions/ 实际 ${domains.length} 个）`);
      }
    }
  }
}
if (problems.length > 0) {
  console.error("README 与代码脱节：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`版本一致：v${version}（action ${actionCount} 个，README 数字与域文件清单与代码一致）`);
