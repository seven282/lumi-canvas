// Subtitle QC + one-tap fix (v1.6.59): double text, complete
// display, line timing, subtitle/dialogue match.
import { describe, expect, test } from "bun:test";
import { planSubtitleFix, spokenLine, subtitleChecks } from "../client/src/lib/subtitle-qc";
import { shotQcChecks } from "../client/src/lib/video";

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

  test("wired into shot QC", () => {
    const checks = shotQcChecks(
      { dialogue: "还是躺平吧", burnedText: "还是躺平吧" },
      { linkedSubjects: 1, hasFirstFrame: true, hasLastFrame: false, durationSec: 3 },
    );
    expect(checks.filter((c) => c.key.startsWith("subtitle-"))).toHaveLength(4);
  });
});

import { continuityChecks } from "../client/src/lib/continuity-qc";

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

});
