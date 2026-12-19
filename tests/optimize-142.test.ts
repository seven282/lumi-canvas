// v1.4.2 round: Lottie playback respects the system
// prefers-reduced-motion setting live, pauses off-screen / in the
// background, and resumes only what was auto-playing — a manual
// pause never auto-resumes. No new entry points: the existing
// play/pause button on the card and in the inspector is the only
// control, both driven by lib/lottie-playback.ts via
// hooks/useLottiePlayback.ts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  initialLottiePlayback,
  lottieIsPlaying,
  lottiePauseReason,
  reduceLottiePlayback,
  type LottiePlaybackState,
} from "../client/src/lib/lottie-playback";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const run = (
  state: LottiePlaybackState,
  ...events: Parameters<typeof reduceLottiePlayback>[1][]
) => events.reduce(reduceLottiePlayback, state);

describe("Lottie 播放策略：自动播放与减少动态", () => {
  test("默认自动播放；系统减少动态时停在静态帧", () => {
    expect(lottieIsPlaying(initialLottiePlayback(false))).toBe(true);
    const reduced = initialLottiePlayback(true);
    expect(lottieIsPlaying(reduced)).toBe(false);
    expect(lottiePauseReason(reduced)).toBe("reduced-motion");
  });

  test("减少动态下手动点播放仍可播放，再点暂停", () => {
    const played = run(initialLottiePlayback(true), { type: "toggle" });
    expect(lottieIsPlaying(played)).toBe(true);
    const paused = run(played, { type: "toggle" });
    expect(lottieIsPlaying(paused)).toBe(false);
    expect(lottiePauseReason(paused)).toBe("manual");
  });

  test("系统设置实时响应：开启减少动态停、关闭恢复自动播放", () => {
    const on = run(initialLottiePlayback(false), {
      type: "reduced-motion",
      value: true,
    });
    expect(lottieIsPlaying(on)).toBe(false);
    const off = run(on, { type: "reduced-motion", value: false });
    expect(lottieIsPlaying(off)).toBe(true);
    expect(lottiePauseReason(off)).toBeNull();
  });

  test("手动播放后开启减少动态也停，关闭后恢复", () => {
    const manual = run(initialLottiePlayback(true), { type: "toggle" });
    const stopped = run(manual, { type: "reduced-motion", value: true });
    // Already reduced: no change, manual play keeps playing.
    expect(stopped).toBe(manual);
    const toggledOff = run(manual, { type: "reduced-motion", value: false });
    expect(lottieIsPlaying(toggledOff)).toBe(true);
    const toggledOn = run(toggledOff, {
      type: "reduced-motion",
      value: true,
    });
    expect(lottieIsPlaying(toggledOn)).toBe(false);
    const backOff = run(toggledOn, { type: "reduced-motion", value: false });
    expect(lottieIsPlaying(backOff)).toBe(true);
  });

  test("手动暂停不被减少动态开关恢复", () => {
    const paused = run(initialLottiePlayback(false), { type: "toggle" });
    const cycled = run(
      paused,
      { type: "reduced-motion", value: true },
      { type: "reduced-motion", value: false },
    );
    expect(lottieIsPlaying(cycled)).toBe(false);
    expect(lottiePauseReason(cycled)).toBe("manual");
  });
});

describe("Lottie 播放策略：离屏与后台暂停/恢复", () => {
  test("滚出可视区暂停，回来恢复自动播放", () => {
    const off = run(initialLottiePlayback(false), {
      type: "in-view",
      value: false,
    });
    expect(lottieIsPlaying(off)).toBe(false);
    expect(lottiePauseReason(off)).toBe("offscreen");
    const back = run(off, { type: "in-view", value: true });
    expect(lottieIsPlaying(back)).toBe(true);
  });

  test("切到后台暂停，回前台恢复；初始后台不自动播放", () => {
    expect(lottieIsPlaying(initialLottiePlayback(false, false))).toBe(false);
    const hidden = run(initialLottiePlayback(false), {
      type: "page-visible",
      value: false,
    });
    expect(lottiePauseReason(hidden)).toBe("hidden");
    const shown = run(hidden, { type: "page-visible", value: true });
    expect(lottieIsPlaying(shown)).toBe(true);
  });

  test("手动暂停后离屏/后台往返都不自动恢复", () => {
    const paused = run(initialLottiePlayback(false), { type: "toggle" });
    const cycled = run(
      paused,
      { type: "in-view", value: false },
      { type: "page-visible", value: false },
      { type: "page-visible", value: true },
      { type: "in-view", value: true },
    );
    expect(lottieIsPlaying(cycled)).toBe(false);
    expect(lottiePauseReason(cycled)).toBe("manual");
  });

  test("手动播放（减少动态下）离屏暂停、回来继续播", () => {
    const manual = run(initialLottiePlayback(true), { type: "toggle" });
    const off = run(manual, { type: "in-view", value: false });
    expect(lottieIsPlaying(off)).toBe(false);
    const back = run(off, { type: "in-view", value: true });
    expect(lottieIsPlaying(back)).toBe(true);
  });

  test("离屏与后台叠加：两个条件都恢复才继续", () => {
    const both = run(
      initialLottiePlayback(false),
      { type: "in-view", value: false },
      { type: "page-visible", value: false },
    );
    const oneBack = run(both, { type: "page-visible", value: true });
    expect(lottieIsPlaying(oneBack)).toBe(false);
    const allBack = run(oneBack, { type: "in-view", value: true });
    expect(lottieIsPlaying(allBack)).toBe(true);
  });

  test("无变化事件返回同一状态（不触发多余渲染）", () => {
    const state = initialLottiePlayback(false);
    expect(run(state, { type: "in-view", value: true })).toBe(state);
    expect(run(state, { type: "page-visible", value: true })).toBe(state);
    expect(run(state, { type: "reduced-motion", value: false })).toBe(state);
  });
});

describe("Lottie 播放策略：接线（不新增入口）", () => {
  test("hook 监听减少动态/可见性/IntersectionObserver 并清理", () => {
    const hook = read("client/src/hooks/useLottiePlayback.ts");
    expect(hook).toContain("prefers-reduced-motion: reduce");
    expect(hook).toContain("visibilitychange");
    expect(hook).toContain("IntersectionObserver");
    expect(hook).toContain("observer.disconnect()");
    expect(hook).toContain("removeEventListener");
  });

  test("卡片与属性面板共用同一 hook 与原有播放按钮", () => {
    const card = read("client/src/components/canvas/cards/LottieCardBody.tsx");
    const panel = read("client/src/components/panels/AnimLottieSections.tsx");
    expect(card).toContain("useLottiePlayback");
    expect(panel).toContain("useLottiePlayback");
    // The old one-shot reduced-motion reads are gone from both.
    expect(card).not.toContain("matchMedia");
    expect(panel).not.toContain("matchMedia");
    const nodeCard = read("client/src/components/canvas/NodeCard.tsx");
    expect(nodeCard).not.toContain("lottiePlaying");
  });

  test("加载期间的暂停不被 autoplay 覆盖，往返循环尊重暂停", () => {
    const panel = read("client/src/components/panels/AnimLottieSections.tsx");
    expect(panel).toContain("autoplay: playingRef.current");
    expect(panel).toContain("if (!playingRef.current) anim.pause()");
    expect(panel).toContain("if (playingRef.current) anim.play()");
  });
});

import {
  GRID_PRESETS,
  VIEW_PRESETS,
  cleanReversePrompt,
  gridTiles,
  splitLayerPixels,
  tileCardPositions,
} from "../client/src/lib/image-refine";

describe("图片精修：宫格切分", () => {
  test("九宫格切分矩形行优先、覆盖全图不重叠", () => {
    const tiles = gridTiles(900, 600, 3, 3);
    expect(tiles.length).toBe(9);
    expect(tiles[0]).toEqual({ row: 0, col: 0, x: 0, y: 0, w: 300, h: 200 });
    expect(tiles[4]).toEqual({ row: 1, col: 1, x: 300, y: 200, w: 300, h: 200 });
    expect(tiles[8]).toEqual({ row: 2, col: 2, x: 600, y: 400, w: 300, h: 200 });
  });

  test("边距裁剪去掉格线，规格钳制不越界", () => {
    const [tile] = gridTiles(1000, 1000, 2, 2, 2);
    expect(tile).toEqual({ row: 0, col: 0, x: 10, y: 10, w: 480, h: 480 });
    expect(gridTiles(100, 100, 99, 0).length).toBe(6);
    for (const t of gridTiles(333, 222, 3, 3, 4)) {
      expect(t.x + t.w).toBeLessThanOrEqual(333);
      expect(t.y + t.h).toBeLessThanOrEqual(222);
      expect(t.w).toBeGreaterThanOrEqual(1);
    }
    expect(GRID_PRESETS.map((g) => g.key)).toContain("3x3");
  });

  test("切分卡按原位排在原图右侧", () => {
    const pos = tileCardPositions({ x: 0, y: 10, w: 264 }, 3, 4);
    expect(pos[0]).toEqual({ x: 328, y: 10 });
    expect(pos[3]).toEqual({ x: 328, y: 368 });
  });
});

describe("图片精修：三视图预设与拆图层", () => {
  test("预设角度键都是多角度生成的合法键", () => {
    const valid = new Set(["front", "side", "back", "top", "expressions"]);
    for (const preset of VIEW_PRESETS) {
      for (const key of preset.angleKeys) expect(valid.has(key)).toBe(true);
    }
    expect(VIEW_PRESETS[0]?.angleKeys).toEqual(["front", "side", "back"]);
  });

  test("拆图层：主体带透明、背景主体处补底色、两层可还原", () => {
    // 2 pixels: subject pixel (alpha 1) + background pixel (alpha 0)
    const rgba = new Uint8ClampedArray([200, 30, 30, 255, 250, 250, 250, 255]);
    const alpha = new Float32Array([1, 0]);
    const { subject, background } = splitLayerPixels(rgba, alpha, [250, 250, 250]);
    expect([...subject]).toEqual([200, 30, 30, 255, 250, 250, 250, 0]);
    expect([...background]).toEqual([250, 250, 250, 255, 250, 250, 250, 255]);
    // Input untouched.
    expect([...rgba]).toEqual([200, 30, 30, 255, 250, 250, 250, 255]);
  });

  test("拆图层半透明边缘按 alpha 羽化混合", () => {
    const rgba = new Uint8ClampedArray([0, 0, 0, 255]);
    const { subject, background } = splitLayerPixels(
      rgba,
      new Float32Array([0.5]),
      [255, 255, 255],
    );
    expect(subject[3]).toBe(128);
    expect(background[0]).toBe(128);
  });
});

describe("图片精修：提示词反推", () => {
  test("结果清洗：空白折叠、标签去重封顶", () => {
    const cleaned = cleanReversePrompt({
      promptEn: "  a   deer,\n plush  ",
      promptZh: " 一只小鹿 ",
      negative: " blurry,  text ",
      styleTags: ["治愈系", "治愈系", "", " 皮克斯3D ", "a", "b", "c", "d", "e", "f", "g"],
    });
    expect(cleaned.promptEn).toBe("a deer, plush");
    expect(cleaned.promptZh).toBe("一只小鹿");
    expect(cleaned.negative).toBe("blurry, text");
    expect(cleaned.styleTags.length).toBe(8);
    expect(cleaned.styleTags[0]).toBe("治愈系");
  });

  test("服务端动作带视觉推理与限流，入口只有一个", () => {
    const ai = read("server/src/actions/ai.ts");
    expect(ai).toContain("reversePrompt");
    expect(ai).toContain('enforceRateLimit(ctx, "ai", "reversePrompt"');
    const menu = read("client/src/components/canvas/cards/MoreCardMenu.tsx");
    expect(menu.match(/图片精修/g)?.length).toBeGreaterThanOrEqual(1);
    expect(menu).toContain("onRefineImage");
    const dialog = read("client/src/components/panels/ImageRefineDialog.tsx");
    for (const label of ["提示词反推", "宫格切分", "三视图预设", "拆图层"]) {
      expect(dialog).toContain(label);
    }
    // Three-view presets reuse multi-angle generation, no second path.
    expect(dialog).toContain("onRunViews");
    const generate = read("client/src/components/panels/GenerateDialogs.tsx");
    expect(generate).toContain("VIEW_PRESETS");
  });
});
