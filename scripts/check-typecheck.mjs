// Typecheck gate (review items 21/145): strict tsconfig existed
// but no gate ran tsc, so a type error could land with CI green
// (bun test only transpiles). This step runs the real thing:
// - Locally / pre-commit / Space runtime, where the real
//   @hatch/space-sdk types are installed: full client + server
//   `tsc --noEmit` (same as `bun run typecheck`).
// - In GitHub CI the SDK is a file: dependency that cannot be
//   installed. scripts/sdk-type-shim.d.ts models the SDK surface
//   the code uses, so CI typechecks server/src in full plus
//   client/src/lib and client/src/api.ts against it —
//   components/hooks still need the real SDK + @types/react and
//   stay local-only. When @types/react is absent (CI), react +
//   react/jsx-runtime map to scripts/react-type-shim.d.ts.
// - Without a TypeScript install at all (bare clone) the step
//   skips with a notice instead of failing on a missing binary.
//   In CI (process.env.CI) a missing install is a hard failure:
//   both workflows install typescript + @types/bun explicitly,
//   and a silent skip once let the Release path ship without
//   ever typechecking (review item 11).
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
  console.log(
    "typecheck 跳过：未安装 typescript（CI 会显式安装后跑子集，本地装依赖后跑全量）",
  );
  process.exit(0);
}

function runTsc(args, label) {
  const run = spawnSync("bun", [tscBin, "--noEmit", ...args], {
    cwd: root,
    stdio: "inherit",
  });
  if (run.status !== 0) {
    console.error(`typecheck 未通过：${label}`);
    process.exit(run.status ?? 1);
  }
}

const realSdkTypes = join(
  root,
  "node_modules/@hatch/space-sdk/dist/index.d.ts",
);
if (existsSync(realSdkTypes)) {
  runTsc(["-p", "client/tsconfig.json"], "client");
  runTsc(["-p", "server/tsconfig.json"], "server");
  console.log("typecheck 通过：client + server 全量（真实 SDK 类型）");
} else {
  ensureSdkStub(root);
  const subsetConfig = join(root, ".typecheck-tsconfig.json");
  const paths = {
    "@hatch/space-sdk": ["./scripts/sdk-type-shim.d.ts"],
    "@hatch/space-sdk/client": ["./scripts/sdk-type-shim.d.ts"],
    "@hatch/space-sdk/fields": ["./scripts/sdk-type-shim.d.ts"],
    // "@space/privileged": real generated contract when present,
    // else the CI declaration shim (not in the repo, v1.6.46).
    "@space/privileged": [existsSync(join(root, "server/.generated/privileged.contract.ts")) ? "./server/.generated/privileged.contract.ts" : "./scripts/privileged-type-shim.d.ts"],
  };
  if (!existsSync(join(root, "node_modules/@types/react/package.json"))) {
    paths.react = ["./scripts/react-type-shim.d.ts"];
    paths["react/jsx-runtime"] = ["./scripts/react-type-shim.d.ts"];
  }
  writeFileSync(
    subsetConfig,
    JSON.stringify(
      {
        extends: "./tsconfig.base.json",
        compilerOptions: {
          lib: ["ES2022", "DOM"],
          jsx: "react-jsx",
          types: ["bun-types"],
          noEmit: true,
          incremental: false,
          paths,
        },
        include: ["server/src/**/*", "client/src/lib/**/*", "client/src/api.ts"],
      },
      null,
      2,
    ) + "\n",
  );
  try {
    runTsc(["-p", ".typecheck-tsconfig.json"], "server 全量 + client lib/api（sdk-type-shim）");
  } finally {
    rmSync(subsetConfig, { force: true });
  }
  console.log(
    "typecheck 通过（CI 子集）：server 全量 + client lib/api（sdk-type-shim 类型）；" +
      "components/hooks 全量在本地/pre-commit 以真实 SDK 类型运行",
  );
}
