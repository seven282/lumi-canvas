// v1.6.22 component-engineering batch 1: Select + ColorInput
// join the ui library (Chip already lived there), every native
// <select> and type="color" outside the library is replaced, and
// a lint ratchet caps the remaining native button/input/textarea
// so later batches can only shrink them. Source-reading guards,
// same style as tests/components.test.ts.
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

function countNative(tag: string): number {
  const re = new RegExp(`<${tag}\\b`, "g");
  return appSide.reduce(
    (sum, f) => sum + (read(f).match(re) ?? []).length,
    0,
  );
}

describe("ui primitives batch 1 (Select / ColorInput)", () => {
  test("library defines and exports Select + ColorInput, docs list them", () => {
    const input = read("client/src/components/ui/Input.tsx");
    expect(input).toContain("export function Select(");
    expect(input).toContain("export function ColorInput(");
    expect(input).toContain('type="color"');
    const barrel = read("client/src/components/ui/index.ts");
    expect(barrel).toContain("Select");
    expect(barrel).toContain("ColorInput");
    const docs = read("docs/COMPONENTS.md");
    expect(docs).toContain("`Select`");
    expect(docs).toContain("`ColorInput`");
    // Chip was already in the library before this batch.
    expect(barrel).toContain("Chip");
  });

  test("chevron spec is owned by .ui-select, not the raw element", () => {
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(css).toContain(".ui-select {");
    expect(/(^|\n)select \{/.test(css)).toBe(false);
  });

  test("no native select or colour input left outside the library", () => {
    expect(countNative("select")).toBe(0);
    const colorCount = appSide.reduce(
      (sum, f) => sum + (read(f).match(/type="color"/g) ?? []).length,
      0,
    );
    expect(colorCount).toBe(0);
    // The replacements are actually in use (18 selects + 8 colours
    // at batch-1 time; only grows as surfaces are added via ui).
    const uses = (name: string) =>
      appSide.reduce(
        (sum, f) => sum + (read(f).match(new RegExp(`<${name}\\b`, "g")) ?? []).length,
        0,
      );
    expect(uses("Select")).toBeGreaterThanOrEqual(18);
    // Custom-colour entries moved to SwatchColorInput (focus-
    // visible label); visible ColorInput remains for token tab.
    expect(uses("SwatchColorInput")).toBeGreaterThanOrEqual(7);
    expect(uses("ColorInput") + uses("SwatchColorInput")).toBeGreaterThanOrEqual(8);
  });

  test("remaining native controls stay at or under the lint ratchet", () => {
    const lint = read("scripts/lint.mjs");
    expect(lint).toContain("native-control-ratchet");
    // Caps recorded in lint.mjs; counts must not exceed them.
    // Lower both together in later batches, never raise.
    const caps: Record<string, number> = {
      button: 0, // v1.6.25 batch 4: all buttons -> ui family
      input: 0, // v1.6.23 batch 2 cleared input/textarea
      textarea: 0,
      select: 0,
    };
    for (const [tag, cap] of Object.entries(caps)) {
      expect(lint).toContain(`["${tag}", ${cap}]`);
      expect(countNative(tag)).toBeLessThanOrEqual(cap);
    }
  });
});
