// v1.6.24 component-engineering batch 3: the 169 static-class
// pill buttons (hand-written rounded-full + bg + px/py +
// text-size strings, 228 unique class strings measured) move to
// Button — primary/ghost/danger plus the new `surface` variant
// (white pill on surface-2 panels) and `size="sm"` dense spec.
// Remaining native <button>: icon-square, row and
// template-class buttons for later batches. Source-reading
// guards, same style as tests/ui-primitives-1623.test.ts.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

function walk(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}

const appSide = walk("client/src/components")
  .filter((f) => f.endsWith(".tsx") && !f.startsWith("client/src/components/ui/"))
  .concat("client/src/App.tsx");

function countInApp(re: RegExp): number {
  return appSide.reduce(
    (sum, f) => sum + (read(f).match(re) ?? []).length,
    0,
  );
}

describe("ui primitives batch 3 (Button surface variant + sm size)", () => {
  test("library defines surface/sm, docs list them", () => {
    const button = read("client/src/components/ui/Button.tsx");
    expect(button).toContain('"surface"');
    expect(button).toContain("ButtonSize");
    expect(button).toContain("ui-btn-sm");
    const barrel = read("client/src/components/ui/index.ts");
    expect(barrel).toContain("ButtonSize");
    const docs = read("docs/COMPONENTS.md");
    expect(docs).toContain("primary/ghost/surface/danger");
    expect(docs).toContain("size: sm/md");
  });

  test("sm/surface specs are owned by component classes", () => {
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(css).toContain(".ui-btn-sm {");
    expect(css).toContain(".ui-btn-surface {");
  });

  test("no static-class pill button left outside ui", () => {
    // A native button whose static className still hand-writes
    // the pill chrome (rounded-full + variant background).
    const pill =
      /<button\b[^>]*className="[^"]*rounded-full[^"]*bg-\[var\(--(accent|surface-2|surface|danger)\)\]/g;
    const offenders = appSide.filter((f) => {
      const text = read(f);
      return (text.match(pill) ?? []).some(
        // icon-square buttons (h-N + w-N) are the next batch
        (tag) => !/\bh-\d/.test(tag) || !/\bw-\d/.test(tag),
      );
    });
    expect(offenders).toEqual([]);
    // The replacements are actually in use (batch-3 counts:
    // 55 primary, 88 ghost, 23 surface, 3 danger; 119 sm).
    expect(countInApp(/<Button\b/g)).toBeGreaterThanOrEqual(169);
    expect(countInApp(/variant="surface"/g)).toBeGreaterThanOrEqual(23);
    expect(countInApp(/size="sm"/g)).toBeGreaterThanOrEqual(119);
  });

  test("lint ratchet button cap drops 428 -> 0 (batch 4)", () => {
    const lint = read("scripts/lint.mjs");
    expect(lint).toContain('["button", 0]');
    expect(countInApp(/<button\b/g)).toBe(0);
  });
});
