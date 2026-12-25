// API docs generator (v1.1.0): docs/API.md is generated from the
// defineAction descriptions in server/src/actions/*.ts — never
// hand-edit it. `bun scripts/gen-api-docs.mjs` rewrites it;
// `--check` fails when it is stale (CI / pre-commit gate).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const DOMAINS = [
  ["boards", "项目与版本"], ["boards-viewport", "视口切片"],
  ["boards-snapshots", "版本快照"],
  ["nodes", "卡片"],
  ["nodes-edges", "卡片连线"], ["nodes-flow", "节点分离与连线改指向"],
  ["nodes-clone", "卡片复制与连线插入"],
  ["media", "图片与媒体"],
  ["generation", "AI 生成"],
  ["generation-place", "生成结果落卡"],
  ["library", "素材库与模板"],
  ["ai", "AI 助手"],
  ["ai-ui", "UI 设计 AI"],
  ["bookmarks", "书签视角"],
  ["subject-assets", "主体资产包"],
  ["ops", "运行状态与健康检查"],
  ["ops-trash", "回收站"],
  ["ai-models", "自有 AI 模型（BYOK）"], ["import-cards", "批量导入卡片"],
  ["video-gen", "图生视频（BYOK）"], ["video-final", "成片回填"],
  ["i18n", "双语词表"],
];

// v1.6.16: ai-ui/bookmarks/subject-assets were missing here, so
// 11 of 69 actions had no docs and the freshness gate still
// passed. Fail loudly when a new action file is not listed.
const listed = new Set(DOMAINS.map(([d]) => `${d}.ts`));
// Helper modules under actions/ with no defineAction of their
// own (split-out placement logic); anything else must register.
const HELPER_FILES = new Set(["subject-aux.ts"]);
for (const file of readdirSync(join(root, "server/src/actions"))) {
  if (file.endsWith(".ts") && !listed.has(file) && !HELPER_FILES.has(file)) {
    console.error(`server/src/actions/${file} 未登记在 gen-api-docs DOMAINS，API 文档会漏掉它`);
    process.exit(1);
  }
}

let total = 0;
const sections = [];
for (const [domain, title] of DOMAINS) {
  const src = readFileSync(join(root, `server/src/actions/${domain}.ts`), "utf8");
  const rows = [];
  const re =
    /^\s{2}(\w+): defineAction\(\{\s*\n(?:\s*privileged:[^\n]*\n)?\s*description:\s*(?:"([^"]*)"|\n\s*"([^"]*)")/gm;
  for (const m of src.matchAll(re)) {
    rows.push(`| \`${m[1]}\` | ${m[2] ?? m[3]} |`);
    total += 1;
  }
  const declared = (src.match(/defineAction\(\{/g) ?? []).length;
  if (rows.length !== declared) {
    console.error(
      `${domain}.ts: ${declared} 个 action 只解析到 ${rows.length} 个描述，检查 description 写法`,
    );
    process.exit(1);
  }
  sections.push(
    `## ${title}（\`server/src/actions/${domain}.ts\`）\n\n| Action | 说明 |\n| --- | --- |\n${rows.join("\n")}`,
  );
}

const doc = `# API 文档（自动生成）

> 本文件由 \`bun scripts/gen-api-docs.mjs\` 从
> \`server/src/actions/*.ts\` 的 defineAction 描述生成，不要手改。
> 每个 action 的请求/响应 schema 以源码为准（Zod 校验在服务端
> 边界执行）；客户端经 \`client/src/api.ts\` 类型化调用。

共 ${total} 个 action，按域拆分：

${sections.join("\n\n")}
`;

const path = join(root, "docs/API.md");
if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(path, "utf8");
  } catch {
    /* missing counts as stale */
  }
  if (current !== doc) {
    console.error("docs/API.md 已过期，跑 bun scripts/gen-api-docs.mjs 重新生成");
    process.exit(1);
  }
  console.log(`API 文档最新：${total} 个 action`);
} else { writeFileSync(path, doc); console.log(`docs/API.md 已生成：${total} 个 action`); }
