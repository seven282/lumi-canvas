// Unit tests for Lottie support (client/src/lib/lottie.ts) and its
// UI-design export integration. Run: bun test tests
import { describe, expect, test } from "bun:test";
import {
  STICKER_SETTINGS,
  animSettingsOf,
} from "../client/src/lib/animation";
import {
  buildImageLottie,
  buildLottieHtmlPage,
  lottieMetaOf,
  lottieSettingsOf,
  lottieSettingsToData,
  lottieSummaryOf,
  parseLottieJson,
  placeholderLottie,
  LOTTIE_PLAYER_CDN,
} from "../client/src/lib/lottie";
import { resolveCodeExportTarget } from "../client/src/lib/export-target";
import { defaultDesign, insertComponent, makeElement } from "../client/src/lib/ui-design";
import { parseDesign, serializeDesign } from "../client/src/lib/ui-design-io";
import { codeExportFiles, exportHtml, exportReact } from "../client/src/lib/ui-design-export";

const sample = () => placeholderLottie("bounce-dot");

describe("parse / validate", () => {
  test("accepts a real Lottie shape and reads meta", () => {
    const r = parseLottieJson(JSON.stringify(sample()));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.meta.fr).toBe(30);
      expect(r.meta.durationSec).toBeCloseTo(1.2);
      expect(r.meta.layerCount).toBe(1);
      expect(r.meta.w).toBe(240);
    }
  });
  test("rejects non-JSON and non-Lottie JSON", () => {
    expect(parseLottieJson("not json").ok).toBe(false);
    // Project / design JSON must not pass as an animation.
    expect(parseLottieJson(JSON.stringify({ format: "infinite-canvas-project", nodes: [] })).ok).toBe(false);
    expect(parseLottieJson(JSON.stringify({ v: "5.7", fr: 30, ip: 0, op: 30, w: 100, h: 100, layers: [] })).ok).toBe(false);
    expect(lottieMetaOf(null)).toBeNull();
    expect(lottieMetaOf([1, 2])).toBeNull();
  });
});

describe("playback settings", () => {
  test("defaults and round-trip", () => {
    expect(lottieSettingsOf({})).toEqual({ speed: 1, loop: "loop" });
    const s = { speed: 1.5, loop: "pingpong" as const };
    expect(lottieSettingsOf(lottieSettingsToData(s))).toEqual(s);
    expect(lottieSettingsOf({ lottieSpeed: "9", lottieLoop: "sideways" })).toEqual({
      speed: 1,
      loop: "loop",
    });
  });
  test("summary from stored meta", () => {
    expect(lottieSummaryOf({})).toContain("还没上传");
    const line = lottieSummaryOf({
      fileName: "loading.json",
      lottieDuration: "2.40",
      lottieFr: "60",
      lottieLayers: "12",
      lottieSpeed: "2",
      lottieLoop: "once",
    });
    expect(line).toContain("2.4秒");
    expect(line).toContain("60fps");
    expect(line).toContain("12 图层");
    expect(line).toContain("单次");
  });
});

describe("picture preset -> Lottie JSON", () => {
  const bounce = { ...STICKER_SETTINGS };
  const build = (settings = bounce) =>
    buildImageLottie(settings, {
      name: "小鹿弹跳",
      imageDataUri: "data:image/png;base64,iVBORw0KGgo=",
      imageW: 360,
      imageH: 360,
    });

  test("produces a valid Lottie with embedded image asset", () => {
    const doc = build();
    const meta = lottieMetaOf(doc);
    expect(meta).not.toBeNull();
    expect(meta?.durationSec).toBeCloseTo(1.2, 1);
    const assets = doc.assets as { p: string; e: number }[];
    expect(assets[0]?.p).toStartWith("data:image/png;base64,");
    expect(assets[0]?.e).toBe(1);
    const layers = doc.layers as { ty: number; refId: string; ks: Record<string, { a: number; k: unknown }> }[];
    expect(layers[0]?.ty).toBe(2);
    expect(layers[0]?.refId).toBe("image_0");
    // Transform is keyframed, not static.
    expect(layers[0]?.ks.p?.a).toBe(1);
    expect(layers[0]?.ks.s?.a).toBe(1);
    expect(layers[0]?.ks.r?.a).toBe(1);
    expect(layers[0]?.ks.o?.a).toBe(1);
  });

  test("bounce keyframes move up then return to start (seamless loop)", () => {
    const doc = build();
    const layers = doc.layers as { ks: { p: { k: { t: number; s: number[] }[] } } }[];
    const keys = layers[0]?.ks.p.k ?? [];
    expect(keys.length).toBeGreaterThan(10);
    const ys = keys.map((k) => k.s[1] ?? 0);
    const startY = ys[0] ?? 0;
    expect(Math.min(...ys)).toBeLessThan(startY - 20); // hops up
    expect(ys[ys.length - 1]).toBeCloseTo(startY, 0); // back home
    // Keyframe times are increasing and end at op.
    const ts = keys.map((k) => k.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
    expect(ts[ts.length - 1]).toBe(doc.op as number);
  });

  test("pingpong camera move doubles the period and returns", () => {
    const zoom = animSettingsOf({
      animPreset: "zoom-in",
      animDuration: "2",
      animLoop: "pingpong",
    });
    const doc = build(zoom);
    expect(lottieMetaOf(doc)?.durationSec).toBeCloseTo(4, 1);
    const layers = doc.layers as { ks: { s: { k: { s: number[] }[] } } }[];
    const scales = (layers[0]?.ks.s.k ?? []).map((k) => k.s[0] ?? 0);
    expect(Math.max(...scales)).toBeGreaterThan((scales[0] ?? 0) * 1.2);
    expect(scales[scales.length - 1]).toBeCloseTo(scales[0] ?? 0, 0);
  });

  test("spin rotates a full turn", () => {
    const spin = animSettingsOf({ animPreset: "spin", animDuration: "1" });
    const doc = build(spin);
    const layers = doc.layers as { ks: { r: { k: { s: number[] }[] } } }[];
    const rots = (layers[0]?.ks.r.k ?? []).map((k) => k.s[0] ?? 0);
    expect(Math.max(...rots)).toBeGreaterThan(300);
  });
});

describe("HTML player page", () => {
  test("embeds JSON and references the pinned player", () => {
    const html = buildLottieHtmlPage({
      title: "加载动画",
      animationJson: JSON.stringify(sample()),
      settings: { speed: 1.5, loop: "pingpong" },
    });
    expect(html).toContain(LOTTIE_PLAYER_CDN);
    expect(html).toContain("lottie.loadAnimation");
    expect(html).toContain("anim.setSpeed(1.5)");
    expect(html).toContain("loopComplete");
    expect(html).toContain("bounce-dot");
  });
  test("embedded JSON cannot break out of the script tag", () => {
    const html = buildLottieHtmlPage({
      title: "x",
      animationJson: '{"nm":"</script><script>alert(1)</script>"}',
      settings: { speed: 1, loop: "loop" },
    });
    expect(html).not.toContain("</script><script>alert(1)");
  });
});

describe("selected-card export target", () => {
  test("selected Lottie card exports itself, never another frame", () => {
    const ui: { id: number; kind: string; title: string; imageUrl: string | null } = { id: 1, kind: "ui", title: "首页", imageUrl: null };
    const lot = { id: 2, kind: "lottie", title: "加载", imageUrl: "/blob/x.json" };
    expect(resolveCodeExportTarget([lot], [ui])).toEqual({
      mode: "selected-lottie",
      node: lot,
    });
    // Empty Lottie card (no file yet) is blocked, not swapped.
    expect(
      resolveCodeExportTarget([{ ...lot, imageUrl: null }], [ui]).mode,
    ).toBe("blocked");
  });
});

describe("UI design Lottie element", () => {
  const designWithLottie = () => {
    const d = defaultDesign();
    return {
      ...d,
      elements: [
        ...d.elements,
        makeElement({ type: "lottie", x: 16, y: 500, w: 358, h: 220 }),
      ],
    };
  };

  test("element survives design JSON round-trip", () => {
    const d = designWithLottie();
    const back = parseDesign(serializeDesign(d));
    const el = back.elements.find((e) => e.type === "lottie");
    expect(el?.text).toBe("animation.json");
  });

  test("component library inserts a Lottie module", () => {
    const d = insertComponent(defaultDesign(), "lottie-anim");
    expect(d.elements.some((e) => e.type === "lottie")).toBe(true);
  });

  test("HTML export carries player reference + data-lottie-src", () => {
    const html = exportHtml(designWithLottie());
    expect(html).toContain('data-lottie-src="animation.json"');
    expect(html).toContain(LOTTIE_PLAYER_CDN);
    expect(html).toContain("lottie.loadAnimation");
    // No Lottie element -> no player script (file stays lean).
    expect(exportHtml(defaultDesign())).not.toContain("lottie.loadAnimation");
  });

  test("React export carries a LottiePlayer component", () => {
    const tsx = exportReact(designWithLottie());
    expect(tsx).toContain("function LottiePlayer");
    expect(tsx).toContain('import lottie from "lottie-web"');
    expect(tsx).toContain('<LottiePlayer src="animation.json" />');
    expect(exportReact(defaultDesign())).not.toContain("LottiePlayer");
  });

  test("code package ships a playable placeholder animation.json", () => {
    const files = codeExportFiles(designWithLottie(), "screen");
    const anim = files.find((f) => f.name === "animation.json");
    expect(anim).toBeDefined();
    expect(parseLottieJson(anim?.content ?? "").ok).toBe(true);
    const readme = files.find((f) => f.name === "README.md");
    expect(readme?.content).toContain("animation.json");
    // Without a Lottie element the package is unchanged.
    expect(
      codeExportFiles(defaultDesign(), "screen").some(
        (f) => f.name === "animation.json",
      ),
    ).toBe(false);
  });
});
