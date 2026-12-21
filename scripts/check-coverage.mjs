// Coverage gate: full enumeration (missing = 0%), line-weighted,
// per-tier floors ratcheted up from measurements, gap to 95%
// printed every run. Pure-type files listed by name + lines;
// re-export barrels count as runtime (review17 #577).
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";

const FLOOR = { lines: 85.5, funcs: 86.3 }; // review17 measured 86.08/86.90, floor = measured-0.5
const LOW_FILE_CAP = 14; // review17 measured 14 low core files; only down
const TIER_ENFORCE = true; // v1.6.35 (items 16/93/144): tiers ratchet like core
/** @type {Record<string,{lines:number,funcs:number}>} */ const TIER_FLOORS = {
  // Review17: floors raised to measured-~1 (components+hooks
  // 25.09/16.60, components 24.08/13.18, hooks 28.09/26.81,
  // server/actions 94.29/97.07, server-all 92.50/92.81,
  // total 56.71/52.52, entry 69.13/23.04). Gap to 95 disclosed.
  "components+hooks": { lines: 24.0, funcs: 15.5 }, // #418 v1.6.71 measured 11.87/10.14
  components: { lines: 23.0, funcs: 12.1 }, // #418 v1.6.71 measured 12.46/8.62
  hooks: { lines: 27.0, funcs: 25.7 }, // 455 measured 10.06/14.84
  "server/actions": { lines: 93.7, funcs: 96.5 }, // 458 measured 94.04/97.27
  "server-all": { lines: 92.0, funcs: 92.3 }, // 458 measured 92.25/93.02
  total: { lines: 55.7, funcs: 51.5 }, // 455 measured 48.67/48.47, gap to 95 disclosed
  entry: { lines: 68.0, funcs: 22.0 }, // #520 App assembly smoke renders App (lines ~69% weighted)
};
const root = new URL("..", import.meta.url).pathname;

// CI cannot install @hatch/space-sdk (file: dependency); stub
// it with tests/sdk-shim.ts before the test graph resolves.
// No-op when the real SDK is installed (local / Space runtime).
ensureSdkStub(root);

const run = spawnSync("bun", ["test", "--coverage", "tests"], {
  cwd: root,
  encoding: "utf8",
});
const out = `${run.stdout ?? ""}\n${run.stderr ?? ""}`;
process.stdout.write(out);
if (run.status !== 0) {
  console.error("测试未通过，覆盖率门槛不单独放行");
  process.exit(run.status ?? 1);
}
const reported = new Map(
  [...out.matchAll(/^\s*(\S+\.tsx?)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/gm)].map(
    (m) => [m[1], { funcs: Number(m[2]), lines: Number(m[3]) }],
  ),
);

// Enumerate the whole core set, not just what bun printed.
const libDir = join(root, "client/src/lib");
const coreFiles = readdirSync(libDir)
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => `client/src/lib/${name}`)
  .filter((file) => {
    // Type-only modules (every export is a type/interface)
    // have no executable lines; counting them at 0% would
    // punish a file for being types.
    const text = readFileSync(join(root, file), "utf8");
    return (
      /export\s+(async\s+)?(const|function|class|let)\b/.test(text) ||
      /export\s*\{[^}]*\}(?!\s*from)/.test(
        text.replace(/export\s+type\s*\{[^}]*\}/g, ""),
      )
    );
  });
coreFiles.push("server/src/core.ts", "server/src/validation.ts", "server/src/media-sniff.ts"); // #349 split, same tier

/** @param {string} dir @returns {string[]} */ function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}
/** @param {string} f */ const isSource = (f) => /\.tsx?$/.test(f);

// One tier: full enumeration, line-weighted, missing = 0%.
/** @param {string[]} files */ function measure(files) {
  let totalWeight = 0;
  let weightedLines = 0;
  let weightedFuncs = 0;
  const missing = [];
  const low = [];
  for (const file of files) {
    const weight = readFileSync(join(root, file), "utf8").split("\n").length;
    const row = reported.get(file);
    if (!row) missing.push(file);
    const lines = row?.lines ?? 0;
    const funcs = row?.funcs ?? 0;
    totalWeight += weight;
    weightedLines += lines * weight;
    weightedFuncs += funcs * weight;
    if (lines < 50) low.push(`${file} ${lines.toFixed(0)}%`);
  }
  return {
    files: files.length,
    lines: weightedLines / totalWeight,
    funcs: weightedFuncs / totalWeight,
    missing,
    low,
  };
}

const core = measure(coreFiles);
const problems = [];
if (core.lines < FLOOR.lines || core.funcs < FLOOR.funcs) {
  problems.push(
    `加权覆盖率低于门槛：行 ${core.lines.toFixed(2)}%（≥${FLOOR.lines}）、函数 ${core.funcs.toFixed(2)}%（≥${FLOOR.funcs}）`,
  );
}
if (core.low.length > LOW_FILE_CAP) {
  problems.push(
    `低于 50% 行覆盖的核心文件 ${core.low.length} 个超过棘轮 ${LOW_FILE_CAP}，给新文件补测试而不是放宽棘轮`,
  );
}

// Enforced tiers: same measurement, floors recorded above.
// Type-only modules excluded from tiers too (review #419:
// leaf props types have nothing to cover).
/** @param {string} f */ const hasRuntime = (f) => {
  if (f === "client/src/main.tsx") return true; // entry side effects
  const text = readFileSync(join(root, f), "utf8");
  // Review17 #577: re-export barrels are runtime modules too.
  return /export\s+(async\s+)?(const|function|class|let)\b/.test(text) ||
    /export\s*\{[^}]*\}\s*from\s*"/.test(text.replace(/export\s+type\s*\{[^}]*\}\s*from\s*"[^"]*";?/g, "")) ||
    /export\s*\*\s*from\s*"/.test(text);
};
const compFiles = walk("client/src/components").filter(isSource).filter(hasRuntime);
const hookFiles = walk("client/src/hooks").filter(isSource).filter(hasRuntime);
const allSource = [...walk("client/src"), ...walk("server/src")].filter(isSource);
const runtimeFiles = allSource.filter(hasRuntime);
// 461: pure-type/props files are named in the report, not silently dropped.
const pureTypeFiles = allSource.filter((f) => !hasRuntime(f));
if (runtimeFiles.length + pureTypeFiles.length !== allSource.length)
  problems.push("覆盖率枚举断言失败：运行时+纯类型 != 全部源码文件");
/** @type {[string,ReturnType<typeof measure>][]} */ const tiers = [
  ["components+hooks", measure([...compFiles, ...hookFiles])],
  ["components", measure(compFiles)],
  ["hooks", measure(hookFiles)],
  ["server/actions", measure(walk("server/src/actions").filter(isSource))],
  ["server-all", measure(walk("server/src").filter(isSource).filter(hasRuntime))],
  ["total", measure(runtimeFiles)],
  ["entry", measure(["client/src/App.tsx", "client/src/main.tsx", "server/src/privileged.ts"])],
];
for (const [name, tier] of tiers) {
  const floor = TIER_FLOORS[name] ?? { lines: 0, funcs: 0 };
  if (tier.lines < floor.lines || tier.funcs < floor.funcs) {
    const msg =
      `${name} 覆盖率低于记录下限：行 ${tier.lines.toFixed(2)}%（≥${floor.lines}）、` +
      `函数 ${tier.funcs.toFixed(2)}%（≥${floor.funcs}）`;
    if (TIER_ENFORCE) problems.push(msg);
    else console.log(`⚠ ${msg}（本轮只报不拦，下一轮开启棘轮）`);
  }
}
// Single-file floor (item 112): the BYOK action file holds the
// key-handling contract; the actions-tier average must not be
// able to mask it collapsing.
const AI_MODELS_FLOOR = { lines: 85, funcs: 80 };
const aiModelsCov = reported.get("server/src/actions/ai-models.ts");
if (
  !aiModelsCov ||
  aiModelsCov.lines < AI_MODELS_FLOOR.lines ||
  aiModelsCov.funcs < AI_MODELS_FLOOR.funcs
) {
  problems.push(
    `ai-models.ts 单文件覆盖率低于下限：行 ${aiModelsCov?.lines.toFixed(2) ?? "0"}%` +
      `（≥${AI_MODELS_FLOOR.lines}）、函数 ${aiModelsCov?.funcs.toFixed(2) ?? "0"}%` +
      `（≥${AI_MODELS_FLOOR.funcs}）`,
  );
}
if (problems.length > 0) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log(
  `覆盖率通过（核心 ${core.files} 文件全枚举、按行加权，未被测试触达 ${core.missing.length} 个按 0% 计）：` +
    `行 ${core.lines.toFixed(2)}%、函数 ${core.funcs.toFixed(2)}%（门槛 ${FLOOR.lines}/${FLOOR.funcs}），` +
    `低覆盖文件 ${core.low.length}/${LOW_FILE_CAP}`,
);
for (const [name, tier] of tiers) {
  const floor = TIER_FLOORS[name] ?? { lines: 0, funcs: 0 };
  console.log(
    `覆盖率报表 ${name}（${tier.files} 文件全枚举${TIER_ENFORCE ? "" : "，只报不拦"}）：` +
      `行 ${tier.lines.toFixed(2)}%、函数 ${tier.funcs.toFixed(2)}%（记录下限 ${floor.lines}/${floor.funcs}，距95%差 ${(95 - tier.lines).toFixed(2)}pp），` +
      `低于 50% 的文件 ${tier.low.length} 个`,
  );
  if (tier.low.length) console.log(`  ${name} 低覆盖文件（<50% 行）：${tier.low.join("、")}`);
}
if (core.low.length) console.log(`低覆盖核心文件（<50% 行，逐个补测试后下调 LOW_FILE_CAP）：${core.low.join("、")}`);
if (core.missing.length) console.log(`未被测试触达（按 0% 计）：${core.missing.join("、")}`);
console.log(`纯类型/props 文件（${pureTypeFiles.length} 个，契约靠 typecheck+报表披露）：${pureTypeFiles.map((f) => `${f} ${readFileSync(join(root, f), "utf8").split("\n").length}行`).join("、")}`);
console.log(`枚举断言：运行时 ${runtimeFiles.length} + 纯类型 ${pureTypeFiles.length} = 源码 ${allSource.length}`);
