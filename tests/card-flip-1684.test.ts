// v1.6.84 card flip （水平 / 垂直翻转）: single card toggles its
// picture/shape mirror in data.flipH/flipV; multi mirrors
// positions around the selection centre, text cards only travel;
// locked / read-only / frame guards; old data defaults unflipped.
import { describe, expect, test } from "bun:test";
import {
  canFlipKind,
  drawFlippedImage,
  flipClassName,
  flipKeyAxis,
  flipStateOf,
  flippedCanvas,
  isFlipLocked,
  mirrorBBox,
  planFlip,
  type FlipCard,
} from "../client/src/lib/card-flip";

const card = (over: Partial<FlipCard> & { id: number }): FlipCard => ({
  kind: "image",
  x: 0,
  y: 0,
  w: 100,
  h: 80,
  data: {},
  ...over,
});

describe("flip state / kinds / locks", () => {
  test("旧数据无字段默认未翻转", () => {
    expect(flipStateOf({})).toEqual({ h: false, v: false });
    expect(flipStateOf({ flipH: "1" })).toEqual({ h: true, v: false });
    expect(flipStateOf({ flipH: "", flipV: "1" })).toEqual({ h: false, v: true });
    expect(flipClassName({})).toBe("");
    expect(flipClassName({ flipH: "1" })).toBe("flip-h");
    expect(flipClassName({ flipV: "1" })).toBe("flip-v");
    expect(flipClassName({ flipH: "1", flipV: "1" })).toBe("flip-hv");
  });

  test("canFlip: 图片类与形状可翻，文字/镜头/画框不可", () => {
    for (const k of ["image", "character", "subject", "ipadapter", "instantid", "shape"] as const) {
      expect(canFlipKind(k)).toBe(true);
    }
    for (const k of ["text", "shot", "frame", "prompt", "note", "audio", "ui", "lottie", "comment"] as const) {
      expect(canFlipKind(k)).toBe(false);
    }
  });

  test("锁定判定：卡片锁与人物/主体参考锁都挡", () => {
    expect(isFlipLocked({ kind: "image", data: { layerLocked: "1" } })).toBe(true);
    expect(isFlipLocked({ kind: "character", data: { locked: "1" } })).toBe(true);
    expect(isFlipLocked({ kind: "subject", data: { locked: "1" } })).toBe(true);
    expect(isFlipLocked({ kind: "image", data: { locked: "1" } })).toBe(false);
    expect(isFlipLocked({ kind: "image", data: {} })).toBe(false);
  });
});

describe("planFlip 单选", () => {
  test("只切换自身翻转状态，不移动位置，其余 data 保留", () => {
    const plan = planFlip([card({ id: 1, x: 50, y: 60, data: { prompt: "a" } })], "h");
    expect(plan.blocked).toBeNull();
    expect(plan.flipped).toBe(1);
    expect(plan.moved).toBe(0);
    expect(plan.updates).toEqual([{ id: 1, data: { prompt: "a", flipH: "1" } }]);
  });

  test("再翻一次切回；垂直翻转写 flipV 不动 flipH", () => {
    const plan = planFlip([card({ id: 1, data: { flipH: "1" } })], "v");
    expect(plan.updates[0]?.data).toEqual({ flipH: "1", flipV: "1" });
    const back = planFlip([card({ id: 1, data: { flipH: "1" } })], "h");
    expect(back.updates[0]?.data).toEqual({ flipH: "" });
  });

  test("形状卡可翻；文字卡单选不可翻", () => {
    expect(planFlip([card({ id: 1, kind: "shape" })], "h").flipped).toBe(1);
    const text = planFlip([card({ id: 2, kind: "text", data: { text: "hi" } })], "h");
    expect(text.blocked).toBe("not-flippable");
    expect(text.updates).toEqual([]);
  });

  test("锁定 / 只读 / 空选区守卫：无更新", () => {
    expect(planFlip([card({ id: 1, data: { layerLocked: "1" } })], "h").blocked).toBe("locked");
    expect(planFlip([card({ id: 1, kind: "character", data: { locked: "1" } })], "v").blocked).toBe("locked");
    expect(planFlip([card({ id: 1 })], "h", true).blocked).toBe("readonly");
    expect(planFlip([], "h").blocked).toBe("empty");
    expect(planFlip([card({ id: 1 })], "h", true).updates).toEqual([]);
  });
});

describe("planFlip 多选", () => {
  test("水平翻转：绕选区中心镜像位置，可翻卡切换状态", () => {
    // bbox x 0..400, centre 200. Card1 x0 w100 -> 300; card2 x300 w100 -> 0.
    const plan = planFlip(
      [card({ id: 1, x: 0 }), card({ id: 2, x: 300, kind: "shape" })],
      "h",
    );
    expect(plan.blocked).toBeNull();
    expect(plan.moved).toBe(2);
    expect(plan.flipped).toBe(2);
    expect(plan.updates).toEqual([
      { id: 1, x: 300, data: { flipH: "1" } },
      { id: 2, x: 0, data: { flipH: "1" } },
    ]);
  });

  test("垂直翻转：只镜像 y，x 不动", () => {
    // bbox y 0..280, centre 140. Card1 y0 h80 -> 200; card2 y200 h80 -> 0.
    const plan = planFlip(
      [card({ id: 1, y: 0 }), card({ id: 2, x: 500, y: 200 })],
      "v",
    );
    expect(plan.updates).toEqual([
      { id: 1, y: 200, data: { flipV: "1" } },
      { id: 2, y: 0, data: { flipV: "1" } },
    ]);
  });

  test("文字卡只随选区镜像位置，内容与 data 不镜像", () => {
    const plan = planFlip(
      [
        card({ id: 1, x: 0 }),
        card({ id: 2, kind: "text", x: 300, data: { text: "不要镜像我" } }),
      ],
      "h",
    );
    const text = plan.updates.find((u) => u.id === 2);
    expect(text).toEqual({ id: 2, x: 0 });
    expect(text?.data).toBeUndefined();
    expect(plan.flipped).toBe(1);
  });

  test("居中卡位置不变但仍切换翻转；两次翻转回到原位原状态", () => {
    const cards = [
      card({ id: 1, x: 0 }),
      card({ id: 2, x: 150 }),
      card({ id: 3, x: 300 }),
    ];
    const once = planFlip(cards, "h");
    expect(once.updates.find((u) => u.id === 2)).toEqual({ id: 2, data: { flipH: "1" } });
    const moved = cards.map((c) => {
      const u = once.updates.find((x) => x.id === c.id);
      return { ...c, x: u?.x ?? c.x, data: u?.data ?? c.data };
    });
    const twice = planFlip(moved, "h");
    const restored = moved.map((c) => {
      const u = twice.updates.find((x) => x.id === c.id);
      return { x: u?.x ?? c.x, flipH: (u?.data ?? c.data).flipH ?? "" };
    });
    expect(restored).toEqual([
      { x: 0, flipH: "" },
      { x: 150, flipH: "" },
      { x: 300, flipH: "" },
    ]);
  });

  test("锁定卡不参与镜像也不进参考包围盒，计数提示", () => {
    const plan = planFlip(
      [
        card({ id: 1, x: 0 }),
        card({ id: 2, x: 300 }),
        card({ id: 3, x: 5000, data: { layerLocked: "1" } }),
      ],
      "h",
    );
    expect(plan.skippedLocked).toBe(1);
    expect(plan.updates.map((u) => u.id)).toEqual([1, 2]);
    expect(plan.updates[0]?.x).toBe(300);
  });

  test("画框不参与；全锁定 / 只读多选无更新", () => {
    const withFrame = planFlip(
      [card({ id: 1, x: 0 }), card({ id: 2, x: 300 }), card({ id: 3, kind: "frame", x: -100, w: 600 })],
      "h",
    );
    expect(withFrame.updates.map((u) => u.id)).toEqual([1, 2]);
    const allLocked = planFlip(
      [card({ id: 1, data: { layerLocked: "1" } }), card({ id: 2, data: { layerLocked: "1" } })],
      "h",
    );
    expect(allLocked.blocked).toBe("locked");
    expect(allLocked.updates).toEqual([]);
    expect(planFlip([card({ id: 1 }), card({ id: 2, x: 300 })], "h", true).blocked).toBe("readonly");
  });

  test("一张可动 + 一张锁定：绕自身中心只切换翻转", () => {
    const plan = planFlip(
      [card({ id: 1, x: 10 }), card({ id: 2, x: 900, data: { layerLocked: "1" } })],
      "h",
    );
    expect(plan.updates).toEqual([{ id: 1, data: { flipH: "1" } }]);
    expect(plan.skippedLocked).toBe(1);
  });
});

describe("flipKeyAxis", () => {
  const base = { shiftKey: true, ctrlKey: false, metaKey: false, altKey: false };
  test("Shift+H / Shift+V 命中，plain H/V 留给工具键", () => {
    expect(flipKeyAxis({ ...base, code: "KeyH" })).toBe("h");
    expect(flipKeyAxis({ ...base, code: "KeyV" })).toBe("v");
    expect(flipKeyAxis({ ...base, shiftKey: false, code: "KeyH" })).toBeNull();
    expect(flipKeyAxis({ ...base, shiftKey: false, code: "KeyV" })).toBeNull();
  });
  test("其它修饰键 / 输入法组合不触发", () => {
    expect(flipKeyAxis({ ...base, ctrlKey: true, code: "KeyH" })).toBeNull();
    expect(flipKeyAxis({ ...base, metaKey: true, code: "KeyH" })).toBeNull();
    expect(flipKeyAxis({ ...base, altKey: true, code: "KeyV" })).toBeNull();
    expect(flipKeyAxis({ ...base, code: "KeyH", isComposing: true })).toBeNull();
    expect(flipKeyAxis({ ...base, code: "KeyX" })).toBeNull();
  });
});

describe("export drawing helpers", () => {
  test("drawFlippedImage: 未翻转直绘，翻转走中心 scale", () => {
    const calls: unknown[][] = [];
    const ctx = {
      save: () => calls.push(["save"]),
      restore: () => calls.push(["restore"]),
      translate: (x: number, y: number) => calls.push(["translate", x, y]),
      scale: (x: number, y: number) => calls.push(["scale", x, y]),
      drawImage: (...a: unknown[]) => calls.push(["draw", ...a]),
    } as unknown as CanvasRenderingContext2D;
    const src = {} as CanvasImageSource;
    drawFlippedImage(ctx, src, 10, 20, 100, 80, { h: false, v: false });
    expect(calls).toEqual([["draw", src, 10, 20, 100, 80]]);
    calls.length = 0;
    drawFlippedImage(ctx, src, 10, 20, 100, 80, { h: true, v: true });
    expect(calls).toEqual([
      ["save"],
      ["translate", 60, 60],
      ["scale", -1, -1],
      ["draw", src, -50, -40, 100, 80],
      ["restore"],
    ]);
  });

  test("flippedCanvas 未翻转原样返回；mirrorBBox 镜像裁剪框", () => {
    const canvas = { width: 200, height: 100 } as HTMLCanvasElement;
    expect(flippedCanvas(canvas, { h: false, v: false })).toBe(canvas);
    expect(mirrorBBox({ x: 10, y: 5, w: 50, h: 40 }, 200, 100, { h: true, v: false }))
      .toEqual({ x: 140, y: 5, w: 50, h: 40 });
    expect(mirrorBBox({ x: 10, y: 5, w: 50, h: 40 }, 200, 100, { h: false, v: true }))
      .toEqual({ x: 10, y: 55, w: 50, h: 40 });
    expect(mirrorBBox({ x: 10, y: 5, w: 50, h: 40 }, 200, 100, { h: false, v: false }))
      .toEqual({ x: 10, y: 5, w: 50, h: 40 });
  });
});
