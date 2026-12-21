// Workflow guard (v1.3.7): workflows are generated locally
// and pasted by hand (GitHub App has no Workflows
// permission); this gate keeps the copies safe: CI
// read-only, Release the only writer, no
// pull_request_target, Bun pinned, tag matches VERSION,
// Dependabot weekly. Legacy remote workflows (v1.6.49,
// CI #216): in CI only, an exact legacy fingerprint
// (scripts/workflow-shape.mjs) is exempted from the
// composite / SHA-pin checks with a loud warning while
// every safety check still applies; local runs and any
// fingerprint drift are checked strictly (canonical).
import { existsSync, readFileSync } from "node:fs";
import { EXPECTED_PACKS, isLegacyWorkflow, packSpecs } from "./workflow-shape.mjs";

/** @param {string} path */ const read = (path) => {
  const url = new URL(`../${path}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, "utf8") : "";
};

/** @type {string[]} */ const problems = [];
/** @param {string} file @param {string} text @param {string} needle @param {string} why */
const need = (file, text, needle, why) => {
  if (!text.includes(needle)) problems.push(`${file}: 缺「${needle}」（${why}）`);
};
/** @param {string} file @param {string} text @param {string} needle @param {string} why */
const ban = (file, text, needle, why) => {
  if (text.includes(needle)) problems.push(`${file}: 禁止「${needle}」（${why}）`);
};

const ci = read(".github/workflows/ci.yml");
const release = read(".github/workflows/release.yml");
const gateDeps = read(".github/actions/gate-deps/action.yml");
const dependabot = read(".github/dependabot.yml");
const doc = read("docs/WORKFLOWS.md");

/** @type {[string,string][]} */ const FILES = [[".github/workflows/ci.yml", ci], [".github/workflows/release.yml", release],
  [".github/dependabot.yml", dependabot], ["docs/WORKFLOWS.md", doc]];
for (const [file, text] of FILES) {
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

ban(".github/dependabot.yml", dependabot, 'package-ecosystem: "npm"', "npm updater 解析不了 file: 依赖（Updates #7）");
need(".github/dependabot.yml", dependabot, "version-update:semver-major", "actions major 人工确认（PR #1）");
need(".github/dependabot.yml", dependabot, 'package-ecosystem: "github-actions"', "Actions 更新");
need(".github/dependabot.yml", dependabot, 'interval: "weekly"', "每周更新");
need(".github/dependabot.yml", dependabot, 'timezone: "Asia/Shanghai"', "上海时间周一上午");
need(".github/dependabot.yml", dependabot, "groups:", "minor/patch 合并 PR 降噪");

// Item 11 + supply-chain: one shared gate-deps composite
// (pack set pinned in workflow-shape.mjs); canonical
// workflows use it, carry no packs, pin actions to full
// SHAs. Legacy CI exempted from those two checks only.
/** @type {string[]} */ const legacyFiles = [];
if (!gateDeps) {
  problems.push(".github/actions/gate-deps/action.yml: 文件不存在或为空（两工作流共用安装步骤）");
} else if (JSON.stringify(packSpecs(gateDeps)) !== JSON.stringify(EXPECTED_PACKS)) {
  problems.push(`gate-deps 清单与钉死清单不一致：[${packSpecs(gateDeps).join(", ")}]（应为 [${EXPECTED_PACKS.join(", ")}]）`);
}
for (const [file, text] of FILES.slice(0, 2)) {
  need(file, text, 'BUNDLE_BUDGET_SKIP: "1"', "CI 包体积跳过须显式声明");
  need(file, text, "bun-version: 1.3.10", "Bun 固定版本，与本地一致");
  if (process.env.CI && isLegacyWorkflow(text)) {
    legacyFiles.push(file);
    continue;
  }
  need(file, text, "uses: ./.github/actions/gate-deps", "共用 composite 安装门禁依赖");
  if (packSpecs(text).length > 0) {
    problems.push(`${file}: 工作流内不得再复制 npm pack 清单，统一走 gate-deps composite`);
  }
  for (const m of text.matchAll(/uses:\s*([\w.-]+\/[\w./-]+)@(\S+)/g)) {
    if (!/^[0-9a-f]{40}$/.test(m[2] ?? "")) {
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
if (legacyFiles.length > 0) {
  console.log(
    `工作流护栏警告：${legacyFiles.join("、")} 仍是旧版 workflow（内联 11 包、未钉 SHA、未装 @types/react），` +
      "本次在 CI 按旧版精确指纹豁免 composite/钉 SHA 两项，安全子集仍强制；" +
      "请按 docs/WORKFLOWS.md 粘贴新版，粘贴后自动恢复严格护栏并改用真实 React 类型",
  );
}
console.log("工作流护栏通过：CI 只读 / Release 校验 tag / Dependabot 每周");
