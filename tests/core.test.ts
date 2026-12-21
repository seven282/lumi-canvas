// Unit tests for pure canvas helpers (export-target/card-lock/primitives).
// Run: bun test tests
import { describe, expect, test } from "bun:test";
import { cardLayersOf, parseOverlayLayers, serializeOverlayLayers, shapeStyleOf, type LayerNodeInput } from "../client/src/lib/card-layers";
import { clamp, csvCell, escapeHtml, parseDurationSeconds, parseTags, safeColor, sanitizeFileBase } from "../client/src/lib/primitives";
import { crc32, makeZipBlob } from "../client/src/lib/zip";
import { cutoutFromPixels, CUTOUT_DEFAULTS } from "../client/src/lib/cutout";
import { buildImagePageHtml, resolveCodeExportTarget } from "../client/src/lib/export-target";
import { cardLockBatchTarget, isCardLocked, withoutCardLock } from "../client/src/lib/card-lock";
import { stripLeadingTitle } from "../client/src/lib/primitives";

describe("clamp / parseTags / parseDurationSeconds", () => {
  test("clamp bounds both sides", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
  });
  test("tags split on space/comma/Chinese separators", () => {
    expect(parseTags("小鹿, 表情、治愈  反差")).toEqual(["小鹿", "表情", "治愈", "反差"]);
    expect(parseTags("")).toEqual([]);
    expect(parseTags(undefined)).toEqual([]);
  });
  test("duration parses the first number, else 0", () => {
    expect(parseDurationSeconds("5秒")).toBe(5);
    expect(parseDurationSeconds("约 3.5s")).toBe(3.5);
    expect(parseDurationSeconds("")).toBe(0);
    expect(parseDurationSeconds(undefined)).toBe(0);
  });
  test("duration understands 分/时/冒号写法 (v1.6.21)", () => {
    // Compound units used to total only the first number.
    expect(parseDurationSeconds("1分30秒")).toBe(90);
    expect(parseDurationSeconds("1分30")).toBe(90);
    expect(parseDurationSeconds("2分钟")).toBe(120);
    expect(parseDurationSeconds("1.5分钟")).toBe(90);
    expect(parseDurationSeconds("1小时5分")).toBe(3900);
    expect(parseDurationSeconds("1小时30")).toBe(5400);
    expect(parseDurationSeconds("1h5m")).toBe(3900);
    expect(parseDurationSeconds("5m")).toBe(300);
    expect(parseDurationSeconds("500ms")).toBe(0.5);
    expect(parseDurationSeconds("90秒")).toBe(90);
    expect(parseDurationSeconds("1:30")).toBe(90);
    expect(parseDurationSeconds("01:02:03")).toBe(3723);
    expect(parseDurationSeconds("１：３０")).toBe(90);
    // Pre-existing spellings keep their old results.
    expect(parseDurationSeconds("5")).toBe(5);
    expect(parseDurationSeconds("5s")).toBe(5);
    expect(parseDurationSeconds("约5秒")).toBe(5);
    expect(parseDurationSeconds("3.5")).toBe(3.5);
  });
  test("duration garbage / negative / huge never breaks totals", () => {
    expect(parseDurationSeconds("abc")).toBe(0);
    expect(parseDurationSeconds("秒")).toBe(0);
    expect(parseDurationSeconds("-5秒")).toBe(0);
    expect(parseDurationSeconds("999999999秒")).toBe(24 * 60 * 60);
    expect(parseDurationSeconds("999999999999999999999")).toBe(24 * 60 * 60);
    expect(Number.isFinite(parseDurationSeconds("1:99:99"))).toBe(true);
  });
});

describe("sanitizeFileBase", () => {
  test("path separators and traversal cannot survive", () => {
    expect(sanitizeFileBase("../../etc/passwd", "x")).toBe("etc-passwd");
    expect(sanitizeFileBase("a/b\\c:d*e?f\"g<h>i|j", "x")).toBe("a-b-c-d-e-f-g-h-i-j");
    expect(sanitizeFileBase("..hidden..", "x")).toBe("hidden");
  });
  test("control chars stripped, empty falls back, reserved names escaped", () => {
    expect(sanitizeFileBase("小\u0000鹿\u001f", "x")).toBe("小鹿");
    expect(sanitizeFileBase("   ", "未命名")).toBe("未命名");
    expect(sanitizeFileBase("CON", "x")).toBe("CON-");
    expect(sanitizeFileBase("小鹿 lumi", "x")).toBe("小鹿-lumi");
  });
  test("length capped at 60", () => {
    expect(sanitizeFileBase("鹿".repeat(100), "x").length).toBe(60);
  });
});

describe("escapeHtml / csvCell / safeColor (injection guards)", () => {
  test("script and attribute breakouts are escaped", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
    expect(escapeHtml("a & b 'c'")).toBe("a &amp; b &#39;c&#39;");
  });
  test("csv quoting + formula injection guard", () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(csvCell("+2+2")).toBe('"\'+2+2"');
    expect(csvCell("@SUM(A1)")).toBe('"\'@SUM(A1)"');
    expect(csvCell("小鹿")).toBe('"小鹿"');
  });
  test("only hex/transparent/empty colours survive", () => {
    expect(safeColor("#f96302", "#000")).toBe("#f96302");
    expect(safeColor("transparent", "#000")).toBe("transparent");
    expect(safeColor("", "#000")).toBe("");
    expect(safeColor("red;position:fixed;inset:0", "#000")).toBe("#000");
    expect(safeColor("url(javascript:alert(1))", "#000")).toBe("#000");
    expect(safeColor('"><script>', "#000")).toBe("#000");
  });
});

describe("shapeStyleOf", () => {
  test("defaults and numeric clamps", () => {
    const st = shapeStyleOf({ strokeWidth: "999", opacity: "5", rotation: "-999" });
    expect(st.shapeType).toBe("rect");
    expect(st.strokeWidth).toBe(24);
    expect(st.opacity).toBe(1);
    expect(st.rotation).toBe(-360);
  });
  test("crafted fill/stroke fall back, empty means none", () => {
    const st = shapeStyleOf({ fill: "red;position:fixed", stroke: "" });
    expect(st.fill).toBe("#2f8fc4");
    expect(st.stroke).toBe("");
  });
  test("unknown shape type falls back to rect", () => {
    expect(shapeStyleOf({ shapeType: "star" }).shapeType).toBe("rect");
    expect(shapeStyleOf({ shapeType: "ellipse" }).shapeType).toBe("ellipse");
  });
});

function node(kind: string, data: Record<string, string> = {}, imageUrl: string | null = null): LayerNodeInput {
  return { kind, data, imageUrl };
}

describe("card-internal layers", () => {
  test("image card default stack: background < image < text < stroke", () => {
    const layers = cardLayersOf(node("image", {}, "blob:x"));
    expect(layers.map((l) => l.id)).toEqual(["background", "image", "text", "stroke"]);
  });
  test("text card has no image/stroke layers; audio never counts as image", () => {
    expect(cardLayersOf(node("text")).map((l) => l.id)).toEqual(["background", "text"]);
    expect(cardLayersOf(node("note", {}, "blob:x")).map((l) => l.id)).toContain("image");
    expect(cardLayersOf(node("audio", {}, "blob:x")).map((l) => l.id)).toEqual([
      "background", "waveform", "text", "stroke",
    ]);
  });
  test("overlays sit above content, under stroke; saved order honoured", () => {
    const layers = JSON.stringify([
      { id: "ov-1", type: "text", text: "字幕", x: 0.5, y: 0.9, w: 0.8, h: 0.1 },
    ]);
    const n = node("image", { layers }, "blob:x");
    expect(cardLayersOf(n).map((l) => l.id)).toEqual([
      "background", "image", "text", "ov-1", "stroke",
    ]);
    const reordered = node("image", {
      layers,
      layerOrder: JSON.stringify(["ov-1", "background", "ghost-id"]),
    }, "blob:x");
    const ids = cardLayersOf(reordered).map((l) => l.id);
    expect(ids[0]).toBe("ov-1");
    expect(ids).not.toContain("ghost-id");
    expect(ids.length).toBe(5); // missing layers appended, none lost
  });
  test("layer state: hidden/locked/opacity applied, opacity clamped", () => {
    const n = node("image", {
      layerState: JSON.stringify({ image: { hidden: true, locked: true, opacity: 7 } }),
    }, "blob:x");
    const img = cardLayersOf(n).find((l) => l.id === "image");
    expect(img?.hidden).toBe(true);
    expect(img?.locked).toBe(true);
    expect(img?.opacity).toBe(1);
  });
  test("malformed layer JSON degrades to defaults, never throws", () => {
    const n = node("image", { layers: "{oops", layerOrder: "nope", layerState: "[1]" }, "blob:x");
    expect(cardLayersOf(n).map((l) => l.id)).toEqual(["background", "image", "text", "stroke"]);
  });
  test("overlay parse caps count/text and sanitises colours; round-trips", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `ov-${i}`, type: "text", text: "字".repeat(500),
      color: "red;position:fixed", x: 9, y: -9,
    }));
    const parsed = parseOverlayLayers({ layers: JSON.stringify(many) });
    expect(parsed.length).toBe(12);
    expect(parsed[0]?.text.length).toBe(200);
    expect(parsed[0]?.color).toBe("#ffffff");
    expect(parsed[0]?.x).toBe(1.2);
    const again = parseOverlayLayers({ layers: serializeOverlayLayers(parsed) });
    expect(again.length).toBe(12);
    expect(again[0]?.id).toBe("ov-0");
  });
});

describe("crc32 / ZIP writer", () => {
  test("crc32 known vector", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });
  test("zip structure: local headers, central directory, EOCD, CRCs", async () => {
    const a = new TextEncoder().encode("hello");
    const b = new TextEncoder().encode("小鹿");
    const blob = makeZipBlob([
      { name: "a.txt", data: a },
      { name: "images/小鹿.png", data: b },
    ]);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(buf.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // local header
    expect(view.getUint32(14, true)).toBe(crc32(a));
    // EOCD is the last 22 bytes, entry count = 2
    const eocd = buf.length - 22;
    expect(view.getUint32(eocd, true)).toBe(0x06054b50);
    expect(view.getUint16(eocd + 10, true)).toBe(2);
    const text = new TextDecoder().decode(buf);
    expect(text).toContain("images/小鹿.png");
    expect(text).toContain("hello");
  });
});

function makeImage(w: number, h: number, paint: (x: number, y: number) => [number, number, number, number]) {
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b, a] = paint(x, y);
      src[i] = r; src[i + 1] = g; src[i + 2] = b; src[i + 3] = a;
    }
  }
  return src;
}

describe("cutout pixel engine", () => {
  const opts = { ...CUTOUT_DEFAULTS, feather: 0, shrink: 0, stripOutline: false, tolerance: 36 };
  test("white background removed, subject kept, enclosed white stays opaque", () => {
    // 60x60 white, brown square 20..40, white hole 28..32 inside it
    const src = makeImage(60, 60, (x, y) => {
      const inSquare = x >= 20 && x < 40 && y >= 20 && y < 40;
      const inHole = x >= 28 && x < 32 && y >= 28 && y < 32;
      return inSquare && !inHole ? [160, 110, 70, 255] : [255, 255, 255, 255];
    });
    const r = cutoutFromPixels(src, 60, 60, opts);
    const alphaAt = (x: number, y: number) => r.alpha[y * 60 + x] ?? -1;
    expect(alphaAt(2, 2)).toBeLessThan(0.05); // corner background gone
    expect(alphaAt(24, 24)).toBeGreaterThan(0.95); // subject solid
    expect(alphaAt(30, 30)).toBeGreaterThan(0.95); // enclosed white (eye) kept
    expect(r.coverage).toBeGreaterThan(0.05);
    expect(r.coverage).toBeLessThan(0.5);
    expect(r.alreadyTransparent).toBe(false);
  });
  test("already-transparent input detected, subject kept", () => {
    const src = makeImage(40, 40, (x, y) =>
      x >= 10 && x < 30 && y >= 10 && y < 30 ? [160, 110, 70, 255] : [0, 0, 0, 0],
    );
    const r = cutoutFromPixels(src, 40, 40, { ...opts, tolerance: -1 });
    expect(r.alreadyTransparent).toBe(true);
    expect(r.alpha[20 * 40 + 20] ?? 0).toBeGreaterThan(0.95);
    expect(r.alpha[0] ?? 1).toBeLessThan(0.05);
  });
  test("auto tolerance works on a plain backdrop", () => {
    const src = makeImage(50, 50, (x, y) =>
      x >= 15 && x < 35 && y >= 15 && y < 35 ? [90, 60, 40, 255] : [245, 245, 245, 255],
    );
    const r = cutoutFromPixels(src, 50, 50, { ...CUTOUT_DEFAULTS, feather: 0, shrink: 0 });
    expect(r.alpha[2 * 50 + 2] ?? 1).toBeLessThan(0.05);
    expect(r.alpha[25 * 50 + 25] ?? 0).toBeGreaterThan(0.95);
    expect(r.toleranceUsed).toBeGreaterThan(0);
  });
});

describe("stripLeadingTitle （卡内双重标题）", () => {
  const title = "方案说明 · 健康 App 首页";
  test("plain / heading / bold / colon first lines are stripped", () => {
    expect(stripLeadingTitle(`${title}\n【定位】健康管理`, title)).toBe("【定位】健康管理");
    expect(stripLeadingTitle(`## ${title}\n\n正文`, title)).toBe("正文");
    expect(stripLeadingTitle(`**${title}**\n正文`, title)).toBe("正文");
    expect(stripLeadingTitle(`${title}：\n正文`, title)).toBe("正文");
    expect(stripLeadingTitle(`${title}（女主角）\n正文`, title)).toBe("正文");
  });
  test("title-only body becomes empty; other content untouched", () => {
    expect(stripLeadingTitle(title, title)).toBe("");
    expect(stripLeadingTitle("【定位】健康管理", title)).toBe("【定位】健康管理");
    expect(stripLeadingTitle(`${title}的补充说明\n正文`, title)).toBe(
      `${title}的补充说明\n正文`,
    );
    expect(stripLeadingTitle("正文", "")).toBe("正文");
    expect(stripLeadingTitle(undefined, title)).toBe("");
  });
});

describe("resolveCodeExportTarget （选中导出不偷换卡）", () => {
  const ui: { id: number; kind: string; title: string; imageUrl: string | null } = { id: 1, kind: "ui", title: "健康 App 首页", imageUrl: null };
  const ui2 = { id: 2, kind: "ui", title: "数据页", imageUrl: null };
  const visual = { id: 3, kind: "image", title: "青禾健康 · 首页视觉稿", imageUrl: "/img/3" };
  const note = { id: 4, kind: "note", title: "方案说明", imageUrl: null };
  test("selected picture card exports itself, never another frame", () => {
    const t = resolveCodeExportTarget([visual], [ui]);
    expect(t.mode).toBe("selected-image");
    if (t.mode === "selected-image") expect(t.node.id).toBe(3);
  });
  test("selected UI frame(s) export only themselves; empty selection exports all", () => {
    expect(resolveCodeExportTarget([ui], [ui, ui2])).toEqual({ mode: "selected-ui", frames: [ui] });
    expect(resolveCodeExportTarget([ui, visual], [ui, ui2])).toEqual({ mode: "selected-ui", frames: [ui] });
    expect(resolveCodeExportTarget([], [ui, ui2])).toEqual({ mode: "all-ui", frames: [ui, ui2] });
  });
  test("selected non-UI card without a picture is blocked with a reason", () => {
    const t = resolveCodeExportTarget([note], [ui]);
    expect(t.mode).toBe("blocked");
    if (t.mode === "blocked") expect(t.reason).toContain("方案说明");
    expect(resolveCodeExportTarget([visual, note], [ui]).mode).toBe("blocked");
    expect(
      resolveCodeExportTarget([{ id: 5, kind: "audio", title: "配音", imageUrl: "/a" }], [ui]).mode,
    ).toBe("blocked");
  });
  test("image page embeds the picture once, escapes the title, rejects bad src", () => {
    const html = buildImagePageHtml({
      title: "青禾健康 <script>alert(1)</script>",
      boardName: "app",
      imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
    });
    expect(html).toContain("data:image/png;base64,iVBORw0KGgo=");
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    const bad = buildImagePageHtml({ title: "x", boardName: "app", imageDataUrl: "javascript:alert(1)" });
    expect(bad).not.toContain("javascript:");
    expect(bad).not.toContain("<img");
  });
});

describe("card lock （卡片锁定）", () => {
  test("only layerLocked === \"1\" locks; old cards default unlocked", () => {
    expect(isCardLocked({ layerLocked: "1" })).toBe(true);
    expect(isCardLocked({})).toBe(false);
    expect(isCardLocked({ layerLocked: "" })).toBe(false);
    expect(isCardLocked({ layerLocked: "0" })).toBe(false);
    // data.locked is the character reference lock, not the card lock
    expect(isCardLocked({ locked: "1" })).toBe(false);
  });
  test("batch target: mixed or all-unlocked locks all, all-locked unlocks", () => {
    expect(cardLockBatchTarget([])).toBeNull();
    expect(cardLockBatchTarget([{ layerLocked: "1" }])).toBe(false);
    expect(cardLockBatchTarget([{}, {}])).toBe(true);
    expect(cardLockBatchTarget([{ layerLocked: "1" }, {}])).toBe(true);
    expect(
      cardLockBatchTarget([{ layerLocked: "1" }, { layerLocked: "1" }]),
    ).toBe(false);
  });
  test("copies start unlocked, other fields untouched, input not mutated", () => {
    const data = { layerLocked: "1", locked: "1", prompt: "小鹿" };
    expect(withoutCardLock(data)).toEqual({ locked: "1", prompt: "小鹿" });
    expect(data.layerLocked).toBe("1");
    const plain = { prompt: "小鹿" };
    expect(withoutCardLock(plain)).toBe(plain);
  });
});
