// v1.4.5 round (researched plan batch 3, video): multi-keyframe
// shot notes, text-to-film script splitting, smart subtitle
// alignment (cue splitting + one-tap duration alignment).
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { subtitleCuesOf } from "../client/src/lib/timeline-keyframes";
import { formatModelPrompt, shotPartsOf } from "../client/src/lib/video";
import { keyframePromptLine, parseKeyframeNotes } from "../client/src/lib/video-batch";
import { splitDialogueCues } from "../client/src/lib/subtitle-align";

describe("多关键帧镜头：描述与提示词", () => {

  test("关键帧行进各模型提示词，没设关键帧不出现", () => {
    const data = {
      scene: "木屋门口",
      action: "小鹿推门回头",
      keyframes: "0,50,100",
      keyframeNotes: '{"0":"门关着","50":"探出头","100":"停稳"}',
      keyframeEasing: "ease-out",
    };
    expect(keyframePromptLine(data)).toBe(
      "多关键帧（缓出）：0% 起始：门关着；50%：探出头；100% 收束：停稳",
    );
    expect(keyframePromptLine({})).toBe("");
    expect(parseKeyframeNotes(data.keyframeNotes)).toEqual({ 0: "门关着", 50: "探出头", 100: "停稳" });
    expect(parseKeyframeNotes("junk")).toEqual({});
    const parts = shotPartsOf(data, []);
    for (const model of ["", "kling", "jimeng", "veo", "luma"]) {
      expect(formatModelPrompt(model, parts)).toContain("多关键帧（缓出）");
    }
    expect(formatModelPrompt("kling", shotPartsOf({}, [])))
      .not.toContain("多关键帧");
  });
});

describe("字幕拆条", () => {
  test("长台词拆成可读短条，短台词不拆", () => {
    expect(splitDialogueCues("等我一下。")).toEqual(["等我一下。"]);
    const cues = splitDialogueCues(
      "小鹿推开木门探出头来，看着门外的雨幕，轻轻叹了口气说等我一下马上就好。",
    );
    expect(cues.length).toBeGreaterThan(1);
    for (const cue of cues) expect(cue.length).toBeLessThanOrEqual(20);
    expect(cues.join("")).toContain("等我一下马上就好");
    expect(splitDialogueCues("")).toEqual([]);
  });

  test("导出字幕多条对齐在镜头时间窗内，有译文不拆", () => {
    const shot = {
      durationSec: 6,
      data: {
        dialogue: "小鹿推开木门探出头来，看着门外的雨幕，轻轻叹了口气。",
      },
      audios: [],
    };
    const cues = subtitleCuesOf([shot], [{ start: 10, end: 16 }]);
    expect(cues.length).toBeGreaterThan(1);
    expect(cues[0]?.start).toBe(10);
    expect(cues[cues.length - 1]?.end).toBe(16);
    for (let i = 1; i < cues.length; i++) {
      expect(cues[i]?.start).toBeGreaterThanOrEqual(cues[i - 1]?.end ?? 0);
    }
    const translated = subtitleCuesOf(
      [{ ...shot, data: { ...shot.data, dialogueEn: "The deer opens the door." } }],
      [{ start: 0, end: 6 }],
    );
    expect(translated).toHaveLength(1);
    expect(translated[0]?.translation).toContain("deer");
  });

});

describe("包体积预算与版本", () => {

  test("包体积预算精确值与版本一致（以 VERSION 为准）", () => {
    const bundle = read("scripts/check-bundle.mjs");
    // v1.7.10 dedup: budget step history condensed into CHANGELOG.
    expect(bundle).toContain("history lives in CHANGELOG");
    const budget = bundle.match(
      /const BUDGET = \{ js: ([\d_]+), css: ([\d_]+), total: ([\d_]+) \};/,
    );
    expect(budget).not.toBeNull();
    const num = (raw: string | undefined) => Number((raw ?? "0").replace(/_/g, ""));
    expect(num(budget?.[1])).toBeLessThanOrEqual(1_715_000);
    expect(num(budget?.[2])).toBeLessThanOrEqual(112_000);
    expect(num(budget?.[3])).toBeLessThanOrEqual(1_823_500);
    const version = read("VERSION").trim();
    expect(read("client/src/lib/constants.ts")).toContain(`APP_VERSION = "${version}"`);
    expect(read("README.md")).toContain(`version-${version}`);
    expect(read("CHANGELOG.md")).toContain(`## [${version}]`);
  });
});
