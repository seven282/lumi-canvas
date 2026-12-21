// v1.6.26 copy slimming guards: tooltips are a few
// characters (full description stays in aria-label), help
// bodies fit one line, notices/empty states are one short
// sentence. Length caps keep copy from regrowing; the i18n
// coverage gate in lint keeps zh/en in sync.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { HELP_GROUPS } from "../client/src/lib/help-content";

const root = new URL("..", import.meta.url).pathname;

function walk(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
  });
}

describe("全局文案精简 v1.6.26", () => {
  test("tooltip 三五字：title 属性不超 18 字", () => {
    const long: string[] = [];
    for (const file of walk("client/src").filter((f) => f.endsWith(".tsx"))) {
      const text = readFileSync(join(root, file), "utf8");
      for (const m of text.matchAll(/title="([^"]*[\u4e00-\u9fff][^"]*)"/g)) {
        if ((m[1] ?? "").length > 18) long.push(`${file}: ${m[1]}`);
      }
    }
    expect(long).toEqual([]);
  });

  test("帮助每条一行：正文不超 32 字", () => {
    for (const group of HELP_GROUPS) {
      for (const item of group.items) {
        expect(item.body.length).toBeLessThanOrEqual(32);
      }
    }
  });

  test("提示一句话：showNotice 文案不超 24 字", () => {
    const long: string[] = [];
    for (const file of walk("client/src").filter((f) => f.endsWith(".tsx"))) {
      const text = readFileSync(join(root, file), "utf8");
      for (const m of text.matchAll(
        /showNotice\(\s*"([^"]*[\u4e00-\u9fff][^"]*)"/g,
      )) {
        if ((m[1] ?? "").length > 24) long.push(`${file}: ${m[1]}`);
      }
      // #406: template notices count their static text too.
      for (const m of text.matchAll(/showNotice\(\s*`([^`]*)`/g)) {
        const statik = (m[1] ?? "").replace(/\$\{[^}]*\}/g, "");
        if (/[\u4e00-\u9fff]/.test(statik) && statik.length > 24)
          long.push(`${file}: ${statik}`);
      }
    }
    expect(long).toEqual([]);
  });
});
