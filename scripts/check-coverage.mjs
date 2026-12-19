// Coverage gate (v1.1.0): core pure-logic modules (client lib +
// server core, the files tests import) must stay at/above the
// floor. Ratchet only up: raise the floor when coverage improves,
// never lower it to make a red build green.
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
const m = out.match(/All files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/);
if (!m) {
  console.error("没解析到覆盖率汇总行");
  process.exit(1);
}
const funcs = Number(m[1]);
const lines = Number(m[2]);
if (lines < FLOOR.lines || funcs < FLOOR.funcs) {
  console.error(
    `覆盖率低于门槛：行 ${lines}%（≥${FLOOR.lines}）、函数 ${funcs}%（≥${FLOOR.funcs}）`,
  );
  process.exit(1);
}
console.log(`覆盖率通过：行 ${lines}%、函数 ${funcs}%（门槛 ${FLOOR.lines}/${FLOOR.funcs}）`);
