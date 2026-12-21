// Shot pipeline plans (v1.6.57): QC one-click autofill fills
// only empty fields, per-shot generation skips accepted shots
// (never one whole-film job), merged-film plan aligns audio to
// shots with mix gain/fades and carries transitions/subtitles.
import { describe, expect, test } from "bun:test";
import {
  planFilmExport,
  planQcAutofill,
  planShotGeneration,
} from "../client/src/lib/shot-pipeline";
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

  test("per-shot generation: one job per unaccepted shot, passed skip", () => {
    const shots: { id: number; title: string; data: Record<string, string> }[] = [
      { id: 1, title: "镜1", data: { qcVerdict: "通过", prompt: "a" } },
      { id: 2, title: "镜2", data: { qcVerdict: "需修复", prompt: "b" } },
      { id: 3, title: "镜3", data: { action: "跳", camera: "固定机位" } },
    ];
    const plan = planShotGeneration(shots);
    expect(plan.skippedPassed).toBe(1);
    expect(plan.jobs.map((j) => j.nodeId)).toEqual([2, 3]);
    expect(plan.jobs[0]?.instruction).toBe("b");
    expect(plan.jobs[1]?.instruction).toContain("固定机位");
  });

  test("film plan: segments, transitions, subtitles, audio mix alignment", () => {
    const shots: { id: number; title: string; data: Record<string, string> }[] = [
      { id: 1, title: "镜1", data: { duration: "3", dialogue: "周末到啦", trans: "叠化" } },
      { id: 2, title: "镜2", data: { duration: "3", dialogue: "", trans: "" } },
      { id: 3, title: "镜3", data: { duration: "3", dialogue: "还是躺平吧" } },
    ];
    const plan = planFilmExport(shots, [
      {
        id: 9, title: "配乐", shotId: 1, url: "blob://bgm",
        data: { category: "配乐", volume: "-18", fade: "淡入 0.8s，淡出 1.2s" },
      },
      {
        id: 10, title: "闹钟", shotId: 2, url: "blob://sfx",
        data: { category: "音效", startAt: "0.5" },
      },
      { id: 11, title: "无文件", shotId: 3, url: null, data: {} },
    ]);
    expect(plan.totalSec).toBe(9);
    expect(plan.segments.map((s) => s.startSec)).toEqual([0, 3, 6]);
    expect(plan.segments[0]?.transition).toBe("叠化");
    expect(plan.segments[2]?.subtitle).toBe("还是躺平吧");
    expect(plan.audioClips).toHaveLength(2);
    expect(plan.audioClips[0]).toMatchObject({
      startSec: 0, gainDb: -18, fadeInSec: 0.8, fadeOutSec: 1.2,
    });
    expect(plan.audioClips[1]).toMatchObject({ startSec: 3.3, gainDb: -6 });
  });
});
