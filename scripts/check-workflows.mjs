// Workflow guard (v1.3.7): the GitHub workflows are generated
// locally and pasted into the repo by hand (the GitHub App has
// no Workflows permission), so this gate keeps the local copies
// correct and safe between pastes: CI read-only, Release the
// only writer, no pull_request_target, Bun pinned (not latest),
// tag must match VERSION, Dependabot weekly. Wired into
// check.mjs so every round maintains them automatically.
import { existsSync, readFileSync } from "node:fs";

const read = (path) =>
  existsSync(new URL(`../${path}`, import.meta.url))
    ? readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
    : "";

const problems = [];
const need = (file, text, needle, why) => {
  if (!text.includes(needle)) problems.push(`${file}: 缺「${needle}」（${why}）`);
};
const ban = (file, text, needle, why) => {
  if (text.includes(needle)) problems.push(`${file}: 禁止「${needle}」（${why}）`);
};

const ci = read(".github/workflows/ci.yml");
const release = read(".github/workflows/release.yml");
const dependabot = read(".github/dependabot.yml");
const doc = read("docs/WORKFLOWS.md");

for (const [file, text] of [
  [".github/workflows/ci.yml", ci],
  [".github/workflows/release.yml", release],
  [".github/dependabot.yml", dependabot],
  ["docs/WORKFLOWS.md", doc],
]) {
  if (!text) problems.push(`${file}: 文件不存在或为空`);
  if (file.endsWith(".yml")) {
    ban(file, text, "pull_request_target", "外部 PR 代码不带写权限运行");
    ban(file, text, "bun-version: latest", "Bun 固定版本，与本地一致");
  }
}

need(".github/workflows/ci.yml", ci, "branches: [main]", "推送 main 触发");
need(".github/workflows/ci.yml", ci, "pull_request:", "PR 触发");
need(".github/workflows/ci.yml", ci, "workflow_dispatch:", "可手动触发");
need(".github/workflows/ci.yml", ci, "contents: read", "CI 最小权限只读");
ban(".github/workflows/ci.yml", ci, "contents: write", "CI 不写仓库");
need(".github/workflows/ci.yml", ci, "concurrency:", "新推送取消旧运行");
need(".github/workflows/ci.yml", ci, "timeout-minutes:", "防挂死占额度");
need(".github/workflows/ci.yml", ci, "bun scripts/check.mjs", "与本地同一套门禁");

need(".github/workflows/release.yml", release, 'tags: ["v*.*.*"]', "tag 触发");
need(".github/workflows/release.yml", release, "contents: write", "发布 Release 需写权限");
need(".github/workflows/release.yml", release, "cat VERSION", "tag 与 VERSION 校验");
need(".github/workflows/release.yml", release, "bun scripts/check.mjs", "发布前全门禁");
need(".github/workflows/release.yml", release, "CHANGELOG.md", "说明取自 CHANGELOG");
need(".github/workflows/release.yml", release, "gh release", "用自带 gh 发布");
ban(".github/workflows/release.yml", release, "softprops/", "不引入第三方发布 action");

need(".github/dependabot.yml", dependabot, 'package-ecosystem: "npm"', "npm 依赖更新");
need(".github/dependabot.yml", dependabot, 'package-ecosystem: "github-actions"', "Actions 更新");
need(".github/dependabot.yml", dependabot, 'interval: "weekly"', "每周更新");
need(".github/dependabot.yml", dependabot, 'timezone: "Asia/Shanghai"', "上海时间周一上午");
need(".github/dependabot.yml", dependabot, "groups:", "minor/patch 合并 PR 降噪");

// Review item 11: CI and Release must install the same gate
// dependencies. Release once lacked typescript + @types/bun, so
// check-typecheck silently skipped on the publish path while
// check.mjs still printed "全部检查通过". Compare the exact
// `npm pack <pkg>@<version>` sets, and require the explicit
// bundle-budget skip declaration in both (CI cannot build the
// file: dependencies; the skip must be declared, not silent).
// v1.6.37: the set is pinned below — the old 3-pack set
// never passed in CI (missing bun-types/@types/node and
// the behaviour tests' react/lucide/react-query).
const packSpecs = (text) =>
  [...text.matchAll(/npm pack (\S+) --silent/g)].map((m) => m[1]).sort();
const ciPacks = packSpecs(ci);
const releasePacks = packSpecs(release);
const EXPECTED_PACKS = [
  "@tanstack/query-core@5.100.10", "@tanstack/react-query@5.100.10",
  "@types/bun@1.4.2", "@types/node@26.6.5", "bun-types@1.4.2",
  "drizzle-orm@0.45.2", "lucide-react@0.469.0", "react-dom@19.2.5",
  "react@19.2.5", "scheduler@0.27.0", "typescript@5.6.3",
];
for (const [file, packs] of [
  [".github/workflows/ci.yml", ciPacks],
  [".github/workflows/release.yml", releasePacks],
]) {
  if (JSON.stringify(packs) !== JSON.stringify(EXPECTED_PACKS)) {
    problems.push(
      `${file}: 门禁依赖清单与钉死清单不一致：[${packs.join(", ")}]（应为 [${EXPECTED_PACKS.join(", ")}]，见 v1.6.37 说明）`,
    );
  }
}
if (JSON.stringify(ciPacks) !== JSON.stringify(releasePacks)) {
  problems.push(
    `ci.yml 与 release.yml 安装依赖不一致：CI [${ciPacks.join(", ")}] vs Release [${releasePacks.join(", ")}]（两边须装同一套门禁依赖）`,
  );
}
for (const [file, text] of [
  [".github/workflows/ci.yml", ci],
  [".github/workflows/release.yml", release],
]) {
  need(file, text, 'BUNDLE_BUDGET_SKIP: "1"', "CI 包体积跳过须显式声明");
}

need("docs/WORKFLOWS.md", doc, ".github/workflows/ci.yml", "粘贴路径写清");
need("docs/WORKFLOWS.md", doc, ".github/workflows/release.yml", "粘贴路径写清");
need("docs/WORKFLOWS.md", doc, "Workflows 权限", "说明为何需手动粘贴一次");

if (problems.length > 0) {
  console.error(`工作流护栏未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log("工作流护栏通过：CI 只读 / Release 校验 tag / Dependabot 每周");
