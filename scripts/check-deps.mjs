// Dependency hygiene gate: declared deps used + pinned; banned stay out.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

/** @param {string} dir @returns {string[]} */ function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}
const corpus = [...walk("client/src"), ...walk("server/src"), ...walk("tests"),
  "client/build.mjs", "client/index.html"]
  .filter((f) => /\.(ts|tsx|mjs|html|css)$/.test(f))
  .map((f) => readFileSync(join(root, f), "utf8"))
  .join("\n");

// Used without an import specifier naming the package.
/** @type {Record<string,string>} */ const IMPLICIT = {
  "react-dom": "main.tsx createRoot (react-dom/client)",
  tailwindcss: "SDK client build (tailwind plugin)",
  "tailwindcss-safe-area": "styles safe-area utilities",
  typescript: "typecheck (tsc)",
  "@types/bun": "bun:test types",
  "@types/react": "React types",
  "@types/react-dom": "ReactDOM types",
};
/** @type {Record<string,string>} */ const BANNED = {
  recharts: "模板残留，画布无图表库需求（v1.1.0 移除）",
  zod: "z 统一从 @hatch/space-sdk 导入，不直连 zod（v1.1.0 移除）",
};

const problems = [];
const declared = { ...pkg.dependencies, ...pkg.devDependencies };
for (const [name, version] of Object.entries(declared)) {
  if (BANNED[name]) problems.push(`${name}: ${BANNED[name]}`);
  // #525: no /home absolute deps; scaffold rewrite = red on purpose.
  if (version.includes("/home/") && name !== "@hatch/space-sdk") {
    problems.push(`${name}: 禁止 /home 绝对路径依赖（${version}），公共包改 npm 精确版本或相对 vendor tarball`);
  }
  if (/^[\^~>=<*]/.test(version)) {
    problems.push(`${name}: 版本 ${version} 未锁定，应为精确版本`);
  }
  const imported =
    corpus.includes(`from "${name}"`) ||
    corpus.includes(`from "${name}/`) ||
    corpus.includes(`"${name}"`);
  if (!imported && !IMPLICIT[name]) {
    problems.push(`${name}: 已声明但源码未使用，移除或说明用途`);
  }
}
for (const name of Object.keys(BANNED)) {
  if (corpus.includes(`from "${name}"`)) {
    problems.push(`${name}: 源码仍在导入已移除的依赖`);
  }
}

// file: deps must be registered in vendor/README.md (version/SHA).
{
  const manifest = existsSync(join(root, "vendor/README.md"))
    ? readFileSync(join(root, "vendor/README.md"), "utf8")
    : "";
  for (const [name, version] of Object.entries(declared)) {
    if (!version.startsWith("file:")) continue;
    const row = manifest.split("\n").find((l) => l.includes(`\`${name}\``));
    if (!row) {
      problems.push(`${name}: file: 依赖未登记 vendor/README.md（版本/来源/SHA-256）`);
      continue;
    }
    if (!/\d+\.\d+\.\d+|平台私有/.test(row)) problems.push(`${name}: vendor 登记行缺版本号`);
    if (!row.includes("平台私有") && !/[0-9a-f]{64}/.test(row)) problems.push(`${name}: vendor 登记行缺 SHA-256`);
  }
}

// CI #336: bun.lock syncs as-is; scaffold residue must go red pre-sync.
{
  const lock = existsSync(join(root, "bun.lock")) ? readFileSync(join(root, "bun.lock"), "utf8") : "";
  if (lock.includes("/home/")) problems.push("bun.lock: 含 /home 本机绝对路径，同步前清理为 npm 精确版本");
  if (lock.includes('"recharts"')) problems.push("bun.lock: 含已移除的 recharts 残留，同步前清理锁文件");
  for (const [name, version] of [["lottie-web", "5.12.2"], ["lucide-react", "0.469.0"]])
    if (!lock.includes(`"${name}": "${version}"`)) problems.push(`bun.lock: ${name} 应为 npm 精确版本 ${version}`);
}

if (problems.length > 0) {
  console.error(`依赖检查未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`依赖检查通过：${Object.keys(declared).length} 个依赖全部在用且版本锁定`);
