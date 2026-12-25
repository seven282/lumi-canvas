// Shot pipeline plans (v1.6.57): QC one-click autofill fills
// only empty fields, per-shot generation skips accepted shots
// (never one whole-film job), merged-film plan aligns audio to
// shots with mix gain/fades and carries transitions/subtitles.
import { describe, expect, test } from "bun:test";
import { planQcAutofill } from "../client/src/lib/shot-pipeline";
import { shotQcChecks, qcSummary } from "../client/src/lib/video";

describe("shot pipeline (v1.6.57)", () => {
  test("QC autofill fills empties, keeps user values, then QC passes", () => {
    const data: Record<string, string> = {
      duration: "3",
      dialogue: "周末到啦",
      camera: "缓慢推近",
      scene: "奶油色周末晨光背景",
      action: "歪头挥爪打招呼",
    };
    const plan = planQcAutofill(data, {
      linkedSubjects: 0,
      subjectCandidateId: 40,
      imageNodeId: 17,
    });
    expect(plan.patch.camera).toBeUndefined(); // user value kept
    expect(plan.patch.shotSize).toBe("全景");
    expect(plan.patch.lighting).toContain("柔光");
    expect(plan.patch.beats).toContain("歪头挥爪打招呼");
    expect(plan.patch.negative).toContain("watermark");
    expect(plan.patch.firstFrameId).toBe("17");
    expect(plan.linkSubjectId).toBe(40);
    const merged = { ...data, ...plan.patch };
    const checks = shotQcChecks(merged, {
      linkedSubjects: 1,
      hasFirstFrame: true,
      hasLastFrame: true,
      durationSec: 3,
    });
    expect(qcSummary(checks)).toEqual({ ok: 18, warn: 0, missing: 0 });
  });

  test("autofill does not invent subject/frame without candidates", () => {
    const plan = planQcAutofill({}, {
      linkedSubjects: 0,
      subjectCandidateId: null,
      imageNodeId: null,
    });
    expect(plan.linkSubjectId).toBeNull();
    expect(plan.patch.firstFrameId).toBeUndefined();
    expect(plan.patch.duration).toBe("3");
  });

});
