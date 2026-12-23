// FIELDS key drift (CI #408): every spread + SPEC key must
// exist in shim table, lib/fields Pick and generated stub.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureSdkStub } from "./sdk-stub.mjs";

/** @param {{walk:(d:string)=>string[],read:(r:string)=>string,problems:string[]}} ctx
 *  @returns {number} used FIELDS key count */
export function checkFieldsDrift({ walk, read, problems }) {
  const fieldsUsed = new Map();
  for (const file of walk("client/src")) {
    if (!/\.tsx?$/.test(file)) continue;
    for (const m of read(file).matchAll(/\bFIELDS\.(\w+)\.(\w+)/g)) {
      const key = `${m[1]}.${m[2]}`;
      if (!fieldsUsed.has(key)) fieldsUsed.set(key, file);
    }
  }
  // All SPEC keys too, not only spread keys: an unused SPEC
  // entry must still exist in shim/stub/Pick (CI drift guard).
  for (const m of (read("client/src/lib/fields.ts").match(
    /const SPEC =([\s\S]*?);/)?.[1] ?? "").matchAll(/"([^"]+)"/g))
    for (const entry of (m[1] ?? "").split(" ")) {
      const [act = "", fields = ""] = entry.split(":");
      for (const fld of fields.split(","))
        if (act && fld) fieldsUsed.set(`${act}.${fld}`,
          fieldsUsed.get(`${act}.${fld}`) ?? "lib/fields.ts SPEC");
    }
  {
    // (a) tests/sdk-shim.ts actionFields table.
    const shimBody = read("tests/sdk-shim.ts").match(
      /export function actionFields\(\)[^{]*\{([\s\S]*?)\n\}/,
    )?.[1] ?? "";
    /** @type {Map<string,Set<string>>} */ const shimTable = new Map();
    for (const m of shimBody.matchAll(/^\s+(\w+):\s*\{(.*)\},?$/gm))
      shimTable.set(m[1] ?? "", new Set(
        [...(m[2] ?? "").matchAll(/(\w+):/g)].map((f) => f[1] ?? "")));
    // (b) lib/fields.ts Pick list.
    const pick = new Set(
      [...read("client/src/lib/fields.ts").matchAll(/\|\s*"(\w+)"/g)]
        .map((m) => m[1] ?? ""),
    );
    for (const [key, file] of fieldsUsed) {
      const [act = "", fld = ""] = key.split(".");
      if (!shimTable.get(act)?.has(fld)) problems.push(
        `${file} 用了 FIELDS.${key}，tests/sdk-shim.ts actionFields 表缺此键（CI #408 同类）`);
      if (!pick.has(act)) problems.push(
        `${file} 用了 FIELDS.${key}，client/src/lib/fields.ts Pick 未含 ${act}`);
    }
    // (c) generated CI stub, functionally via temp root.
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
        if (!(fld in (table[act] ?? {}))) problems.push(
          `sdk-stub 生成的 fields.ts 缺 FIELDS.${key}（CI #408 同类）`);
      }
      if (!("__field" in (table.__driftProbe ?? {}))) problems.push(
        "sdk-stub 未刷新已有 stub 的 fields.ts（旧缓存会缺新 FIELDS 键，CI #408）");
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
  return fieldsUsed.size;
}
