// CI stub fields macro table (split from sdk-stub.mjs,
// CI #408): scan client/src FIELDS.<action>.<field> usages.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Stub fields macro table: same FIELDS.<action>.<field>
 *  shape with empty attrs; limits asserted locally, not faked.
 *  @param {string} root @param {string} dir */
export function writeFieldsStub(root, dir) {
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
}

