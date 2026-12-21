// Coverage gate (v1.1.0; weighted + full enumeration, review
// item 22): core pure-logic modules (client lib + server
// core/validation) must stay at/above the floor.
//
// The old gate averaged per-file percentages unweighted and
// only over files bun happened to print: a 20-line file at
// 100% diluted a 600-line file at 50%, and a lib module no
// test imported never appeared, so it never counted. Now:
// - every client/src/lib file is enumerated; one missing from
//   bun's output counts as 0% (type-only files with no runtime
//   exports are excluded — they have nothing to cover);
// - percentages are weighted by file line count;
// - the number of core files under 50% line coverage is
//   ratcheted (only ever lowered), so no single file can
//   quietly collapse while the average holds.
// Floors are the measured weighted values when this landed,
// rounded down; ratchet only up as coverage improves, never
// lower a floor to make a red build green. (The old 90/90
// unweighted mean measured ~92/93 on the same suite; the
// weighted full-enumeration numbers below are the honest
// ones, not a coverage regression.)
//
// Tiers (items 16/144): components+hooks, components and
// hooks alone, and server/actions are enumerated the same
// way instead of being invisible. Floors are enforced and
// ratcheted from measurements (2026-12-20: components+hooks
// 3.35/2.96, components 4.13/2.14, hooks 1.05/5.38 — mostly
// renderToString smoke, no DOM event tests yet; floors keep
// a small margin for in-flight parallel work). Low-coverage
// core files are listed by name so LOW_FILE_CAP can be
// lowered file by file instead of argued in the abstract.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";

const FLOOR = { lines: 81, funcs: 82 }; // v1.6.55 measured 83.26/84.72
const LOW_FILE_CAP = 15; // v1.6.54 measured 15 // core files under 50% lines, only down
const TIER_ENFORCE = true; // v1.6.35 (items 16/93/144): tiers ratchet like core
/** @type {Record<string,{lines:number,funcs:number}>} */ const TIER_FLOORS = {
  // v1.6.54 measured 9.22/8.40, 8.94/6.19, 10.05/14.72, 94.27/92.94.
  // CI #217 runner variance ate a hugging margin — floors keep
  // >0.5 under measured. v1.6.55 measured 9.23/8.44, 8.94/6.18,
  // 10.05/14.88, 94.36/93.08; floors step up.
  "components+hooks": { lines: 8.7, funcs: 7.9 },
  components: { lines: 8.3, funcs: 5.6 },
  hooks: { lines: 9.4, funcs: 14.3 },
  "server/actions": { lines: 93, funcs: 92 },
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
      /export\s+(const|function|class|let)\b/.test(text) ||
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
const compFiles = walk("client/src/components").filter(isSource);
const hookFiles = walk("client/src/hooks").filter(isSource);
/** @type {[string,ReturnType<typeof measure>][]} */ const tiers = [
  ["components+hooks", measure([...compFiles, ...hookFiles])],
  ["components", measure(compFiles)],
  ["hooks", measure(hookFiles)],
  ["server/actions", measure(walk("server/src/actions").filter(isSource))],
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
      `行 ${tier.lines.toFixed(2)}%、函数 ${tier.funcs.toFixed(2)}%（记录下限 ${floor.lines}/${floor.funcs}），` +
      `低于 50% 的文件 ${tier.low.length} 个`,
  );
}
if (core.low.length > 0) {
  console.log(`低覆盖核心文件（<50% 行，逐个补测试后下调 LOW_FILE_CAP）：${core.low.join("、")}`);
}
if (core.missing.length > 0) {
  console.log(`未被测试触达（按 0% 计）：${core.missing.join("、")}`);
}
