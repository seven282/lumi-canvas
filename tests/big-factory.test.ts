// Big-factory round: align/distribute, edge-scroll easing, version
// diff, duplicate merge, queue ETA, performance assessment, UI
// component states + prototype links.
import { describe, expect, test } from "bun:test";
import { alignCards, edgeScrollSpeed, smoothVelocity } from "../client/src/lib/layout-smart";
import { diffBoardStates, duplicateKeeperScore, formatDurationMs, mergeDuplicateData, perfAssessment, queueEtaMs, stableDataHash, type BoardDiffNode } from "../client/src/lib/reliability";
import { addStateVariants, defaultDesign, makeElement, prototypeTargets } from "../client/src/lib/ui-design";
import { parseDesign, serializeDesign } from "../client/src/lib/ui-design-io";
import { exportHtml, exportReact } from "../client/src/lib/ui-design-export";

const cards = [
  { id: 1, x: 0, y: 10, w: 100, h: 50 },
  { id: 2, x: 300, y: 80, w: 200, h: 50 },
  { id: 3, x: 700, y: 40, w: 100, h: 100 },
];

describe("align / distribute", () => {
  test("six-way alignment", () => {
    expect(alignCards(cards, "left").map((u) => u.x)).toEqual([0, 0, 0]);
    expect(alignCards(cards, "right").map((u) => u.x)).toEqual([700, 600, 700]);
    expect(alignCards(cards, "center-x").map((u) => u.x)).toEqual([350, 300, 350]);
    expect(alignCards(cards, "top").map((u) => u.y)).toEqual([10, 10, 10]);
    expect(alignCards(cards, "bottom").map((u) => u.y)).toEqual([90, 90, 40]);
    expect(alignCards(cards, "middle-y").map((u) => u.y)).toEqual([50, 50, 25]);
  });
  test("distribute equalises gaps, keeps span; needs 3", () => {
    const out = alignCards(cards, "distribute-x");
    // span 0..800, widths 400, gap 200 each
    expect(out.map((u) => u.x)).toEqual([0, 300, 700]);
    const uneven = alignCards(
      [
        { id: 1, x: 0, y: 0, w: 100, h: 10 },
        { id: 2, x: 130, y: 0, w: 100, h: 10 },
        { id: 3, x: 500, y: 0, w: 100, h: 10 },
      ],
      "distribute-x",
    );
    expect(uneven.map((u) => u.x)).toEqual([0, 250, 500]);
    expect(alignCards(cards.slice(0, 2), "distribute-y")).toEqual([
      { id: 1, x: 0, y: 10 },
      { id: 2, x: 300, y: 80 },
    ]);
  });
  test("fixed-gap row/column packs in order and aligns cross axis", () => {
    expect(alignCards(cards, "row-gap", 24)).toEqual([
      { id: 1, x: 0, y: 10 },
      { id: 2, x: 124, y: 10 },
      { id: 3, x: 348, y: 10 },
    ]);
    const col = alignCards(cards, "column-gap", 20);
    expect(col).toEqual([
      { id: 1, x: 0, y: 10 },
      { id: 3, x: 0, y: 80 },
      { id: 2, x: 0, y: 200 },
    ]);
  });
});

describe("edge auto-scroll easing", () => {
  test("speed eases in quadratically and caps", () => {
    expect(edgeScrollSpeed(0, 52)).toBe(0);
    expect(edgeScrollSpeed(13, 52)).toBeCloseTo(1);
    expect(edgeScrollSpeed(26, 52)).toBeCloseTo(4);
    expect(edgeScrollSpeed(52, 52)).toBe(16);
    expect(edgeScrollSpeed(200, 52)).toBe(16);
  });
  test("velocity smoothing glides toward target", () => {
    const v1 = smoothVelocity(0, 16, 16);
    expect(v1).toBeGreaterThan(0);
    expect(v1).toBeLessThan(16);
    expect(smoothVelocity(16, 0, 500)).toBeLessThan(0.1);
  });
});

const node = (p: Partial<BoardDiffNode> & { id: number }): BoardDiffNode => ({
  title: `卡${p.id}`, kind: "image", x: 0, y: 0, w: 100, h: 100,
  hash: "a", imageBlobKey: null, ...p,
});

describe("version diff + stable hash", () => {
  test("hash is key-order independent and content sensitive", () => {
    expect(stableDataHash({ a: "1", b: "2" })).toBe(stableDataHash({ b: "2", a: "1" }));
    expect(stableDataHash({ a: "1" })).not.toBe(stableDataHash({ a: "2" }));
  });
  test("added/removed/changed/moved/unchanged", () => {
    const a = [node({ id: 1 }), node({ id: 2 }), node({ id: 3 }), node({ id: 4 }), node({ id: 5 })];
    const b = [
      node({ id: 1 }),
      node({ id: 2, hash: "b" }),
      node({ id: 3, x: 50 }),
      node({ id: 5, title: "改名" }),
      node({ id: 6 }),
    ];
    const d = diffBoardStates(a, b);
    expect(d.added.map((n) => n.id)).toEqual([6]);
    expect(d.removed.map((n) => n.id)).toEqual([4]);
    expect(d.changed.map((c) => c.after.id).sort()).toEqual([2, 5]);
    expect(d.moved.map((c) => c.after.id)).toEqual([3]);
    expect(d.unchanged).toBe(1);
  });
});

describe("duplicate merge", () => {
  test("tags union, blanks filled, keeper wins, flags kept", () => {
    const merged = mergeDuplicateData(
      { tags: "定稿", prompt: "keeper prompt", caption: "" },
      [
        { tags: "表情包 定稿", prompt: "other", caption: "说明", favorite: "1" },
        { tags: "新标签", style: "水彩" },
      ],
    );
    expect(merged.prompt).toBe("keeper prompt");
    expect(merged.caption).toBe("说明");
    expect(merged.style).toBe("水彩");
    expect(merged.favorite).toBe("1");
    expect(merged.tags.split(" ").sort()).toEqual(["定稿", "新标签", "表情包"].sort());
  });
  test("keeper score prefers information-rich copy", () => {
    const rich = duplicateKeeperScore({ title: "小鹿定稿", data: { tags: "a b", prompt: "x", favorite: "1" }, edgeCount: 2 });
    const bare = duplicateKeeperScore({ title: "参考图", data: {} });
    expect(rich).toBeGreaterThan(bare);
  });
});

describe("queue ETA + performance", () => {
  test("eta only after first item finishes", () => {
    expect(queueEtaMs(0, 4, 1000)).toBeNull();
    expect(queueEtaMs(2, 4, 20000)).toBe(20000);
    expect(queueEtaMs(4, 4, 20000)).toBeNull();
    expect(formatDurationMs(45000)).toBe("约 45 秒");
    expect(formatDurationMs(125000)).toBe("约 2 分 5 秒");
  });
  test("perf levels from real signals only", () => {
    const base = { nodeCount: 20, imageCount: 10, visibleCount: 20, heapUsedMb: null, heapLimitMb: null, deviceMemoryGb: null };
    expect(perfAssessment(base).level).toBe("ok");
    expect(perfAssessment({ ...base, nodeCount: 150 }).level).toBe("warn");
    const high = perfAssessment({ ...base, nodeCount: 300, imageCount: 150, heapUsedMb: 900, heapLimitMb: 1000 });
    expect(high.level).toBe("high");
    expect(high.reasons.length).toBeGreaterThanOrEqual(3);
    expect(high.suggestions.join("")).toContain("流畅模式");
  });
});

describe("UI component states + prototype links", () => {
  test("state/link round-trip and sanitise", () => {
    const design = defaultDesign("phone", "ios-light");
    const btn = design.elements.find((e) => e.type === "button");
    if (!btn) throw new Error("no button");
    btn.state = "disabled";
    btn.linkNodeId = 42;
    const parsed = parseDesign(serializeDesign(design));
    const again = parsed.elements.find((e) => e.id === btn.id);
    expect(again?.state).toBe("disabled");
    expect(again?.linkNodeId).toBe(42);
    expect(prototypeTargets(parsed)).toEqual([42]);
    const crafted = parseDesign(JSON.stringify({
      elements: [{ type: "button", state: "hacked", linkNodeId: -5 }],
    }));
    expect(crafted.elements[0]?.state).toBe("default");
    expect(crafted.elements[0]?.linkNodeId).toBe(0);
  });
  test("state variants row: default/pressed/disabled specimens", () => {
    const design = defaultDesign("phone", "ios-light");
    const btn = design.elements.find((e) => e.type === "button");
    if (!btn) throw new Error("no button");
    const out = addStateVariants(design, btn.id);
    const copies = out.elements.slice(-3);
    expect(copies.map((c) => c.state)).toEqual(["default", "pressed", "disabled"]);
    expect(copies.every((c) => c.linkNodeId === 0)).toBe(true);
    expect(copies[0]?.y).toBe(copies[1]?.y);
    expect((copies[1]?.x ?? 0)).toBeGreaterThan(copies[0]?.x ?? 0);
  });
  test("export carries data-state, disabled and prototype target", () => {
    const design = defaultDesign("phone", "ios-light");
    design.elements = [
      makeElement({ type: "button", name: "主按钮", text: "开始", state: "disabled", linkNodeId: 7 }),
      makeElement({ type: "button", name: "次按钮", text: "取消", state: "pressed", y: 200 }),
    ];
    const html = exportHtml(design);
    expect(html).toContain('data-state="disabled"');
    expect(html).toContain('data-prototype-target="7"');
    expect(html).toContain("disabled");
    expect(html).toContain('aria-pressed="true"');
    const react = exportReact(design);
    expect(react).toContain('data-state="pressed"');
    expect(react).toContain("data-prototype-target={7}");
  });
});
