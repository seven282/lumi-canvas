// Fix batch C (client) regression tests: 271 offline-cache
// strict parse on the production path, 272 badge-fill contrast,
// 273 unsharp convolution equivalence, 274 board query options,
// 276 paging helpers, 287 crash-theme/token consistency,
// 300 dot-grid layer phase. Pure logic + token file reads.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { shouldLoadOfflineCache } from "../client/src/lib/offline-cache";
import { parseOfflineCache } from "../client/src/lib/prefs-payloads";
import { unsharpPixelsRows } from "../client/src/lib/anim-export";
import { BOARD_QUERY_OPTIONS } from "../client/src/hooks/useWorkspaceData";
import { fetchAllPages, nextPageLimit } from "../client/src/lib/paging";
import { CRASH_THEME } from "../client/src/lib/tokens";
import { DOT_LAYER_INSET, dotGridLayer } from "../client/src/lib/dot-grid";
import { chromePropsEqual } from "../client/src/lib/memo-chrome";


describe("271 parseOfflineCache (production import path)", () => {
  const good = {
    boards: [{ id: 1, name: "项目", nodeCount: 1, rev: 2, updatedAt: "2026-12-20" }],
    boardId: 1,
    boardData: {
      nodes: [{
        id: 10, boardId: 1, kind: "note", title: "卡", x: 0, y: 0, w: 100,
        h: 80, z: 1, color: "orange", data: { body: "hi" },
        imageUrl: null, thumbUrl: null, imageBlobKey: null,
        thumbBlobKey: null, updatedAt: "2026-12-20",
      }],
      edges: [], rev: 2,
    },
    savedAt: 42,
  };
  test("well-formed cache parses, savedAt kept", () => {
    const parsed = parseOfflineCache(JSON.stringify(good));
    expect(parsed?.savedAt).toBe(42);
    expect(parsed?.boards).toHaveLength(1);
    expect(parsed?.boardData.nodes[0]?.data.body).toBe("hi");
  });
  test("boards not an array / nodes not an array -> null", () => {
    expect(parseOfflineCache(JSON.stringify({ ...good, boards: {} }))).toBeNull();
    expect(parseOfflineCache(JSON.stringify({
      ...good, boardData: { nodes: {}, edges: [] },
    }))).toBeNull();
    expect(parseOfflineCache(JSON.stringify({
      ...good, boardData: { nodes: [] },
    }))).toBeNull();
    expect(parseOfflineCache(JSON.stringify({ ...good, boardId: "1" }))).toBeNull();
  });
  test("malformed nodes/boards drop, good ones survive", () => {
    const raw = structuredClone(good) as Record<string, unknown>;
    (raw.boards as unknown[]).push({ id: "bad" }, null, 7);
    const data = raw.boardData as Record<string, unknown>;
    (data.nodes as unknown[]).push({ id: 99 }, { ...good.boardData.nodes[0], x: "0" });
    const parsed = parseOfflineCache(JSON.stringify(raw));
    expect(parsed?.boards).toHaveLength(1);
    expect(parsed?.boardData.nodes).toHaveLength(1);
  });
  test("shouldLoadOfflineCache policy unchanged", () => {
    expect(shouldLoadOfflineCache({ isOnline: true, workspaceError: false, boardError: false })).toBe(false);
    expect(shouldLoadOfflineCache({ isOnline: false, workspaceError: false, boardError: false })).toBe(true);
    expect(shouldLoadOfflineCache({ isOnline: true, workspaceError: true, boardError: false })).toBe(true);
    expect(shouldLoadOfflineCache({ isOnline: true, workspaceError: false, boardError: true })).toBe(true);
  });
});

function luminance(hex: string): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = channel(parseInt(hex.slice(1, 3), 16));
  const g = channel(parseInt(hex.slice(3, 5), 16));
  const b = channel(parseInt(hex.slice(5, 7), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const whiteContrast = (hex: string) => 1.05 / (luminance(hex) + 0.05);

describe("272 badge fill contrast (WCAG AA, white text)", () => {
  const css = read("client/src/styles/tokens.css");
  const fills = [...css.matchAll(/--(?:status|due)-[a-z]+-fill:\s*(#[0-9a-f]{6})/gi)]
    .map((m) => m[1] as string);
  test("both themes define status+due fills", () => {
    // Used fills only (v1.6.54): unused none-fill removed,
    // dark values identical to light inherit :root.
    expect(fills).toHaveLength(14);
  });
  test("every fill clears 4.5:1 against white", () => {
    for (const hex of fills) {
      expect(whiteContrast(hex)).toBeGreaterThanOrEqual(4.5);
    }
  });
  test("badge font floor is 11px in CardLabel", () => {
    const src = read("client/src/components/canvas/cards/CardLabel.tsx");
    expect(src).not.toContain("Math.max(9,");
    expect(src.match(/Math\.max\(11, fontSize \* 0\.82\)/g)).toHaveLength(2);
  });
});

describe("273 unsharp convolution", () => {
  const w = 4;
  const h = 3;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < src.length; i++) src[i] = (i * 37) % 256;
  test("banded rows equal the full pass (worker/fallback parity)", () => {
    const full = new Uint8ClampedArray(src.length);
    unsharpPixelsRows(src, full, w, h, 0, h);
    const banded = new Uint8ClampedArray(src.length);
    unsharpPixelsRows(src, banded, w, h, 0, 1);
    unsharpPixelsRows(src, banded, w, h, 1, h);
    expect([...banded]).toEqual([...full]);
  });
  test("alpha channel is preserved", () => {
    const out = new Uint8ClampedArray(src.length);
    unsharpPixelsRows(src, out, w, h, 0, h);
    for (let i = 3; i < src.length; i += 4) expect(out[i]).toBe(src[i]);
  });
  test("flat image is unchanged", () => {
    const flat = new Uint8ClampedArray(w * h * 4).fill(128);
    const out = new Uint8ClampedArray(flat.length);
    unsharpPixelsRows(flat, out, w, h, 0, h);
    expect([...out]).toEqual([...flat]);
  });
});

describe("274 board query options", () => {
  test("staleTime 30-45s and no focus refetch", () => {
    expect(BOARD_QUERY_OPTIONS.staleTime).toBeGreaterThanOrEqual(30_000);
    expect(BOARD_QUERY_OPTIONS.staleTime).toBeLessThanOrEqual(45_000);
    expect(BOARD_QUERY_OPTIONS.refetchOnWindowFocus).toBe(false);
  });
});

describe("276 paging helpers", () => {
  test("fetchAllPages walks past the first page", async () => {
    const all = Array.from({ length: 1250 }, (_, i) => i);
    const calls: number[] = [];
    const { items, total } = await fetchAllPages(async (limit, offset) => {
      calls.push(offset);
      return { items: all.slice(offset, offset + limit), total: all.length };
    });
    expect(items).toHaveLength(1250);
    expect(total).toBe(1250);
    expect(calls).toEqual([0, 500, 1000]);
  });
  test("fetchAllPages stops on a short page even if total lies", async () => {
    const { items } = await fetchAllPages(async () => ({ items: [1, 2], total: 999 }));
    expect(items).toEqual([1, 2]);
  });
  test("nextPageLimit grows by a page, capped at total and 500", () => {
    expect(nextPageLimit(100, 260, 100)).toBe(200);
    expect(nextPageLimit(200, 260, 100)).toBe(260);
    expect(nextPageLimit(450, 1000, 100)).toBe(500);
    expect(nextPageLimit(100, 80, 100)).toBe(100);
  });
});

describe("283 chromePropsEqual (RightPanels memo comparator)", () => {
  test("pan frame: same data props, new render callbacks -> equal", () => {
    const nodes = [{ id: 1 }];
    const a = { nodes, inspectorWidth: 320, inspectorPresence: { mounted: true, leaving: false }, renderInspector: () => 1 };
    const b = { nodes, inspectorWidth: 320, inspectorPresence: { mounted: true, leaving: false }, renderInspector: () => 2 };
    expect(chromePropsEqual(a, b)).toBe(true);
  });
  test("inspector width / nodes change busts the memo", () => {
    const nodes = [{ id: 1 }];
    expect(chromePropsEqual({ nodes, inspectorWidth: 320 }, { nodes, inspectorWidth: 360 })).toBe(false);
    expect(chromePropsEqual({ nodes }, { nodes: [{ id: 1 }] })).toBe(false);
  });
});

describe("287 crash theme matches tokens.css", () => {
  const css = read("client/src/styles/tokens.css");
  const darkBlock = css.slice(css.indexOf(":root.theme-dark"));
  const token = (block: string, name: string) =>
    new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i").exec(block)?.[1]?.toLowerCase();
  test("dark values mirror the dark token block", () => {
    expect(token(darkBlock, "--bg")).toBe(CRASH_THEME.dark.bg);
    expect(token(darkBlock, "--text")).toBe(CRASH_THEME.dark.text);
    expect(token(darkBlock, "--dim")).toBe(CRASH_THEME.dark.dim);
    expect(token(darkBlock, "--accent")).toBe(CRASH_THEME.dark.accent);
    expect(token(darkBlock, "--on-accent")).toBe(CRASH_THEME.dark.onAccent);
    expect(token(darkBlock, "--surface-2")).toBe(CRASH_THEME.dark.surface);
  });
  test("light values mirror the root token block", () => {
    const lightBlock = css.slice(0, css.indexOf(":root.theme-dark"));
    expect(token(lightBlock, "--bg")).toBe(CRASH_THEME.light.bg);
    expect(token(lightBlock, "--text")).toBe(CRASH_THEME.light.text);
    expect(token(lightBlock, "--dim")).toBe(CRASH_THEME.light.dim);
    expect(token(lightBlock, "--accent")).toBe(CRASH_THEME.light.accent);
    expect(token(lightBlock, "--surface")).toBe(CRASH_THEME.light.surface);
  });
  test("no raw hex left in main/hooks colour sites", () => {
    for (const rel of [
      "client/src/main.tsx",
      "client/src/hooks/useImageEditor.ts",
      "client/src/hooks/usePngExport.ts",
    ]) {
      expect(read(rel)).not.toMatch(/#[0-9a-f]{6}\b/i);
    }
  });
});

describe("300 dot-grid layer phase", () => {
  test("translate is viewport offset modulo spacing, inset covers it", () => {
    for (const [x, y, k, spacing] of [
      [0, 0, 1, 26], [123.4, -56.7, 1, 26], [-999, 888, 2.5, 52], [40, 40, 0.12, 13],
    ] as const) {
      const { size, transform } = dotGridLayer({ x, y, k }, spacing);
      const m = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(transform);
      const tx = Number(m?.[1]);
      const ty = Number(m?.[2]);
      expect(size).toBeCloseTo(spacing * k);
      // Layer origin sits at -INSET + t; pattern phase must
      // match the old backgroundPosition (x, y) modulo size.
      const phase = (v: number, t: number) =>
        (((-DOT_LAYER_INSET + t - v) % size) + size) % size;
      expect(phase(x, tx)).toBeCloseTo(0, 6);
      expect(phase(y, ty)).toBeCloseTo(0, 6);
      // Translation never exposes an edge.
      expect(tx).toBeGreaterThanOrEqual(0);
      expect(tx).toBeLessThan(DOT_LAYER_INSET);
      expect(ty).toBeGreaterThanOrEqual(0);
      expect(ty).toBeLessThan(DOT_LAYER_INSET);
    }
  });
});
