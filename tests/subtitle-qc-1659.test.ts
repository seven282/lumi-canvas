// Subtitle QC + one-tap fix (v1.6.59): double text, complete
// display, line timing, subtitle/dialogue match.
import { describe, expect, test } from "bun:test";
import {
  planSubtitleFix, spokenLine, subtitleChecks,
} from "../client/src/lib/subtitle-qc";
import { shotQcChecks } from "../client/src/lib/video";
import { finalChecklist } from "../client/src/lib/final-checklist";

const byKey = (data: Record<string, string>, sec: number) =>
  Object.fromEntries(subtitleChecks(data, sec).map((c) => [c.key, c.status]));

describe("subtitle QC (v1.6.59)", () => {
  test("spokenLine unwraps 字幕后期加 and 无对白", () => {
    expect(spokenLine("（无对白，字幕后期加：还是躺平吧）")).toBe("还是躺平吧");
    expect(spokenLine("（无对白）")).toBe("");
    expect(spokenLine("小鹿：周末愉快")).toBe("周末愉快");
  });

  test("burned text duplicating the subtitle track is flagged", () => {
    const data = {
      dialogue: "（无对白，字幕后期加：还是躺平吧）",
      burnedText: "还是躺平吧",
    };
    expect(byKey(data, 3)["subtitle-dup"]).toBe("missing");
    const fix = planSubtitleFix(data, 3);
    expect(fix.patch.subtitleOff).toBe("1");
    expect(fix.fixed.join()).toContain("只留");
    // After the fix exactly one layer remains and QC passes.
    const after = { ...data, ...fix.patch };
    expect(byKey(after, 3)["subtitle-dup"]).toBe("ok");
  });

  test("late start truncates the line; fix starts earlier", () => {
    const data = { dialogue: "周末愉快先去玩啦", subtitleStartSec: "2" };
    expect(byKey(data, 3)["subtitle-timing"]).toBe("missing");
    const fix = planSubtitleFix(data, 3);
    expect(Number(fix.patch.subtitleStartSec)).toBeLessThan(2);
    const after = { ...data, ...fix.patch };
    expect(byKey(after, 3)["subtitle-timing"]).toBe("ok");
  });

  test("line too long for the shot; fix stretches duration", () => {
    const data = { dialogue: "大家好我是小鹿lumi周末一起去草地上玩吧" };
    expect(byKey(data, 3)["subtitle-timing"]).toBe("missing");
    const fix = planSubtitleFix(data, 3);
    expect(fix.patch.duration).toContain("秒");
    const sec = Number.parseFloat(fix.patch.duration ?? "0");
    expect(sec).toBeGreaterThan(3);
    expect(byKey(data, sec)["subtitle-timing"]).toBe("ok");
  });

  test("subtitle/dialogue mismatch flagged and re-synced", () => {
    const data = { dialogue: "周末愉快", subtitleText: "还是躺平吧" };
    expect(byKey(data, 3)["subtitle-match"]).toBe("warn");
    const fix = planSubtitleFix(data, 3);
    expect(fix.patch.subtitleText).toBe("周末愉快");
  });

  test("clean single-layer subtitle passes all four checks", () => {
    const data = { dialogue: "（无对白，字幕后期加：周末愉快）" };
    expect(Object.values(byKey(data, 3))).toEqual(["ok", "ok", "ok", "ok"]);
    expect(planSubtitleFix(data, 3).fixed).toEqual([]);
  });

  test("wired into shot QC and the final checklist", () => {
    const checks = shotQcChecks(
      { dialogue: "还是躺平吧", burnedText: "还是躺平吧" },
      { linkedSubjects: 1, hasFirstFrame: true, hasLastFrame: false, durationSec: 3 },
    );
    expect(checks.filter((c) => c.key.startsWith("subtitle-"))).toHaveLength(4);
    const list = finalChecklist([{
      id: 1, title: "镜4", hasImage: true, durationSec: 3,
      data: { dialogue: "还是躺平吧", burnedText: "还是躺平吧" },
    }]);
    const item = list.items.find((i) => i.key === "subtitle");
    expect(item?.pass).toBe(false);
    expect(item?.firstBadShotId).toBe(1);
  });
});

import { continuityChecks } from "../client/src/lib/continuity-qc";
import { crossfadeSecOf, planFilmExport } from "../client/src/lib/shot-pipeline";

describe("continuity + merge join (v1.6.59)", () => {
  test("continuity checks flag anchor break, frame handoff, late cut", () => {
    const checks = continuityChecks(
      { trans: "叠化", cutPoint: "4s 切", firstFrameId: "9" },
      {
        linkedSubjects: 1, hasFirstFrame: true, hasLastFrame: false,
        durationSec: 3, prevVisualAnchor: "头顶星星",
        prevLastFrameId: "7", hasNext: true,
      },
    );
    const byKey = Object.fromEntries(checks.map((c) => [c.key, c.status]));
    expect(byKey.transition).toBe("ok");
    expect(byKey["visual-anchor"]).toBe("missing");
    expect(byKey["frame-handoff"]).toBe("warn");
    expect(byKey["cut-point"]).toBe("missing");
  });

  test("default hard cut; blend only when picked, dur 0.1-2s", () => {
    expect(crossfadeSecOf({})).toBe(0);
    expect(crossfadeSecOf({ trans: "叠化" })).toBeCloseTo(0.45, 3);
    expect(crossfadeSecOf({ pipTransition: "cross", transDur: "1.2" }))
      .toBeCloseTo(1.2, 3);
    expect(crossfadeSecOf({ pipTransition: "cross", transDur: "9" }))
      .toBeCloseTo(2, 3);
    expect(crossfadeSecOf({ pipTransition: "cut", transDur: "1" })).toBe(0);
    expect(crossfadeSecOf({ trans: "硬切" })).toBe(0);
  });

  test("merge plan: segments crossfade, effects bridge 0.2s early", () => {
    const plan = planFilmExport(
      [
        { id: 1, title: "镜1", data: { duration: "3", trans: "叠化" } },
        { id: 2, title: "镜2", data: { duration: "3" } },
      ],
      [
        { id: 10, title: "弹跳声", shotId: 2, url: "a.mp3", data: { category: "音效" } },
        { id: 11, title: "配乐", shotId: 1, url: "b.mp3", data: { category: "配乐" } },
      ],
    );
    expect(plan.segments[0]?.crossfadeSec).toBeCloseTo(0.45, 3);
    const sfx = plan.audioClips.find((c) => c.audioId === 10);
    const music = plan.audioClips.find((c) => c.audioId === 11);
    expect(sfx?.startSec).toBeCloseTo(2.8, 5);
    expect(music?.startSec).toBe(0);
  });
});
