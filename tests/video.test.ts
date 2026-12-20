// Unit tests for the video production logic (client/src/lib/video.ts).
// Run: bun test tests
import { describe, expect, test} from "bun:test";
import {
audioMixHint,
buildEditList,
buildQcReport,
buildSrt,
dialogueFit,
estimateSpeechSeconds,
formatModelPrompt,
formatTimecode,
frameLinkHint,
imageConsistencyChecks,
parseVolumeDb,
qcSummary,
shotPartsOf,
shotQcChecks,
shotTimeRanges,
videoModelOf,
} from "../client/src/lib/video";

const shotData = {
scene: "雨夜便利店门口",
action: "小鹿推门出来，回头看镜头",
dialogue: "等我一下，马上就好。",
shotSize: "中景",
angle: "平视",
camera: "缓慢推近",
lens: "35mm",
lighting: "冷色街灯，湿地面反光",
beats: "0-2s 推门，2-5s 回头",
duration: "5 秒",
sound: "雨声，门铃",
negative: "变形的手，水印",
};

describe("model adapters", () => {
const parts = shotPartsOf(shotData, ["小鹿：圆滚滚毛绒，头顶小鹿角芽"], {
first: "首帧图",
last: "尾帧图",
});
test("unknown model falls back to generic", () => {
expect(videoModelOf("nope").key).toBe("");
expect(videoModelOf("kling").label).toContain("可灵");
});
test("veo keeps dialogue and audio as fields", () => {
const out = formatModelPrompt("veo", parts);
expect(out).toContain("台词：「等我一下，马上就好。」");
expect(out).toContain("音效：雨声，门铃");
expect(out).toContain("避免：变形的手，水印");
});
test("kling separates camera and negative box", () => {
const out = formatModelPrompt("kling", parts);
expect(out).toContain("运镜：中景，平视，缓慢推近，35mm");
expect(out).toContain("负面提示词（填到负面词框）");
});
test("luma anchors start and end states", () => {
const out = formatModelPrompt("luma", parts);
expect(out).toContain("起始帧：「首帧图」");
expect(out).toContain("结束帧：「尾帧图」");
});
test("generic joins with semicolons and keeps subjects verbatim", () => {
const out = formatModelPrompt("", parts);
expect(out).toContain("小鹿：圆滚滚毛绒，头顶小鹿角芽");
expect(out).toContain("光线：冷色街灯");
});
});

describe("dialogue timing", () => {
test("estimates Chinese speech", () => {
expect(estimateSpeechSeconds("")).toBe(0);
const sec = estimateSpeechSeconds("等我一下，马上就好。");
expect(sec).toBeGreaterThan(1.5);
expect(sec).toBeLessThan(3.5);
});
test("speaker prefix does not count as speech", () => {
expect(estimateSpeechSeconds("小鹿：等我一下")).toBe(
estimateSpeechSeconds("等我一下"),
);
});
test("fit levels", () => {
expect(dialogueFit("好。", 5).level).toBe("fits");
expect(dialogueFit("这是一句很长很长的台词，说完需要好几秒钟的时间啊。", 2).level).toBe("over");
expect(dialogueFit("有台词", 0).level).toBe("unknown");
expect(dialogueFit("", 5).level).toBe("fits");
});
test("time ranges accumulate with fallback", () => {
expect(shotTimeRanges([5, 0, 3])).toEqual([
{ start: 0, end: 5, dur: 5},
{ start: 5, end: 8, dur: 3},
{ start: 8, end: 11, dur: 3},
]);
expect(formatTimecode(65.5)).toBe("01:05.5");
expect(formatTimecode(5)).toBe("00:05");
// v1.6.21: rounding carry — never 00:59.10 / 00:60.
expect(formatTimecode(59.96)).toBe("01:00");
expect(formatTimecode(9.96)).toBe("00:10");
expect(formatTimecode(59.94)).toBe("00:59.9");
expect(formatTimecode(119.97)).toBe("02:00");
expect(formatTimecode(0)).toBe("00:00");
expect(formatTimecode(-3)).toBe("00:00");
expect(formatTimecode(Number.NaN)).toBe("00:00");
expect(formatTimecode(Number.POSITIVE_INFINITY)).toBe("00:00");
});
test("srt stamps and speaker", () => {
const srt = buildSrt([
{ start: 0, end: 2.5, text: "等我一下", speaker: "小鹿"},
{ start: 3, end: 3, text: "跳过"},
{ start: 5, end: 8, text: "走吧"},
]);
expect(srt).toContain("00:00:00,000 --> 00:00:02,500");
expect(srt).toContain("小鹿：等我一下");
expect(srt).not.toContain("跳过");
expect(srt).toContain("2\n00:00:05,000 --> 00:00:08,000");
});
});

describe("audio mixing", () => {
test("parses dB with clamps", () => {
expect(parseVolumeDb("-6")).toBe(-6);
expect(parseVolumeDb("+3dB")).toBe(3);
expect(parseVolumeDb("")).toBeNull();
expect(parseVolumeDb("响一点")).toBeNull();
expect(parseVolumeDb("-99")).toBe(-60);
});
test("hints flag music over dialogue", () => {
expect(audioMixHint({ category: "配乐", volume: "-3"})).toContain("盖台词");
expect(audioMixHint({ category: "配音", volume: "-20"})).toContain("偏小");
expect(audioMixHint({ category: "配音", speaker: "小鹿音色"})).toContain("音色锁定");
});
});

describe("image consistency", () => {
test("frame without link warns", () => {
const checks = imageConsistencyChecks({ frameRole: "首帧"}, true);
expect(checks.find((c) => c.key === "link")?.status).toBe("warn");
expect(checks.find((c) => c.key === "anchor")?.status).toBe("warn");
});
test("complete card passes", () => {
const checks = imageConsistencyChecks(
{ frameRole: "尾帧", anchor: "小鹿圆滚滚", frameLink: "停稳看镜头"},
true,
);
expect(qcSummary(checks).missing).toBe(0);
expect(checks.every((c) => c.status === "ok")).toBe(true);
});
test("frame link hint drafts from role", () => {
expect(frameLinkHint({ frameRole: "首帧"}, "定格图")).toContain("起动");
expect(frameLinkHint({ frameRole: "尾帧"}, "收尾图")).toContain("收束");
expect(frameLinkHint({ frameLink: "手写衔接"}, "x")).toBe("手写衔接");
});
});

describe("shot QC", () => {
const ctx = { linkedSubjects: 1, hasFirstFrame: true, hasLastFrame: true, durationSec: 5};
test("complete shot passes core checks", () => {
const checks = shotQcChecks(shotData, ctx);
expect(qcSummary(checks).missing).toBe(0);
});
test("empty shot flags missing size and duration", () => {
const checks = shotQcChecks({}, {...ctx, durationSec: 0, linkedSubjects: 0, hasFirstFrame: false});
expect(checks.find((c) => c.key === "size")?.status).toBe("missing");
expect(checks.find((c) => c.key === "duration")?.status).toBe("missing");
expect(checks.find((c) => c.key === "subject")?.status).toBe("warn");
});
test("direction flip across the join warns", () => {
const checks = shotQcChecks(
{...shotData, screenDir: "右→左"},
{...ctx, prevDirection: "左→右"},
);
expect(checks.find((c) => c.key === "direction")?.status).toBe("warn");
});
test("same scene, different light warns", () => {
const checks = shotQcChecks(shotData, {
...ctx,
prevScene: shotData.scene,
prevLighting: "正午顶光",
});
expect(checks.find((c) => c.key === "light-join")?.status).toBe("warn");
});
});

describe("exports", () => {
const shots = [
{
seqLabel: "01",
title: "推门",
data: {...shotData, transition: "叠化", qcVerdict: "通过"},
durationSec: 5,
subjects: ["小鹿"],
audios: [{ title: "台词配音", data: { category: "配音", volume: "-2", startAt: "1"}}],
firstFrame: "首帧图",
lastFrame: "尾帧图",
},
{
seqLabel: "02",
title: "回头",
data: { dialogue: "走吧。", duration: "3 秒"},
durationSec: 3,
subjects: [],
audios: [],
},
];
test("edit list has three tracks with timecodes", () => {
const out = buildEditList("小鹿短片", shots);
expect(out).toContain("");
expect(out).toContain("00:00-00:05 镜 01「推门」");
expect(out).toContain("转场→叠化");
expect(out).toContain("");
expect(out).toContain("00:05-00:08 走吧。");
expect(out).toContain("");
expect(out).toContain("00:01 「台词配音」（配音） · -2dB");
});
test("qc report lists verdict and marks", () => {
const withChecks = shots.map((s) => ({
...s,
checks: shotQcChecks(s.data, {
linkedSubjects: s.subjects.length,
hasFirstFrame:!!s.firstFrame,
hasLastFrame:!!s.lastFrame,
durationSec: s.durationSec,
}),
}));
const out = buildQcReport("小鹿短片", withChecks);
expect(out).toContain("镜 01「推门」· 通过");
expect(out).toContain("[✓] 景别");
expect(out).toContain("镜 02「回头」· 未检");
});
});
