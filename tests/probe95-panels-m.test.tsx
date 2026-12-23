// Precise panel sequences: LottiePlayer/Section playback
// + export. (FilmCraft handoff removed in v1.7.0.)
import { describe, expect, test } from "bun:test";
import {
  clickAllButtons, mount95, openFolds, wait,
} from "./probe95-drive";
import { makeNode } from "./probe-fixtures";
import {
  LottiePlayer, LottieSection, fetchLottieText,
} from "../client/src/components/panels/AnimLottieSections";
import { installFakeDom, runTimers } from "./probe-harness";

describe("Lottie 播放与导出", () => {
  test("fetchLottieText 缓存、LottieSection 导出", async () => {
    const restore = installFakeDom();
    try {
      const a = await fetchLottieText("blob:probe/lottie.json");
      const b = await fetchLottieText("blob:probe/lottie.json");
      expect(a).toBe(b);
      for (let i = 0; i < 10; i++) {
        await fetchLottieText(`blob:probe/lottie-${i}.json`);
      }
    } finally {
      runTimers();
      restore();
    }
    const node = makeNode({
      kind: "lottie", title: "小鹿动画",
      imageUrl: "blob:probe/lottie.json",
      data: { lottieW: "200", lottieH: "200" },
    });
    const m = await mount95("LottieSection", LottieSection, {
      node, title: node.title, data: node.data,
    });
    try {
      await wait(m.probe, 150);
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 250);
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
    } finally { m.dispose(); }
  }, 90000);

  test("LottiePlayer 播放/暂停", async () => {
    const m = await mount95("LottiePlayer", LottiePlayer, {
      url: "blob:probe/lottie.json",
      settings: { loop: true, speed: 1 },
      playing: true,
    });
    try {
      await wait(m.probe, 300);
      m.probe.render();
      await wait(m.probe, 100);
    } finally { m.dispose(); }
  }, 60000);
});
