// Review16 engineering batch behavior tests (#520/#521/#522/#523):
// App assembly smoke, dialog open/close rendering, export entry
// presence, and gate self-test samples (lint graph export*/
// dynamic-import edges, ratchet table validation). No source
// string assertions: everything renders or runs for real.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "../client/src/App";
import { BoardDialogs } from "../client/src/components/chrome/BoardDialogs";
import { checkImportCycles } from "../scripts/lint-graph.mjs";
import { RATCHETS, validateRatchets } from "../scripts/lint-file-ratchets.mjs";

const noop = () => undefined;
const showNotice = () => undefined;

describe("#523 App assembly smoke", () => {
  test("App mounts shell + canvas stage + chrome overlays", () => {
    const qc = new QueryClient();
    const html = renderToString(
      <QueryClientProvider client={qc}><App /></QueryClientProvider>,
    );
    expect(html.includes('data-app-mounted="true"')).toBe(true);
    expect(html.includes('role="application"')).toBe(true);
    // Export entry lives in the top bar chrome (OverlayLayer).
    expect(html.includes("导出")).toBe(true);
  });
});

describe("#520 dialog open/close rendering", () => {
  const base = {
    batchImageTool: null, nodes: [], readOnly: false, boardName: "b",
    onCloseBoardView: noop, onCloseBatchImageTool: noop, onLocate: noop,
    onSetStatus: noop, onSetDue: noop, onSetData: noop, showNotice,
  };
  test("closed board dialogs render nothing", () => {
    expect(renderToString(<BoardDialogs {...base} boardView={null} />)).toBe("");
  });
  test("kanban view opens its dialog surface", () => {
    const html = renderToString(<BoardDialogs {...base} boardView="kanban" />);
    expect(html.length).toBeGreaterThan(0);
    expect(html.includes("看板") || html.includes("待办") || html.includes("进行中")).toBe(true);
  });
});

describe("#522 lint graph gate samples", () => {
  const run = (files: Record<string, string>) => {
    const fails: string[] = [];
    checkImportCycles({
      srcFiles: Object.keys(files),
      readSrc: (f) => files[f] ?? "",
      fail: (_f, _l, rule, detail) => fails.push(`${rule}:${detail}`),
      ratchet: () => undefined,
    });
    return fails;
  };
  test("export * cycle is detected", () => {
    const fails = run({
      "client/src/a.ts": 'export * from "./b";',
      "client/src/b.ts": 'export * from "./a";',
    });
    expect(fails.some((f) => f.startsWith("import-cycle"))).toBe(true);
  });
  test("dynamic import cycle is detected", () => {
    const fails = run({
      "client/src/a.ts": 'export const load = () => import("./b");',
      "client/src/b.ts": 'import "./a"; export const b = 1;',
    });
    expect(fails.some((f) => f.startsWith("import-cycle"))).toBe(true);
  });
  test("acyclic export * passes", () => {
    const fails = run({
      "client/src/a.ts": 'export * from "./b";',
      "client/src/b.ts": "export const b = 1;",
    });
    expect(fails).toEqual([]);
  });
});

describe("#521 ratchet table validation", () => {
  test("no duplicate paths, every entry exists on disk", () => {
    const paths = RATCHETS.map(([f]) => f);
    expect(new Set(paths).size).toBe(paths.length);
    const fails: string[] = [];
    validateRatchets(new URL("..", import.meta.url).pathname,
      (_f, _l, rule, detail) => fails.push(`${rule}:${detail}`));
    expect(fails).toEqual([]);
  });
});
