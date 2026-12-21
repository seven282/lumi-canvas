// Typecheck gate (items 21/145): bun test only transpiles,
// so this runs the real tsc. Locally (real @hatch/space-sdk
// types installed): full client + server. In CI the SDK is
// file:-only, so sdk-type-shim models its surface and the
// full client + server source typechecks against it. The
// remote legacy workflows install no @types/react(-dom) /
// csstype (GitHub App cannot push workflows; CI #216: 382
// missing-React-declaration errors), so each absent type
// package maps to its in-repo scripts/*-type-shim.d.ts and
// the log names the shims used; real types win when
// installed. No typescript at all: skip locally, hard-fail
// in CI (item 11, silent skip shipped unchecked once).
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";

const root = new URL("..", import.meta.url).pathname;
const tscBin = join(root, "node_modules/typescript/bin/tsc");

if (!existsSync(tscBin)) {
  if (process.env.CI) {
    console.error(
      "typecheck 未通过：CI 环境未安装 typescript（ci.yml/release.yml 应显式安装 typescript + @types/bun），不静默跳过",
    );
    process.exit(1);
  }
  console.log("typecheck 跳过：未安装 typescript（CI 会显式安装，本地装依赖后跑全量）");
  process.exit(0);
}

/** @param {string[]} args @param {string} label */ function runTsc(args, label) {
  const run = spawnSync("bun", [tscBin, "--noEmit", ...args], { cwd: root, stdio: "inherit" });
  if (run.status !== 0) {
    console.error(`typecheck 未通过：${label}`);
    process.exit(run.status ?? 1);
  }
}

const realSdkTypes = join(root, "node_modules/@hatch/space-sdk/dist/index.d.ts");
if (existsSync(realSdkTypes)) {
  runTsc(["-p", "client/tsconfig.json"], "client");
  runTsc(["-p", "server/tsconfig.json"], "server");
  // Review #348: gate-script modules typecheck too (checkJs).
  runTsc(["-p", "scripts/tsconfig.json"], "scripts");
  console.log("typecheck 通过：client + server 全量（真实 SDK 类型）+ scripts 门禁模块");
} else {
  ensureSdkStub(root);
  const subsetConfig = join(root, ".typecheck-tsconfig.json");
  /** @type {Record<string,string[]>} */ const paths = {
    "@hatch/space-sdk": ["./scripts/sdk-type-shim.d.ts"],
    "@hatch/space-sdk/client": ["./scripts/sdk-type-shim.d.ts"],
    "@hatch/space-sdk/fields": ["./scripts/sdk-type-shim.d.ts"],
    // "@space/privileged": generated contract, else CI shim.
    "@space/privileged": [existsSync(join(root, "server/.generated/privileged.contract.ts")) ? "./server/.generated/privileged.contract.ts" : "./scripts/privileged-type-shim.d.ts"],
  };
  // Legacy-workflow CI (CI #216): map each absent type
  // package to its in-repo shim; installed = real types.
  const shimsUsed = ["sdk-type-shim"];
  /** @type {[string,Record<string,string>][]} */ const TYPE_SHIMS = [
    ["@types/react", { react: "./scripts/react-type-shim.d.ts",
      "react/jsx-runtime": "./scripts/react-type-shim.d.ts" }],
    ["@types/react-dom", { "react-dom": "./scripts/react-dom-type-shim.d.ts",
      "react-dom/client": "./scripts/react-dom-type-shim.d.ts" }],
    ["csstype", { csstype: "./scripts/csstype-type-shim.d.ts" }],
  ];
  for (const [pkg, map] of TYPE_SHIMS) {
    if (existsSync(join(root, `node_modules/${pkg}/package.json`))) continue;
    for (const [spec, shim] of Object.entries(map)) paths[spec] = [shim];
    shimsUsed.push(`${(Object.values(map)[0] ?? "").split("/").pop()}（${pkg} 未安装）`);
  }
  writeFileSync(subsetConfig, JSON.stringify({
    extends: "./tsconfig.base.json",
    compilerOptions: { lib: ["ES2022", "DOM"], jsx: "react-jsx",
      types: ["bun-types"], noEmit: true, incremental: false, paths },
    include: ["server/src/**/*", "client/src/**/*"],
  }, null, 2) + "\n");
  try {
    runTsc(["-p", ".typecheck-tsconfig.json"], "server + client 全量（sdk-type-shim）");
    runTsc(["-p", "scripts/tsconfig.json"], "scripts");
  } finally {
    rmSync(subsetConfig, { force: true });
  }
  console.log(
    "typecheck 通过（CI）：server + client 全量源码；" +
      `使用 shim：${shimsUsed.join("、")}；` +
      "真实 SDK/React 类型精度在本地/pre-commit 运行" +
      "（粘贴新版 workflow 装齐 @types 后 CI 自动改用真实类型）",
  );
}
