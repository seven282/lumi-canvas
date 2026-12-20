// v1.6.23 component-engineering batch 2: every native
// <input>/<textarea> outside the ui library is replaced —
// text/number via Input variants (field/pill/compact/dense/
// bare), range via Slider, file via FileInput — and the per-file
// `inputCls` strings plus their prop-drilling chain are deleted.
// Only native <button> remains for later batches. Source-reading
// guards, same style as tests/ui-primitives-1622.test.ts.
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

describe("ui primitives batch 2 (Input variants / Slider / FileInput)", () => {
  test("library defines variants + FileInput, docs list them", () => {
    const input = read("client/src/components/ui/Input.tsx");
    expect(input).toContain("export function FileInput(");
    expect(input).toContain('type="file"');
    for (const variant of ["field", "pill", "compact", "dense", "bare"]) {
      expect(input).toContain(`"${variant}"`);
    }
    const barrel = read("client/src/components/ui/index.ts");
    expect(barrel).toContain("FileInput");
    const docs = read("docs/COMPONENTS.md");
    expect(docs).toContain("`FileInput`");
    expect(docs).toContain("compact");
  });

  test("compact/dense/slider specs are owned by component classes", () => {
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(css).toContain(".ui-input-compact {");
    expect(css).toContain(".ui-input-dense {");
    expect(css).toContain(".ui-slider {");
    expect(css).not.toContain('input[type="range"]');
    expect(css).not.toContain('input[type="checkbox"]');
  });

  test("no native input/textarea or range/file type left outside ui", () => {
    expect(countInApp(/<input\b/g)).toBe(0);
    expect(countInApp(/<textarea\b/g)).toBe(0);
    expect(countInApp(/type="range"/g)).toBe(0);
    expect(countInApp(/type="file"/g)).toBe(0);
    // The replacements are actually in use (batch-2 counts:
    // 21 range -> Slider, 6 file -> FileInput, 37 text/number
    // -> Input, 13 textarea -> Textarea; only grows via ui).
    expect(countInApp(/<Slider\b/g)).toBeGreaterThanOrEqual(21);
    expect(countInApp(/<FileInput\b/g)).toBeGreaterThanOrEqual(6);
    expect(countInApp(/<Input\b/g)).toBeGreaterThanOrEqual(37);
    expect(countInApp(/<Textarea\b/g)).toBeGreaterThanOrEqual(13);
  });

  test("inputCls strings and their prop chain are gone", () => {
    expect(countInApp(/inputCls/g)).toBe(0);
  });

  test("lint ratchet caps input/textarea/button at zero", () => {
    const lint = read("scripts/lint.mjs");
    expect(lint).toContain('["input", 0]');
    expect(lint).toContain('["textarea", 0]');
    expect(lint).toContain('["button", 0]');
    expect(countInApp(/<button\b/g)).toBe(0);
  });
});
