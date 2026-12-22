// Coverage gate: full enumeration (missing = 0%), EXECUTABLE
// line/function counts from bun lcov (review18 #606 — the old
// total-lines-incl-comments weighting approximated the truth).
// Files bun never loaded count 0% with an executable-line
// estimate as denominator (disclosed). Per-tier floors ratchet
// from measurements; gap to 95% printed every run.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";
import { runShardedCoverage } from "./coverage-shards.mjs";
const FLOOR = { lines: 96.4, funcs: 92.3 }; // v1.6.95 sharded measured 96.94/92.80, floor = measured-0.5 (funcs = conservative shard-max lower bound)
const LOW_FILE_CAP = 0; // v1.6.94 measured 0 low core files; only down
const TIER_ENFORCE = true; // v1.6.35 (items 16/93/144): tiers ratchet like core
/** @type {Record<string,{lines:number,funcs:number}>} */ const TIER_FLOORS = {
  // v1.6.95 probe95 batch, sharded DA-union measured:
  // comp+hooks 93.88/78.80, components 94.65/76.15, hooks
  // 91.55/86.67, server/actions 95.90/92.19, server-all
  // 95.29/88.69, total 95.08/84.45 (lines >= 95% met),
  // entry 99.55/56.25. Floors = measured -0.5. Function
  // figures are shard-max lower bounds (see coverage-shards).
  "components+hooks": { lines: 93.3, funcs: 78.3 },
  components: { lines: 94.1, funcs: 75.6 },
  hooks: { lines: 91.0, funcs: 86.1 },
  "server/actions": { lines: 95.4, funcs: 91.6 },
  "server-all": { lines: 94.7, funcs: 88.1 },
  total: { lines: 94.5, funcs: 83.9 },
  entry: { lines: 99.0, funcs: 55.7 },
};
const root = new URL("..", import.meta.url).pathname;
// CI cannot install @hatch/space-sdk (file: dependency); stub
// it with tests/sdk-shim.ts before the test graph resolves.
// No-op when the real SDK is installed (local / Space runtime).
ensureSdkStub(root);
const { reported, testFileCount } = runShardedCoverage(root);
for (const row of reported.values()) {
  row.lines = row.lf ? (row.lh / row.lf) * 100 : 100;
  row.funcs = row.fnf ? (row.fnh / row.fnf) * 100 : 100;
}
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
// One tier: full enumeration, executable-line denominators,
// missing = 0% (estimate disclosed in the report header).
/** @param {string} text */ function estimateExecutable(text) {
  let lines = 0, funcs = 0, inBlock = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (inBlock) { if (line.includes("*/")) inBlock = false; continue; }
    if (line.startsWith("/*")) { if (!line.includes("*/")) inBlock = true; continue; }
    if (!line || line.startsWith("//")) continue;
    lines += 1;
    funcs += (line.match(/\bfunction\b|=>/g) ?? []).length;
  }
  return { lines, funcs };
}
/** @param {string[]} files */ function measure(files) {
  let lf = 0, lh = 0, fnf = 0, fnh = 0;
  const missing = [];
  const low = [];
  for (const file of files) {
    const row = reported.get(file);
    if (!row) {
      missing.push(file);
      const est = estimateExecutable(readFileSync(join(root, file), "utf8"));
      lf += est.lines; fnf += est.funcs;
      low.push(`${file} 0%`);
      continue;
    }
    lf += row.lf; lh += row.lh; fnf += row.fnf; fnh += row.fnh;
    if (row.lines < 50) low.push(`${file} ${row.lines.toFixed(0)}%`);
  }
  return {
    files: files.length,
    lines: lf ? (lh / lf) * 100 : 100,
    funcs: fnf ? (fnh / fnf) * 100 : 100,
    missing, low,
  };
}
const core = measure(coreFiles);
const problems = [];
if (core.lines < FLOOR.lines || core.funcs < FLOOR.funcs) {
  problems.push(
    `可执行行覆盖率低于门槛：行 ${core.lines.toFixed(2)}%（≥${FLOOR.lines}）、函数 ${core.funcs.toFixed(2)}%（≥${FLOOR.funcs}）`,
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
/** @type {[string,{lines:number,funcs:number}][]} */ const SINGLE_FLOORS = [
  ["server/src/actions/ai-models.ts", { lines: 93.9, funcs: 99 }],
  ["server/src/board-cas.ts", { lines: 99, funcs: 74.5 }], // funcs shard-max lower bound (measured 100/75)
  ["server/src/shared-snapshot.ts", { lines: 78.4, funcs: 76.4 }],
];
for (const [file, floor] of SINGLE_FLOORS) {
  const cov = reported.get(file);
  if (!cov || cov.lines < floor.lines || cov.funcs < floor.funcs) {
    problems.push(
      `${file} 单文件覆盖率低于下限：行 ${cov?.lines.toFixed(2) ?? "0"}%` +
        `（≥${floor.lines}）、函数 ${cov?.funcs.toFixed(2) ?? "0"}%（≥${floor.funcs}）`,
    );
  } else console.log(`单文件覆盖 ${file}：行 ${cov.lines.toFixed(2)}%、函数 ${cov.funcs.toFixed(2)}%（下限 ${floor.lines}/${floor.funcs}）`);
}
for (const [name, tier] of tiers) {
  const floor = TIER_FLOORS[name] ?? { lines: 0, funcs: 0 };
  console.log(
    `覆盖率报表 ${name}（${tier.files} 文件全枚举，lcov 可执行行）：` +
      `行 ${tier.lines.toFixed(2)}%、函数 ${tier.funcs.toFixed(2)}%（记录下限 ${floor.lines}/${floor.funcs}，距95%差 ${(95 - tier.lines).toFixed(2)}pp），` +
      `低于 50% 的文件 ${tier.low.length} 个`,
  );
}
console.log(`核心报表：行 ${core.lines.toFixed(2)}%、函数 ${core.funcs.toFixed(2)}%（低覆盖 ${core.low.length}/${LOW_FILE_CAP}）`);
if (problems.length > 0) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log(
  `覆盖率通过（核心 ${core.files} 文件全枚举、lcov 可执行行，未被测试触达 ${core.missing.length} 个按 0%+估计分母计）：` +
    `行 ${core.lines.toFixed(2)}%、函数 ${core.funcs.toFixed(2)}%（门槛 ${FLOOR.lines}/${FLOOR.funcs}），` +
    `低覆盖文件 ${core.low.length}/${LOW_FILE_CAP}`,
);
if (core.low.length) console.log(`低覆盖核心文件（<50% 行，逐个补测试后下调 LOW_FILE_CAP）：${core.low.join("、")}`);
if (core.missing.length) console.log(`未被测试触达（按 0% 计）：${core.missing.join("、")}`);
console.log(`纯类型/props 文件（${pureTypeFiles.length} 个，契约靠 typecheck+报表披露）：${pureTypeFiles.map((f) => `${f} ${readFileSync(join(root, f), "utf8").split("\n").length}行`).join("、")}`);
console.log(`枚举断言：运行时 ${runtimeFiles.length} + 纯类型 ${pureTypeFiles.length} = 源码 ${allSource.length}`);
console.log(`分片口径：${testFileCount} 个测试文件分片运行、DA 行命中取并集（行覆盖精确）；函数覆盖为各分片 FNH 最大值合并的保守下界（bun lcov 无逐函数命中）`);
