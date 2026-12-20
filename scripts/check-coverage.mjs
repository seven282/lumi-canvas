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
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";

const FLOOR = { lines: 80, funcs: 81 };
const LOW_FILE_CAP = 19; // core files under 50% lines, only down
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
coreFiles.push("server/src/core.ts", "server/src/validation.ts");

let totalWeight = 0;
let weightedLines = 0;
let weightedFuncs = 0;
let lowFiles = 0;
const missing = [];
for (const file of coreFiles) {
  const weight = readFileSync(join(root, file), "utf8").split("\n").length;
  const row = reported.get(file);
  if (!row) missing.push(file);
  const lines = row?.lines ?? 0;
  const funcs = row?.funcs ?? 0;
  totalWeight += weight;
  weightedLines += lines * weight;
  weightedFuncs += funcs * weight;
  if (lines < 50) lowFiles += 1;
}
const lines = weightedLines / totalWeight;
const funcs = weightedFuncs / totalWeight;
const problems = [];
if (lines < FLOOR.lines || funcs < FLOOR.funcs) {
  problems.push(
    `加权覆盖率低于门槛：行 ${lines.toFixed(2)}%（≥${FLOOR.lines}）、函数 ${funcs.toFixed(2)}%（≥${FLOOR.funcs}）`,
  );
}
if (lowFiles > LOW_FILE_CAP) {
  problems.push(
    `低于 50% 行覆盖的核心文件 ${lowFiles} 个超过棘轮 ${LOW_FILE_CAP}，给新文件补测试而不是放宽棘轮`,
  );
}
if (problems.length > 0) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log(
  `覆盖率通过（核心 ${coreFiles.length} 文件全枚举、按行加权，未被测试触达 ${missing.length} 个按 0% 计）：` +
    `行 ${lines.toFixed(2)}%、函数 ${funcs.toFixed(2)}%（门槛 ${FLOOR.lines}/${FLOOR.funcs}），` +
    `低覆盖文件 ${lowFiles}/${LOW_FILE_CAP}`,
);
if (missing.length > 0) {
  console.log(`未被测试触达（按 0% 计）：${missing.join("、")}`);
}
