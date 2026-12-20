// CI test stub for `@hatch/space-sdk` (v1.3.8; v1.6.37
// /client + /fields, v1.6.46 @space/privileged). GitHub
// Actions cannot install the SDK (file: dependency, not on
// npm), yet tests reach it transitively: server core /
// validation import `{ z }`, image-tools `{ fileToBase64 }`,
// TopBar behaviour tests reach api.ts + lib/fields.ts, and
// BYOK actions reach "@space/privileged" whose generated
// contract file is not in the repo. ensureSdkStub
// materialises node_modules stubs forwarding to
// tests/sdk-shim.ts — only when no SDK / generated contract
// is installed, so locally tests run against the real thing.
// node_modules is gitignored: never committed or synced.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function stubModule(dir, name, entry) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({
    name, version: "0.0.0-test-shim", private: true, type: "module",
    exports: { ".": "./index.ts", "./client": "./client.ts", "./fields": "./fields.ts" },
  }, null, 2) + "\n");
  writeFileSync(join(dir, "index.ts"), entry);
}

export function ensureSdkStub(root) {
  let made = false;
  const dir = join(root, "node_modules/@hatch/space-sdk");
  if (!existsSync(join(dir, "package.json"))) {
    stubModule(dir, "@hatch/space-sdk",
      'export * from "../../../tests/sdk-shim.ts";\n');
    writeFileSync(join(dir, "client.ts"),
      'export { createActionClient, fileToBase64 } from "../../../tests/sdk-shim.ts";\n');
    // Stub fields macro: same nested shape as the real one
    // (every FIELDS.<action>.<field> in client/src) with empty
    // attribute objects; limit values stay asserted locally
    // against the real macro, not faked here.
    const fields = {};
    const walk = (d) => readdirSync(join(root, d), { withFileTypes: true })
      .flatMap((e) => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
    for (const file of walk("client/src")) {
      if (!/\.tsx?$/.test(file)) continue;
      const text = readFileSync(join(root, file), "utf8");
      for (const m of text.matchAll(/\bFIELDS\.(\w+)\.(\w+)/g)) {
        fields[m[1]] ??= {};
        fields[m[1]][m[2]] = {};
      }
    }
    writeFileSync(join(dir, "fields.ts"),
      `export function actionFields() { return ${JSON.stringify(fields)}; }\n`);
    made = true;
  }
  // "@space/privileged" resolves via tsconfig paths to the
  // build-generated contract locally; a CI clone has neither
  // that file nor the module, so stub it from the same shim.
  const privDir = join(root, "node_modules/@space/privileged");
  if (!existsSync(join(root, "server/.generated/privileged.contract.ts")) &&
      !existsSync(join(privDir, "package.json"))) {
    stubModule(privDir, "@space/privileged",
      'export { privilegedContracts } from "../../../tests/sdk-shim.ts";\n');
    made = true;
  }
  return made;
}
