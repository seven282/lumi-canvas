// Coverage gate (v1.1.0): core pure-logic modules (client lib +
// server core/validation) must stay at/above the floor.
// Ratchet only up: raise the floor when coverage improves,
// never lower it to make a red build green.
// v1.6.8: integration tests import the real server actions,
// so bun's All-files line now mixes in action handlers (IO
// shells, covered by integration paths, not unit %) and no
// longer approximates the core set. The gate therefore
// averages the per-file core rows it always meant to guard.
import { spawnSync } from "node:child_process";
import { ensureSdkStub } from "./sdk-stub.mjs";

const FLOOR = { lines: 90, funcs: 90 };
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
const coreRows = [...out.matchAll(/^\s*(\S+\.tsx?)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/gm)]
  .map((m) => ({ path: m[1], funcs: Number(m[2]), lines: Number(m[3]) }))
  .filter(
    (r) =>
      r.path.startsWith("client/src/lib/") ||
      r.path === "server/src/core.ts" ||
      r.path === "server/src/validation.ts",
  );
if (coreRows.length === 0) {
  console.error("没解析到核心模块覆盖率行");
  process.exit(1);
}
const avg = (key) =>
  coreRows.reduce((sum, r) => sum + r[key], 0) / coreRows.length;
const funcs = avg("funcs");
const lines = avg("lines");
if (lines < FLOOR.lines || funcs < FLOOR.funcs) {
  console.error(
    `覆盖率低于门槛：行 ${lines.toFixed(2)}%（≥${FLOOR.lines}）、函数 ${funcs.toFixed(2)}%（≥${FLOOR.funcs}）`,
  );
  process.exit(1);
}
console.log(`覆盖率通过（核心 ${coreRows.length} 文件均值）：行 ${lines.toFixed(2)}%、函数 ${funcs.toFixed(2)}%（门槛 ${FLOOR.lines}/${FLOOR.funcs}）`);
