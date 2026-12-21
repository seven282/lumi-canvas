// Shim drift gate (review #421): CI cannot install the file:
// SDK, so it typechecks/tests against scripts/sdk-type-shim.d.ts
// + tests/sdk-shim.ts. This gate makes that approximation hard:
// every SDK name the source imports must exist in BOTH shims,
// and when the real SDK is installed (local/pre-commit) every
// shim export must still exist in the real .d.ts surface, so a
// renamed/removed SDK export cannot leave CI green on a stale
// shim. Remaining gap (stated, not hidden): shim type *shapes*
// are approximations; real-SDK type precision and the real
// bundle budget stay local/pre-commit only.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
/** @param {string} rel */ const read = (rel) => readFileSync(join(root, rel), "utf8");
/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}
/** @param {string} text @returns {Set<string>} */
function declaredExports(text) {
  const names = new Set();
  for (const m of text.matchAll(
    /^export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
  )) names.add(m[1]);
  for (const m of text.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const part of (m[1] ?? "").split(",")) {
      const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
  }
  return names;
}

const used = new Map();
for (const file of [...walk("client/src"), ...walk("server/src")]) {
  if (!/\.tsx?$/.test(file)) continue;
  const text = read(file);
  for (const m of text.matchAll(
    /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"@hatch\/space-sdk(?:\/[a-z]+)?"/g,
  )) {
    for (const part of (m[1] ?? "").split(",")) {
      const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]?.trim();
      if (name && !used.has(name)) used.set(name, file);
    }
  }
  for (const m of text.matchAll(
    /export\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"@hatch\/space-sdk(?:\/[a-z]+)?"/g,
  )) {
    for (const part of (m[1] ?? "").split(",")) {
      const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]?.trim();
      if (name && !used.has(name)) used.set(name, file);
    }
  }
}

const problems = [];
const typeShim = declaredExports(read("scripts/sdk-type-shim.d.ts"));
const testShim = declaredExports(read("tests/sdk-shim.ts"));
for (const [name, file] of used) {
  if (!typeShim.has(name)) {
    problems.push(`${file} 用了 SDK 导出 ${name}，scripts/sdk-type-shim.d.ts 未声明（CI 会与本地不一致）`);
  }
  if (!testShim.has(name)) {
    problems.push(`${file} 用了 SDK 导出 ${name}，tests/sdk-shim.ts 未声明（CI 测试会与本地不一致）`);
  }
}

const distDir = join(root, "node_modules/@hatch/space-sdk/dist");
let realNote = "真实 SDK 未安装（CI）：只查源码用名 ⊆ 双 shim";
if (existsSync(join(distDir, "index.d.ts"))) {
  const real = new Set();
  /** @param {string} dir */ const collect = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) collect(p);
      else if (e.name.endsWith(".d.ts")) {
        for (const n of declaredExports(readFileSync(p, "utf8"))) real.add(n);
      }
    }
  };
  collect(distDir);
  // `z` is re-exported by the SDK from zod; the shim declares it
  // locally, so it never appears as a declaration in dist.
  real.add("z");
  // Shim-internal helper types (model DbQuery rows / field
  // attrs inside the shim itself; source never imports them).
  for (const n of ["ColumnData", "SelectRow", "DbQuery", "FieldAttrs"]) real.add(n);
  for (const name of typeShim) {
    if (!real.has(name)) {
      problems.push(`sdk-type-shim 声明了 ${name}，真实 SDK 已无此导出（shim 漂移，更新 shim）`);
    }
  }
  realNote = `真实 SDK 在场：shim 导出 ${typeShim.size} 个全部核对真实 .d.ts`;
}

if (problems.length > 0) {
  console.error(`shim 漂移门禁未通过（#421）：\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(
  `shim 漂移门禁通过：源码用 SDK 名 ${used.size} 个 ⊆ 类型 shim + 测试 shim；${realNote}。` +
    "剩余缺口：shim 类型形状为近似、真实包体积预算仍只在本地守（CI 跑源码体积近似）。",
);
