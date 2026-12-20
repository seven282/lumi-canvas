// CI test stub for `@hatch/space-sdk` (v1.3.8; v1.6.37
// /client createActionClient + /fields macro). GitHub
// Actions cannot install the SDK (file: dependency, not on
// npm), yet tests reach it transitively: server core /
// validation import `{ z }`, image-tools `{ fileToBase64 }`,
// the TopBar behaviour tests reach api.ts + lib/fields.ts.
// ensureSdkStub materialises a node_modules stub forwarding
// to tests/sdk-shim.ts — only when no SDK is installed, so
// locally tests run against real zod. node_modules is
// gitignored: never committed or synced.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function ensureSdkStub(root) {
  const dir = join(root, "node_modules/@hatch/space-sdk");
  if (existsSync(join(dir, "package.json"))) return false;
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify(
      {
        name: "@hatch/space-sdk",
        version: "0.0.0-test-shim",
        private: true,
        type: "module",
        exports: {
          ".": "./index.ts",
          "./client": "./client.ts",
          "./fields": "./fields.ts",
        },
      },
      null,
      2,
    ) + "\n",
  );
  writeFileSync(join(dir, "index.ts"), 'export * from "../../../tests/sdk-shim.ts";\n');
  writeFileSync(
    join(dir, "client.ts"),
    'export { createActionClient, fileToBase64 } from "../../../tests/sdk-shim.ts";\n',
  );
  // Stub fields macro: same nested shape as the real one
  // (every FIELDS.<action>.<field> in client/src) with empty
  // attribute objects; limit values stay asserted locally
  // against the real macro, not faked here.
  const fields = {};
  const walk = (dir) =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
      const rel = `${dir}/${e.name}`;
      return e.isDirectory() ? walk(rel) : [rel];
    });
  for (const file of walk("client/src")) {
    if (!/\.tsx?$/.test(file)) continue;
    const text = readFileSync(join(root, file), "utf8");
    for (const m of text.matchAll(/\bFIELDS\.(\w+)\.(\w+)/g)) {
      fields[m[1]] ??= {};
      fields[m[1]][m[2]] = {};
    }
  }
  writeFileSync(
    join(dir, "fields.ts"),
    `export function actionFields() { return ${JSON.stringify(fields)}; }\n`,
  );
  return true;
}
