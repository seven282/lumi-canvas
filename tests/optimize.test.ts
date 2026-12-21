// v1.2.0 optimization round: image decode cache, generation
// failure classification, smart tags + similar, UI variants +
// breakpoints, timeline keyframes + subtitle styles, and the
// core.ts split (cutout / search-index re-exported unchanged).
import { describe, expect, test } from "bun:test";
import {
  clearDecodeCache,
  decodeCacheSize,
  DECODE_CACHE_CAP,
  isDecoded,
  markDecoded,
} from "../client/src/lib/image-cache";
import { classifyGenerationFailure } from "../client/src/lib/generation-failure";
import {
  similarNodes,
  smartTagCounts,
  smartTagsOf,
  type SmartAssetNode,
} from "../client/src/lib/smart-assets";
import {
  activeVariantKey,
  breakpointOverflow,
  UI_BREAKPOINTS,
  variantsForType,
} from "../client/src/lib/ui-variants";
import {
  buildAss,
  keyframeTimeSec,
  parseKeyframes,
  subtitleStyleOf,
  toggleKeyframe,
} from "../client/src/lib/timeline-keyframes";
import { makeElement } from "../client/src/lib/ui-design";
import { CUTOUT_DEFAULTS } from "../client/src/lib/cutout";
import { buildSearchIndex, searchIndexQuery } from "../client/src/lib/search-index";
import { cutoutFromPixels } from "../client/src/lib/cutout";

describe("image decode cache", () => {
  test("LRU evicts oldest past the cap and touch refreshes", () => {
    clearDecodeCache();
    for (let i = 0; i < DECODE_CACHE_CAP + 5; i++) markDecoded(`u${i}`);
    expect(decodeCacheSize()).toBe(DECODE_CACHE_CAP);
    expect(isDecoded("u0")).toBe(false);
    expect(isDecoded(`u${DECODE_CACHE_CAP + 4}`)).toBe(true);
    markDecoded("u10");
    for (let i = 0; i < 10; i++) markDecoded(`v${i}`);
    expect(isDecoded("u10")).toBe(true);
    clearDecodeCache();
    expect(decodeCacheSize()).toBe(0);
  });
});

describe("generation failure classification", () => {
  test("categories carry a next step", () => {
    expect(classifyGenerationFailure("429 rate limit").kind).toBe("rate-limit");
    expect(classifyGenerationFailure("request timeout").kind).toBe("timeout");
    expect(classifyGenerationFailure("Failed to fetch").kind).toBe("network");
    expect(classifyGenerationFailure("blocked by safety policy").retryable).toBe(false);
    expect(classifyGenerationFailure("403 forbidden").kind).toBe("permission");
    expect(classifyGenerationFailure("502 bad gateway").kind).toBe("server");
    const unknown = classifyGenerationFailure("???");
    expect(unknown.kind).toBe("unknown");
    expect(unknown.hint.length).toBeGreaterThan(0);
  });
});

const node = (partial: Partial<SmartAssetNode>): SmartAssetNode => ({
  id: 1, kind: "image", title: "", data: {}, imageBlobKey: null, ...partial,
});

describe("smart assets", () => {
  test("derived tags from kind, keywords and image presence", () => {
    const tags = smartTagsOf(node({
      kind: "shot",
      title: "小鹿夜晚森林特写",
      data: { scene: "户外" },
      imageBlobKey: "k",
    }));
    expect(tags).toContain("镜头");
    expect(tags).toContain("小鹿");
    expect(tags).toContain("夜景");
    expect(tags).toContain("特写");
    expect(tags).toContain("有图");
  });

  test("counts exclude manual tags and singletons", () => {
    const nodes = [
      node({ id: 1, title: "小鹿一" }),
      node({ id: 2, title: "小鹿二" }),
      node({ id: 3, title: "孤品" }),
    ];
    const counts = smartTagCounts(nodes, ["图片"]);
    expect(counts.find((c) => c.tag === "小鹿")?.count).toBe(2);
    expect(counts.some((c) => c.tag === "图片")).toBe(false);
  });

  test("similar ranks shared tags and title overlap, excludes self", () => {
    const target = node({ id: 1, kind: "character", title: "小鹿定稿" });
    const result = similarNodes(target, [
      target,
      node({ id: 2, kind: "character", title: "小鹿表情" }),
      node({ id: 3, kind: "audio", title: "雨声" }),
    ]);
    expect(result[0]?.node.id).toBe(2);
    expect(result.some((r) => r.node.id === 1)).toBe(false);
  });
});

describe("ui variants and breakpoints", () => {
  test("variant presets per type and active detection", () => {
    expect(variantsForType("button").map((v) => v.key)).toContain("btn-primary");
    const el = makeElement({ type: "button" });
    const primary = variantsForType("button")[0];
    expect(primary).toBeDefined();
    const applied = { ...el, ...primary?.patch };
    expect(activeVariantKey(applied)).toBe("btn-primary");
  });

  test("breakpoint overflow counts visible elements past the width", () => {
    expect(UI_BREAKPOINTS.map((b) => b.width)).toEqual([null, 375, 768, 1280]);
    const els = [
      { x: 16, w: 320, hidden: false },
      { x: 16, w: 700, hidden: false },
      { x: 16, w: 900, hidden: true },
    ];
    expect(breakpointOverflow(els, 375)).toBe(1);
    expect(breakpointOverflow(els, 1280)).toBe(0);
  });
});

describe("timeline keyframes and subtitle styles", () => {
  test("parse, toggle and time math", () => {
    expect(parseKeyframes("100,0,50,50,abc,120")).toEqual([0, 50, 100]);
    expect(toggleKeyframe("0,100", 50)).toBe("0,50,100");
    expect(toggleKeyframe("0,50,100", 50)).toBe("0,100");
    expect(keyframeTimeSec(10, 4, 50)).toBe(12);
  });

  test("ASS export carries the chosen style", () => {
    const ass = buildAss(
      [{ start: 0, end: 2.5, text: "你好", speaker: "小鹿" }],
      subtitleStyleOf("yellow"),
    );
    expect(ass).toContain("[V4+ Styles]");
    expect(ass).toContain("&H0000E6FF");
    expect(ass).toContain("Dialogue: 0,0:00:00.00,0:00:02.50");
    expect(ass).toContain("小鹿：你好");
    expect(subtitleStyleOf("nope").key).toBe("classic");
  });
});

describe("core split keeps behaviour", () => {
  test("cutout and search still reachable via core re-export", () => {
    expect(CUTOUT_DEFAULTS.tolerance).toBeDefined();
    const index = buildSearchIndex([
      { id: 1, title: "小鹿", tags: "", kindLabel: "人物", fieldValues: [] },
    ]);
    expect(searchIndexQuery(index, "小鹿", 10)[0]?.id).toBe(1);
    const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
    const result = cutoutFromPixels(px, 2, 1, CUTOUT_DEFAULTS);
    expect(result.width).toBe(2);
  });
});
