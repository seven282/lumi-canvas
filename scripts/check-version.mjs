// Version consistency: VERSION, package.json, APP_VERSION, CHANGELOG
// heading and both README badges must agree. Also guards README facts
// (item 35): action counts, cross-links, no hard-coded test count,
// carry rule 满 100 / "carries at 100".
import { readdirSync, readFileSync } from "node:fs";

/** @param {string} path */ const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const version = read("VERSION").trim();
const pkg = JSON.parse(read("package.json"));
const readme = read("README.md");
const readmeEn = read("README.en.md");
/** @param {string} text */ const badge = (text) => text.match(/badge\/version-(\d+\.\d+\.\d+)-/)?.[1];

const found = {
  VERSION: version,
  "package.json": pkg.version,
  APP_VERSION: read("client/src/lib/constants.ts").match(/APP_VERSION = "([^"]+)"/)?.[1],
  "CHANGELOG 最新条目": read("CHANGELOG.md").match(/^## \[([^\]]+)\]/m)?.[1],
  "README 版本徽章": badge(readme),
  "README.en 版本徽章": badge(readmeEn),
};
// Review17 #551: missing version/license/banned dep = hard fail, never silent skip.
if (!pkg.version) { console.error("package.json 缺 version"); process.exit(1); }
if (pkg.license !== "AGPL-3.0-only OR LicenseRef-Commercial") {
  console.error(`package.json license 不对：${pkg.license ?? "(缺失)"}`); process.exit(1); }
for (const banned of ["recharts", "zod"])
  if (pkg.dependencies?.[banned] || pkg.devDependencies?.[banned]) {
    console.error(`package.json 含已移除依赖 ${banned}`); process.exit(1); }
const mismatched = Object.entries(found).filter(([, v]) => v !== version);
if (!/^\d+\.\d+\.\d+$/.test(version) || mismatched.length > 0) {
  console.error("版本不一致：", found);
  process.exit(1);
}
if (/badge\/(tests|coverage)-/.test(readme + readmeEn)) {
  console.error(
    "README 出现测试数/覆盖率徽章：无门禁保证其新鲜，不要加回（实时数字看 check.mjs 输出）",
  );
  process.exit(1);
}
const problems = [];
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
{
  const eng = read("docs/ENGINEERING.md");
  for (const m of eng.matchAll(/覆盖 (\d+)\/(\d+) 个 action/g))
    if (Number(m[1]) !== actionCount || Number(m[2]) !== actionCount)
      problems.push(`docs/ENGINEERING.md 写覆盖 ${m[1]}/${m[2]} 个 action，实际 ${actionCount} 个`);
  const hdr = read("server/src/actions.ts").match(/\((\d+) actions;/);
  if (!hdr || Number(hdr[1]) !== actionCount)
    problems.push(`server/src/actions.ts 注释写 ${hdr?.[1] ?? "?"} actions，实际 ${actionCount} 个`);
  if (/需在仓库网页粘贴一次|need a one-time paste/.test(readme + readmeEn))
    problems.push("README 工作流说法与 docs/WORKFLOWS.md 脱节：远端已生效，不要写粘贴一次生效");
}
if (!readme.includes("](README.en.md)")) problems.push("README 缺少指向 README.en.md 的语言切换链接");
if (!readmeEn.includes("](README.md)")) problems.push("README.en 缺少指向 README.md 的语言切换链接");
if (/（\d+ 项）|\d+ 项测试|\d+ 个测试|bun:test，\d+ 文件/.test(readme)) {
  problems.push("README 写死了测试数量，删掉数字（实时项数看 bun test 输出）");
}
if (/\b\d+ (tests|test files)\b/.test(readmeEn)) {
  problems.push("README.en 写死了测试数量，删掉数字（实时项数看 bun test 输出）");
}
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
