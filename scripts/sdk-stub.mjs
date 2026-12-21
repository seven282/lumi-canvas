// CI test stub for `@hatch/space-sdk` (v1.3.8; v1.6.37
// /client + /fields, v1.6.46 @space/privileged, v1.6.53
// CI #225). Actions cannot install the SDK (file: dep, not
// on npm) yet tests reach it transitively (core/validation
// `{ z }`, TopBar, BYOK). Stubs forward to tests/sdk-shim.ts
// only when the real SDK is absent; production untouched.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** @param {string} dir @param {string} name @param {string} entry */
function stubModule(dir, name, entry) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({
    name, version: "0.0.0-test-shim", private: true, type: "module",
    exports: { ".": "./index.ts", "./client": "./client.ts", "./fields": "./fields.ts" },
  }, null, 2) + "\n");
  writeFileSync(join(dir, "index.ts"), entry);
}

/** @param {string} root */ export function ensureSdkStub(root) {
  let made = false;
  const dir = join(root, "node_modules/@hatch/space-sdk");
  const sdkPkg = join(dir, "package.json");
  // CI = real SDK absent (or our own stub from an earlier
  // gate step); locally the real package.json wins.
  const ci = !existsSync(sdkPkg) ||
    readFileSync(sdkPkg, "utf8").includes("0.0.0-test-shim");
  if (!existsSync(sdkPkg)) {
    stubModule(dir, "@hatch/space-sdk",
      'export * from "../../../tests/sdk-shim.ts";\n');
    writeFileSync(join(dir, "client.ts"),
      'export { bytesToBase64, createActionClient, fileToBase64, setFailureNoticeText, spaceQueryClient } from "../../../tests/sdk-shim.ts";\n');
    // Stub fields macro: same FIELDS.<action>.<field> shape
    // with empty attrs; limits asserted locally, not faked.
    /** @type {Record<string,Record<string,object>>} */ const fields = {};
    /** @type {(d:string)=>string[]} */ const walk = (d) => readdirSync(join(root, d), { withFileTypes: true })
      .flatMap((e) => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
    for (const file of walk("client/src")) {
      if (!/\.tsx?$/.test(file)) continue;
      const text = readFileSync(join(root, file), "utf8");
      for (const m of text.matchAll(/\bFIELDS\.(\w+)\.(\w+)/g)) {
        const act = m[1] ?? ""; const fld = m[2] ?? "";
        (fields[act] ??= {})[fld] = {};
      }
    }
    writeFileSync(join(dir, "fields.ts"),
      `export function actionFields() { return ${JSON.stringify(fields)}; }\n`);
    made = true;
  }
  // "@space/privileged": locally tsconfig paths map it to the
  // generated contract. CI #225: that file IS in the repo but
  // pinned CI bun 1.3.10 ignores tsconfig paths at runtime,
  // so CI always stubs it into node_modules; locally the real
  // contract wins, BYOK checks unweakened.
  const privDir = join(root, "node_modules/@space/privileged");
  if (ci && !existsSync(join(privDir, "package.json"))) {
    stubModule(privDir, "@space/privileged",
      'export { privilegedContracts } from "../../../tests/sdk-shim.ts";\n');
    made = true;
  }
  return made;
}
