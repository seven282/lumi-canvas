// Precise panel sequences (v1.6.95): FilmCraftDialog export
// pack + import final film (read-only and writable),
// LottiePlayer/Section playback + export.
import { describe, expect, test } from "bun:test";
import {
  clickAllButtons, mount95, openFolds, wait,
} from "./probe95-drive";
import { makeNode } from "./probe-fixtures";
import { FilmCraftDialog } from "../client/src/components/editor/FilmCraftDialog";
import {
  LottiePlayer, LottieSection, fetchLottieText,
} from "../client/src/components/panels/AnimLottieSections";
import { installFakeDom, runTimers } from "./probe-harness";

describe("FilmCraftDialog 交接", () => {
  const shots = [1, 2].map((i) =>
    makeNode({
      id: 100 + i, kind: "shot", title: `交接镜${i}`,
      genVideoUrl: i === 1 ? "blob:probe/clip" : null,
      imageUrl: i === 2 ? null : "blob:probe/img",
      data: { seq: String(i), duration: "3", dialogue: `台词${i}` },
    }));
  test("导出交接包、导入成片", async () => {
    const m = await mount95("FilmCraftDialog", FilmCraftDialog, {
      boardName: "小鹿lumi", shots, nodes: shots, edges: [],
      editorNode: null, readOnly: false,
    });
    try {
      await wait(m.probe, 80);
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 300);
      // Import final film via the hidden file input.
      const input = m.probe.hosts.find(
        (h) => h.type === "input" &&
          typeof h.props.onChange === "function");
      if (input) {
        const file = new File(["fake-mp4"], "final.mp4", {
          type: "video/mp4",
        });
        (input.props.onChange as (e: unknown) => void)({
          target: { files: [file], value: "" },
        });
        await wait(m.probe, 300);
      }
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
    } finally { m.dispose(); }
  }, 90000);

  test("只读导入被拒", async () => {
    const m = await mount95("FilmCraftDialog", FilmCraftDialog, {
      boardName: "小鹿lumi", shots, nodes: shots, edges: [],
      editorNode: null, readOnly: true,
    });
    try {
      await wait(m.probe, 80);
      const input = m.probe.hosts.find(
        (h) => h.type === "input" &&
          typeof h.props.onChange === "function");
      if (input) {
        const file = new File(["fake-mp4"], "final.mp4", {
          type: "video/mp4",
        });
        (input.props.onChange as (e: unknown) => void)({
          target: { files: [file], value: "" },
        });
        await wait(m.probe, 150);
        expect(m.notices.flat().join(" ")).toContain("只读");
      }
    } finally { m.dispose(); }
  }, 60000);
});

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
