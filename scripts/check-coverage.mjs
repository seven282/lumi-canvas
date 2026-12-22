// Coverage gate: full enumeration (missing = 0%), EXECUTABLE
// line/function counts from bun lcov (review18 #606 — the old
// total-lines-incl-comments weighting approximated the truth).
// Files bun never loaded count 0% with an executable-line
// estimate as denominator (disclosed). Per-tier floors ratchet
// from measurements; gap to 95% printed every run.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";
const FLOOR = { lines: 84.0, funcs: 91.4 }; // review18 lcov measured 84.58/91.97, floor = measured-0.5 (口径变更重置)
const LOW_FILE_CAP = 13; // review18 measured 13 low core files; only down
const TIER_ENFORCE = true; // v1.6.35 (items 16/93/144): tiers ratchet like core
/** @type {Record<string,{lines:number,funcs:number}>} */ const TIER_FLOORS = {
  // Review18 lcov executable-line口径 measured: comp+hooks
  // 23.69/27.71, components 22.61/24.14, hooks 26.95/33.98,
  // server/actions 94.34/97.66, server-all 92.81/91.20,
  // total 53.96/71.25, entry 72.67/14.29. Floors = measured
  // -0.5; total lines gap to 95% is 41.04pp — NOT met,
  // disclosed every run, batched test work continues.
  "components+hooks": { lines: 23.1, funcs: 27.2 },
  components: { lines: 22.1, funcs: 23.6 },
  hooks: { lines: 26.4, funcs: 33.4 },
  "server/actions": { lines: 93.8, funcs: 97.1 },
  "server-all": { lines: 92.3, funcs: 90.7 },
  total: { lines: 53.4, funcs: 70.7 },
  entry: { lines: 72.1, funcs: 13.7 },
};
const root = new URL("..", import.meta.url).pathname;
// CI cannot install @hatch/space-sdk (file: dependency); stub
// it with tests/sdk-shim.ts before the test graph resolves.
// No-op when the real SDK is installed (local / Space runtime).
ensureSdkStub(root);
const covDir = mkdtempSync(join(tmpdir(), "lumi-cov-"));
const run = spawnSync("bun", ["test", "--coverage", "--coverage-reporter=lcov", `--coverage-dir=${covDir}`, "tests"], {
  cwd: root,
  encoding: "utf8",
});
const out = `${run.stdout ?? ""}\n${run.stderr ?? ""}`;
process.stdout.write(out);
if (run.status !== 0) {
  console.error("测试未通过，覆盖率门槛不单独放行");
  process.exit(run.status ?? 1);
}
// Parse lcov: per-file LF/LH (executable lines) + FNF/FNH.
const reported = new Map();
try {
  const lcov = readFileSync(join(covDir, "lcov.info"), "utf8");
  for (const rec of lcov.split("end_of_record")) {
    const sf = /^SF:(.+)$/m.exec(rec)?.[1]?.trim();
    if (!sf) continue;
    const num = (/** @type {string} */ k) => Number(new RegExp(`^${k}:(\\d+)`, "m").exec(rec)?.[1] ?? 0);
    reported.set(sf, { lf: num("LF"), lh: num("LH"), fnf: num("FNF"), fnh: num("FNH") });
  }
} finally { rmSync(covDir, { recursive: true, force: true }); }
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
  ["server/src/actions/ai-models.ts", { lines: 85, funcs: 80 }],
  ["server/src/board-cas.ts", { lines: 90, funcs: 90 }],
  ["server/src/shared-snapshot.ts", { lines: 67, funcs: 76 }],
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
