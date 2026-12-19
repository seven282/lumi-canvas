// v1.4.5 round (researched plan batch 3, video): multi-keyframe
// shot notes, text-to-film script splitting, smart subtitle
// alignment (cue splitting + one-tap duration alignment).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { subtitleCuesOf } from "../client/src/lib/timeline-keyframes";
import { formatModelPrompt, shotPartsOf } from "../client/src/lib/video";
import {
  KEYFRAME_PRESETS,
  alignedDurationSec,
  filmSummary,
  keyframePromptLine,
  misalignedShots,
  parseKeyframeNotes,
  splitDialogueCues,
  splitScriptToShots,
  withKeyframeNote,
} from "../client/src/lib/video-batch";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("多关键帧镜头：预设、描述与提示词", () => {
  test("预设是首尾/三/五关键帧", () => {
    expect(KEYFRAME_PRESETS.map((p) => p.stops.join(","))).toEqual([
      "0,100",
      "0,50,100",
      "0,25,50,75,100",
    ]);
  });

  test("描述存取去脏，空描述清除", () => {
    expect(parseKeyframeNotes('{"0":"推门","50":"回头","x":"脏","200":"超"}'))
      .toEqual({ 0: "推门", 50: "回头" });
    expect(parseKeyframeNotes("不是JSON")).toEqual({});
    expect(parseKeyframeNotes(undefined)).toEqual({});
    const next = withKeyframeNote('{"0":"推门"}', 100, "停稳看镜头");
    expect(parseKeyframeNotes(next)).toEqual({ 0: "推门", 100: "停稳看镜头" });
    expect(withKeyframeNote(next, 0, "  ")).not.toContain("推门");
  });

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
    const parts = shotPartsOf(data, []);
    for (const model of ["", "kling", "jimeng", "veo", "luma"]) {
      expect(formatModelPrompt(model, parts)).toContain("多关键帧（缓出）");
    }
    expect(formatModelPrompt("kling", shotPartsOf({}, [])))
      .not.toContain("多关键帧");
  });
});

describe("图文成片：文案拆镜头", () => {
  test("空行分段，每段一镜，时长按朗读估", () => {
    const segments = splitScriptToShots(
      "小鹿推开木门，探出头来。\n\n等我一下，马上就好！",
    );
    expect(segments).toHaveLength(2);
    expect(segments[0]?.dialogue).toContain("推开木门");
    expect(segments[0]?.durationSec).toBeGreaterThanOrEqual(2);
    expect(filmSummary(segments)).toContain("拆成 2 个镜头");
    expect(splitScriptToShots("")).toEqual([]);
    expect(filmSummary([])).toContain("粘贴文案");
  });

  test("长段按句拆，不超过单镜字数太多", () => {
    const long = Array.from({ length: 8 }, (_, i) =>
      `这是第${i + 1}句话，小鹿在森林里慢慢地走着。`).join("");
    const segments = splitScriptToShots(long);
    expect(segments.length).toBeGreaterThan(1);
    for (const segment of segments) {
      expect(segment.dialogue.length).toBeLessThanOrEqual(70);
      expect(segment.durationSec).toBeLessThanOrEqual(15);
    }
  });
});

describe("智能字幕对齐：拆条与定时长", () => {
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

  test("一键对齐只改说不完或没定长的镜头", () => {
    expect(alignedDurationSec("")).toBe(0);
    expect(alignedDurationSec("好。")).toBe(2);
    const shots = [
      { data: { dialogue: "等我一下，马上就好，我们一起去森林里玩吧。", duration: "2 秒" } },
      { data: { dialogue: "好。", duration: "5 秒" } },
      { data: { dialogue: "走吧。", duration: "" } },
      { data: { dialogue: "", duration: "" } },
    ];
    const bad = misalignedShots(shots, (s) =>
      Number((s.data.duration.match(/\d+/) ?? [0])[0]));
    expect(bad.map((b) => shots.indexOf(b.shot))).toEqual([0, 2]);
    expect(bad[0]?.nextSec).toBeGreaterThan(2);
  });
});

describe("接线：一个功能一个入口（时间线）", () => {
  test("图文成片只在时间线头部，生成镜头接末尾带镜号", () => {
    expect(read("client/src/components/panels/TimelinePanel.tsx"))
      .toContain("图文成片：文案拆成镜头");
    expect(read("client/src/components/panels/TextToFilmDialog.tsx"))
      .toContain("splitScriptToShots");
    const dock = read("client/src/components/chrome/TimelineDock.tsx");
    expect(dock).toContain("onCreateFilmShots");
    expect(dock).toContain("baseSeq + i + 1");
  });

  test("多关键帧与字幕对齐在选中镜头控制条，剪辑清单带描述", () => {
    const controls = read("client/src/components/panels/TimelineShotControls.tsx");
    expect(controls).toContain("多关键帧预设");
    expect(controls).toContain("关键帧描述");
    expect(controls).toContain("字幕智能对齐");
    expect(read("client/src/lib/video.ts")).toContain("parseKeyframeNotes");
    expect(read("client/src/lib/timeline-keyframes.ts"))
      .toContain("splitDialogueCues");
  });

  test("包体积预算精确值与版本一致（以 VERSION 为准）", () => {
    const bundle = read("scripts/check-bundle.mjs");
    expect(bundle).toContain(
      "const BUDGET = { js: 1_600_000, css: 90_000, total: 1_680_000 };",
    );
    expect(bundle).toContain("v1.4.5:");
    const budget = bundle.match(
      /const BUDGET = \{ js: ([\d_]+), css: ([\d_]+), total: ([\d_]+) \};/,
    );
    expect(budget).not.toBeNull();
    const num = (raw: string | undefined) => Number((raw ?? "0").replace(/_/g, ""));
    expect(num(budget?.[1])).toBeLessThanOrEqual(1_610_000);
    expect(num(budget?.[2])).toBeLessThanOrEqual(90_000);
    expect(num(budget?.[3])).toBeLessThanOrEqual(1_690_000);
    const version = read("VERSION").trim();
    expect(read("client/src/lib/core.ts")).toContain(`APP_VERSION = "${version}"`);
    expect(read("README.md")).toContain(`version-${version}`);
    expect(read("CHANGELOG.md")).toContain(`## [${version}]`);
  });
});
