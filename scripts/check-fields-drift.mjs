// FIELDS key drift (CI #408, split from check-shim-drift):
// every FIELDS.<action>.<field> client/src spreads must exist
// in the test shim table, lib/fields Pick and generated stub.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";

/** @param {{walk:(d:string)=>string[],read:(r:string)=>string,problems:string[]}} ctx
 *  @returns {number} used FIELDS key count */
export function checkFieldsDrift({ walk, read, problems }) {
  // CI #408: FIELDS key completeness across all three surfaces.
  const fieldsUsed = new Map();
  for (const file of walk("client/src")) {
    if (!/\.tsx?$/.test(file)) continue;
    for (const m of read(file).matchAll(/\bFIELDS\.(\w+)\.(\w+)/g)) {
      const key = `${m[1]}.${m[2]}`;
      if (!fieldsUsed.has(key)) fieldsUsed.set(key, file);
    }
  }
  {
    // (a) tests/sdk-shim.ts actionFields table (macro may
    // resolve there instead of the generated stub).
    const shimBody = read("tests/sdk-shim.ts").match(
      /export function actionFields\(\)[^{]*\{([\s\S]*?)\n\}/,
    )?.[1] ?? "";
    /** @type {Map<string,Set<string>>} */ const shimTable = new Map();
    for (const m of shimBody.matchAll(/^\s+(\w+):\s*\{(.*)\},?$/gm)) {
      shimTable.set(m[1] ?? "", new Set(
        [...(m[2] ?? "").matchAll(/(\w+):/g)].map((f) => f[1] ?? ""),
      ));
    }
    // (b) client/src/lib/fields.ts Pick list (product surface).
    const pick = new Set(
      [...read("client/src/lib/fields.ts").matchAll(/\|\s*"(\w+)"/g)]
        .map((m) => m[1] ?? ""),
    );
    for (const [key, file] of fieldsUsed) {
      const [act = "", fld = ""] = key.split(".");
      if (!shimTable.get(act)?.has(fld)) {
        problems.push(`${file} 用了 FIELDS.${key}，tests/sdk-shim.ts actionFields 表缺此键（CI #408 同类）`);
      }
      if (!pick.has(act)) {
        problems.push(`${file} 用了 FIELDS.${key}，client/src/lib/fields.ts Pick 未含 ${act}`);
      }
    }
    // (c) generated CI stub, functionally: seed a temp root
    // with every used key, run ensureSdkStub, read fields.ts.
    const tmp = mkdtempSync(join(tmpdir(), "lumi-fields-drift-"));
    try {
      mkdirSync(join(tmp, "client/src"), { recursive: true });
      writeFileSync(join(tmp, "client/src/all.ts"),
        [...fieldsUsed.keys()].map((k) => `FIELDS.${k};`).join("\n") + "\n");
      ensureSdkStub(tmp);
      // Second call = existing-stub refresh path (stale cache).
      writeFileSync(join(tmp, "client/src/all.ts"),
        [...fieldsUsed.keys()].map((k) => `FIELDS.${k};`).join("\n") +
        "\nFIELDS.__driftProbe.__field;\n");
      ensureSdkStub(tmp);
      const generated = readFileSync(
        join(tmp, "node_modules/@hatch/space-sdk/fields.ts"), "utf8");
      const table = JSON.parse(
        generated.match(/return (\{.*\});/)?.[1] ?? "{}");
      for (const key of fieldsUsed.keys()) {
        const [act = "", fld = ""] = key.split(".");
        if (!(fld in (table[act] ?? {}))) {
          problems.push(`sdk-stub 生成的 fields.ts 缺 FIELDS.${key}（CI #408 同类）`);
        }
      }
      if (!("__field" in (table.__driftProbe ?? {}))) {
        problems.push("sdk-stub 未刷新已有 stub 的 fields.ts（旧缓存会缺新 FIELDS 键，CI #408）");
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  return fieldsUsed.size;
}
