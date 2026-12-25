// v1.6.25 component-engineering batch 4: the remaining 259
// native <button> outside components/ui (icon-square, list-row
// and template-class buttons) move to the completed button
// family — IconButton variants/sizes, ToggleChip, RowButton,
// SwatchButton, TileButton, TextButton, and Pressable for the
// six genuinely one-off canvas geometries (ports, task
// checkbox, AI capsule, shortcut key, minimap, prototype
// hotspot). The chipBtn/segBtn/iconBtn/tabBtn/chipCls class
// strings and their prop chains are deleted, and the lint
// ratchet caps every native control at zero. Source-reading
// guards, same style as tests/ui-primitives-1624.test.ts.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");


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

describe("ui primitives batch 4 (button family complete, native button zero)", () => {
  test("library defines the family, barrel and docs list it", () => {
    const button = read("client/src/components/ui/Button.tsx");
    for (const name of [
      "Pressable",
      "ToggleChip",
      "RowButton",
      "SwatchButton",
      "TileButton",
      "TextButton",
      "IconButtonVariant",
      "IconButtonSize",
      '"dangerSoft"',
      '"overlay"',
      '"glass"',
      '"toolbar"',
      '"toggle"',
    ]) {
      expect(button).toContain(name);
    }
    const docs = read("docs/COMPONENTS.md");
    for (const name of [
      "Pressable",
      "ToggleChip",
      "RowButton",
      "SwatchButton",
      "TileButton",
      "TextButton",
    ]) {
      expect(docs).toContain(name);
    }
  });

  test("specs are owned by component classes in the components layer", () => {
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(css).toContain("@layer components {");
    for (const spec of [
      ".ui-btn-dangerSoft {",
      ".ui-btn-overlay, .ui-chip-off-overlay, .ui-icon-overlay {",
      ".ui-btn-glass {",
      ".ui-toggle-chip {",
      ".ui-btn-primary, .ui-chip-on-accent, .ui-icon-accent,",
      ".ui-icon-toolbar {",
      ".ui-icon-accent.ui-icon-active, .ui-icon-toggle.ui-icon-active,",
      ".ui-row-btn {",
      ".ui-swatch {",
      ".ui-tile-btn {",
      ".ui-text-btn {",
    ]) {
      expect(css).toContain(spec);
    }
    // Dense icon slots keep their width on coarse pointers so
    // list rows do not reflow; height still reaches 44px.
    const chrome = read("client/src/styles/chrome.css");
    expect(chrome).toContain(".ui-icon-btn:not(.ui-icon-dense)");
  });

  test("no native button left outside ui, replacements in use", () => {
    expect(countInApp(/<button\b/g)).toBe(0);
    // Batch-4 migration counts (only grows via the ui library).
    expect(countInApp(/<IconButton\b/g)).toBeGreaterThanOrEqual(93);
    expect(countInApp(/<ToggleChip\b/g)).toBeGreaterThanOrEqual(83) // 83 after empty-state slimming (item 39);
    expect(countInApp(/<RowButton\b/g)).toBeGreaterThanOrEqual(25); // v1.7.14: editor rows deleted with the workspace
    expect(countInApp(/<SwatchButton\b/g)).toBeGreaterThanOrEqual(10); // 10 after v1.6.81 old timeline panel deletion
    expect(countInApp(/<TileButton\b/g)).toBeGreaterThanOrEqual(10); // 10 after v1.6.81 old timeline panel deletion
    expect(countInApp(/<TextButton\b/g)).toBeGreaterThanOrEqual(4);
    expect(countInApp(/<Pressable\b/g)).toBeGreaterThanOrEqual(6);
  });

  test("helper class strings and their prop chains are gone", () => {
    expect(countInApp(/\b(chipBtn|segBtn|iconBtn|tabBtn|chipCls)\b/g)).toBe(0);
    expect(read("client/src/hooks/usePngExport.ts")).not.toContain("segBtn");
  });

  test("lint ratchet caps every native control at zero", () => {
    const lint = read("scripts/lint-interaction.mjs");
    for (const tag of ["button", "input", "textarea", "select"]) {
      expect(lint).toContain(`["${tag}", 0]`);
    }
  });
});
