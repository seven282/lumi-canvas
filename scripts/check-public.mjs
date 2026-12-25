// Public-edition sensitive-surface gate (v1.7.18): the public
// edition keeps BYOK + sendToChat (empty shipped config, own
// key in own Space, masked, author cannot see it; sends to
// own chat) but drops custom baseUrl — preset vendors at
// fixed official addresses, enforced server-side. This gate
// proves that contract on the source tree; runs in check.mjs.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** [path, needle, label] that must be present.
 *  @type {[string, string, string][]} */
const NEEDS = [
  ["client/src/lib/flavor.ts", "PUBLIC_BUILD = false", "原版默认"],
  ["server/src/flavor.ts", "PUBLIC_BUILD = false", "原版默认"],
  ["server/src/flavor.ts", "PUBLIC_BLOCKED_ACTIONS = new Set<string>([])",
    "公开版不拦截 BYOK/sendToChat"],
  ["server/src/viewer-guard.ts", "PUBLIC_BLOCKED_ACTIONS", "拦截清单接线"],
  ["server/src/provider-presets.ts", "OFFICIAL_PROVIDER_BASE_URLS", "官方地址白名单"],
  ["server/src/provider-presets.ts", "assertProviderBaseUrl", "保存/测试强制"],
  ["server/src/provider-presets.ts", "resolveProviderBaseUrl", "调用时强制"],
  ["server/src/actions/ai-models.ts", "assertProviderBaseUrl", "保存强制"],
  ["server/src/actions/ai-models.ts", "assertWhitelistedBaseUrl", "测试强制"],
  ["server/src/byok-reply.ts", "resolveProviderBaseUrl", "对话调用强制"],
  ["server/src/actions/ai.ts", "resolveProviderBaseUrl", "AI 助手调用强制"],
  ["server/src/actions/video-gen.ts", "resolveProviderBaseUrl", "视频调用强制"],
  ["client/src/components/panels/AiModelSettings.tsx", "PUBLIC_BUILD", "公开版区分"],
  ["client/src/components/panels/AiModelSettings.tsx", 'p.key !== "custom"', "去自定义厂商"],
  ["client/src/components/panels/AiModelSettings.tsx", 'p.key !== "custom-video"', "去自定义视频厂商"],
  ["client/src/components/panels/AiModelSettings.tsx", "厂商官方，固定", "地址固定只读"],
  ...["填你自己的密钥", "自己的空间", "作者看不到", "遮蔽显示", "不回显"].map(
    /** @returns {[string, string, string]} */ (copy) => ["client/src/components/panels/AiModelSettings.tsx", copy,
      "自己密钥/自己空间/作者看不到/遮蔽不回显文案"]),
  ["client/src/components/panels/AiChatComposer.tsx", "api.sendToChat", "sendToChat 恢复"],
  ["client/src/components/panels/AiChatComposer.tsx", "你自己的聊天", "说明发自己聊天"],
  ["client/src/components/panels/AiChatComposer.tsx", "不会发给作者", "说明不发给作者"],
  ["client/src/lib/export-fetch.ts", "publicFetchAllowed", "fetch 白名单"],
  ["README.md", "官方固定地址", "README 边界"],
  ["README.en.md", "fixed official", "README.en 边界"],
  ["docs/PUBLIC.md", "官方固定地址", "PUBLIC.md 边界"],
  ["docs/PUBLIC.md", "作者看不到", "PUBLIC.md 密钥归属"],
];
/** [path, needle, label] that must be absent.
 *  @type {[string, string, string][]} */
const FORBIDS = [
  ...["saveAiModel", "clearAiModelKeys", "sendToChat"].map(
    /** @returns {[string, string, string]} */ (a) =>
    ["server/src/flavor.ts", `"${a}"`, "公开版恢复配置不得拦截"]),
  ["client/src/components/panels/AiComposerBar.tsx", "!PUBLIC_BUILD", "模型选择器恢复"],
  ["client/src/components/panels/VideoGenDialog.tsx", "PUBLIC_BUILD", "视频配置恢复"],
  ["client/src/components/panels/AiChatComposer.tsx", "复制提示词", "不再改复制提示词"],
  ["client/src/components/panels/AiChatComposer.tsx", "!PUBLIC_BUILD", "设置入口恢复"],
];

/** Pure scan over { path, text } source files.
 *  @param {{ path: string, text: string }[]} files
 *  @returns {string[]} */
export function scanPublicSurface(files) {
  const byPath = new Map(files.map((f) => [f.path, f.text]));
  const problems = [];
  for (const [path, needle, label] of NEEDS) {
    const text = byPath.get(path);
    if (text == null) problems.push(`${path}: 缺失（${label}）`);
    else if (!text.includes(needle))
      problems.push(`${path}: 缺少「${needle}」（${label}）`);
  }
  for (const [path, needle, label] of FORBIDS) {
    if ((byPath.get(path) ?? "").includes(needle))
      problems.push(`${path}: 不应含「${needle}」（${label}）`);
  }
  // Client/server preset lists must not drift: same official
  // URL set on both sides (custom presets carry no URL).
  const urlsOf = (/** @type {string} */ path) =>
    [...new Set((byPath.get(path) ?? "")
      .match(/https:\/\/[a-z0-9.-]+(?:\/[a-z0-9./-]*)?/gi) ?? [])].sort();
  const clientUrls = urlsOf("client/src/lib/ai-models.ts");
  const serverUrls = urlsOf("server/src/provider-presets.ts");
  if (clientUrls.join() !== serverUrls.join())
    problems.push(`预设官方地址漂移：client ${clientUrls.length} 个 vs ` +
      `server ${serverUrls.length} 个，两份清单必须一致`);
  // No author assets seeded: README ships no lumi imagery.
  for (const path of ["README.md", "README.en.md"]) {
    if (/!\[[^\]]*\]\([^)]*\.(png|jpe?g|webp|gif)/i.test(byPath.get(path) ?? ""))
      problems.push(`${path}: README 含图片资产，公开版只留徽章`);
  }
  return problems;
}

function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const paths = [...new Set([...NEEDS, ...FORBIDS].map(([p]) => p)
    .concat("client/src/lib/ai-models.ts"))];
  const files = paths.map((path) => ({
    path, text: readFileSync(`${root}${path}`, "utf8"),
  }));
  const problems = scanPublicSurface(files);
  if (problems.length > 0) {
    console.error("公开版敏感面门禁未通过：");
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log("公开版敏感面门禁通过：BYOK 恢复/预设官方地址白名单/无自定义 " +
    "baseUrl/自己密钥文案/sendToChat 发自己聊天/fetch 白名单齐全");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
