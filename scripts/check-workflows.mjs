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
const gateDeps = read(".github/actions/gate-deps/action.yml");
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

// Review item 11 + supply-chain round: CI and Release share
// ONE gate-dependency install via the gate-deps composite
// action (the old duplicated 12-pack npm pack lists drifted).
// The composite's pack set is pinned below; both workflows
// must use the composite and must not carry their own packs.
// Third-party actions are pinned to full commit SHAs (tag in
// trailing comment; Dependabot github-actions updates them).
const packSpecs = (text) =>
  [...text.matchAll(/npm pack (\S+) --silent/g)].map((m) => m[1]).sort();
const EXPECTED_PACKS = [
  "@tanstack/query-core@5.100.10", "@tanstack/react-query@5.100.10",
  "@types/bun@1.4.2", "@types/node@26.6.5",
  "@types/react-dom@19.2.3", "@types/react@19.2.14",
  "bun-types@1.4.2", "csstype@3.2.3",
  "drizzle-orm@0.45.2", "lucide-react@0.469.0", "react-dom@19.2.5",
  "react@19.2.5", "scheduler@0.27.0", "typescript@5.6.3",
];
if (!gateDeps) {
  problems.push(".github/actions/gate-deps/action.yml: 文件不存在或为空（两工作流共用安装步骤）");
} else if (JSON.stringify(packSpecs(gateDeps)) !== JSON.stringify(EXPECTED_PACKS)) {
  problems.push(
    `gate-deps composite 门禁依赖清单与钉死清单不一致：[${packSpecs(gateDeps).join(", ")}]（应为 [${EXPECTED_PACKS.join(", ")}]）`,
  );
}
for (const [file, text] of [
  [".github/workflows/ci.yml", ci],
  [".github/workflows/release.yml", release],
]) {
  need(file, text, "uses: ./.github/actions/gate-deps", "共用 composite 安装门禁依赖");
  if (packSpecs(text).length > 0) {
    problems.push(`${file}: 工作流内不得再复制 npm pack 清单，统一走 gate-deps composite`);
  }
  need(file, text, 'BUNDLE_BUDGET_SKIP: "1"', "CI 包体积跳过须显式声明");
  for (const m of text.matchAll(/uses:\s*([\w.-]+\/[\w./-]+)@(\S+)/g)) {
    if (!/^[0-9a-f]{40}$/.test(m[2])) {
      problems.push(`${file}: ${m[1]}@${m[2]} 未钉全长 commit SHA（标签可被移动，Dependabot 负责更新 SHA）`);
    }
  }
}

need("docs/WORKFLOWS.md", doc, ".github/workflows/ci.yml", "粘贴路径写清");
need("docs/WORKFLOWS.md", doc, ".github/workflows/release.yml", "粘贴路径写清");
need("docs/WORKFLOWS.md", doc, ".github/actions/gate-deps/action.yml", "composite 粘贴路径写清");
need("docs/WORKFLOWS.md", doc, "Workflows 权限", "说明为何需手动粘贴一次");

if (problems.length > 0) {
  console.error(`工作流护栏未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log("工作流护栏通过：CI 只读 / Release 校验 tag / Dependabot 每周");
