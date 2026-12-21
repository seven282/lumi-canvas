// v1.6.60: segmented timeline layout + professional
// keyframes (property/bezier/speed/snap), PiP/mask presets,
// interpolation + motion blur switches, dropped-frame QC.
import { describe, expect, test } from "bun:test";
import {
  IDENTITY_KF, bezierOf, bezierY, parsePropKeyframes,
  parseSpeedKeyframes, pipPlanAt, pipTransitionOf, PIP_TRANSITIONS,
  brightnessOf, charScaleOf, cutOffsetOf,
  handleOf, isDirectionalTransition, pushCapOf, transAlignOf,
  transDurOf, transFeatherOf,
  TRANSITION_SEC, remapSpeedProgress,
  samplePropKeyframe, sampleSpeed, serializePropKeyframes,
  smoothIssues, smoothSummaryLine, snapKeyframeT,
  upsertPropKeyframe,
} from "../client/src/lib/keyframe-motion";

describe("属性关键帧：存取、采样、吸附切点", () => {
  test("脏数据去脏、按 t 排序去重", () => {
    const frames = parsePropKeyframes(JSON.stringify([
      { t: 100, scale: 1.2 }, { t: 0, opacity: 0 },
      { t: 100, scale: 9 }, { t: "x" }, null,
    ]));
    expect(frames.map((f) => f.t)).toEqual([0, 100]);
    expect(frames[1]!.scale).toBe(3); // clamped
    expect(parsePropKeyframes("不是JSON")).toEqual([]);
    expect(parsePropKeyframes(undefined)).toEqual([]);
  });

  test("两点之间贝塞尔插值，端点外保持", () => {
    const frames = parsePropKeyframes(serializePropKeyframes([
      { t: 0, ...IDENTITY_KF, opacity: 0, scale: 1 },
      { t: 100, ...IDENTITY_KF, opacity: 1, scale: 1.2 },
    ]));
    const linear = bezierOf({ keyframeEasing: "linear" });
    expect(samplePropKeyframe(frames, 50, linear).opacity).toBeCloseTo(0.5, 2);
    expect(samplePropKeyframe(frames, 50, linear).scale).toBeCloseTo(1.1, 2);
    expect(samplePropKeyframe(frames, -10, linear).opacity).toBe(0);
    expect(samplePropKeyframe([], 50, linear)).toEqual(IDENTITY_KF);
  });

  test("upsert 同位置覆盖，吸附切点与帧网格", () => {
    const raw = upsertPropKeyframe("", { t: 50, ...IDENTITY_KF, x: 10 });
    const next = upsertPropKeyframe(raw, { t: 50, ...IDENTITY_KF, x: 20 });
    expect(parsePropKeyframes(next)).toHaveLength(1);
    expect(parsePropKeyframes(next)[0]!.x).toBe(20);
    expect(snapKeyframeT(2, 3)).toBe(0);
    expect(snapKeyframeT(98, 3)).toBe(100);
    expect(snapKeyframeT(50.4, 3, 30)).toBe(50);
    expect(snapKeyframeT(50.4, 3, 30, false)).toBe(50.4);
  });
});

describe("贝塞尔缓动与速度曲线", () => {
  test("贝塞尔端点与单调性，S 曲线中点 0.5", () => {
    const sCurve = bezierOf({ bezier: "0.65,0,0.35,1" });
    expect(bezierY(0, sCurve)).toBe(0);
    expect(bezierY(1, sCurve)).toBe(1);
    expect(bezierY(0.5, sCurve)).toBeCloseTo(0.5, 2);
    let prev = -1;
    for (let x = 0; x <= 1; x += 0.1) {
      const y = bezierY(x, sCurve);
      expect(y).toBeGreaterThanOrEqual(prev);
      prev = y;
    }
    // Stored bezier wins over the easing preset name.
    expect(bezierOf({ bezier: "0,0,1,1", keyframeEasing: "ease-in" }).x1).toBe(0);
  });

  test("速度采样 S 形过渡，进度重映射端点不变", () => {
    const frames = parseSpeedKeyframes(JSON.stringify([
      { t: 0, speed: 0.5 }, { t: 100, speed: 1.5 },
    ]));
    expect(sampleSpeed(frames, 0)).toBe(0.5);
    expect(sampleSpeed(frames, 50)).toBeCloseTo(1, 5);
    expect(sampleSpeed([], 50)).toBe(1);
    expect(remapSpeedProgress(frames, 0)).toBe(0);
    expect(remapSpeedProgress(frames, 1)).toBe(1);
    // Slow start: source progress lags output progress.
    expect(remapSpeedProgress(frames, 0.25)).toBeLessThan(0.25);
    expect(remapSpeedProgress([], 0.3)).toBe(0.3);
  });
});

describe("画中画/蒙版预设与掉帧质检", () => {
  test("PiP 缩放淡入、蒙版羽化扫过", () => {
    const ease = bezierOf({});
    const zoom0 = pipPlanAt("pip-zoom", 0, ease);
    const zoom1 = pipPlanAt("pip-zoom", 1, ease);
    expect(zoom0.opacity).toBe(0);
    expect(zoom0.scale).toBeCloseTo(0.82, 2);
    expect(zoom1).toMatchObject({ opacity: 1, scale: 1 });
    const mask = pipPlanAt("mask-linear", 0.5, ease);
    expect(mask.maskKind).toBe("linear");
    expect(mask.feather).toBeGreaterThan(0);
    expect(pipPlanAt("mask-circle", 1, ease).maskPos).toBe(1);
  });

  test("掉帧质检：补帧/模糊/变速/帧率/锚帧，一键修复补丁齐全", () => {
    const shots: { id: number; title: string; data: Record<string, string> }[] = [
      { id: 1, title: "推近", data: {
        duration: "3 秒", camera: "快速推近", pipTransition: "mask-linear",
        speedKeyframes: JSON.stringify([{ t: 40, speed: 0.5 }, { t: 45, speed: 1.8 }]),
        sourceFps: "60", exportFps: "24",
      } },
      { id: 2, title: "收尾", data: { duration: "3 秒", camera: "固定机位" } },
    ];
    const issues = smoothIssues(shots);
    const labels = issues.map((i) => i.label).join(" ");
    expect(labels).toContain("补帧");
    expect(labels).toContain("运动模糊");
    expect(labels).toContain("变速过渡");
    expect(labels).toContain("丢帧");
    expect(labels).toContain("切点锚帧");
    // Applying every fix clears the fixable issues.
    const fixed = shots.map((shot) => ({
      ...shot,
      data: { ...shot.data, ...Object.assign({}, ...issues
        .filter((i) => i.shotId === shot.id).map((i) => i.fix)) },
    }));
    const remaining = smoothIssues(fixed).map((i) => i.label).join(" ");
    expect(remaining).not.toContain("未开补帧");
    expect(remaining).not.toContain("切点锚帧");
    expect(remaining).not.toContain("丢帧");
    expect(smoothSummaryLine(fixed[0]!.data)).toContain("圆形扩散");
    expect(remaining).not.toContain("翻页感");
    expect(smoothSummaryLine({})).toBe("");
  });

  test("静止镜头无掉帧风险", () => {
    expect(smoothIssues([
      { id: 1, title: "", data: { duration: "3 秒", camera: "固定机位" } },
    ])).toEqual([]);
  });
});

describe("去翻页感默认转场 (v1.6.62/64)", () => {
  test("默认硬切动作匹配、交叉溶解次选、线性擦除降可选", () => {
    expect(PIP_TRANSITIONS[0]?.key).toBe("cut");
    expect(PIP_TRANSITIONS[1]?.key).toBe("cross");
    expect(PIP_TRANSITIONS.at(-2)?.key).toBe("mask-linear");
    expect(pipTransitionOf({})).toBe("cut");
    expect(pipTransitionOf({ pipTransition: "none" })).toBe("dissolve");
    expect(isDirectionalTransition("mask-linear")).toBe(true);
    expect(isDirectionalTransition("mask-circle")).toBe(false);
    expect(TRANSITION_SEC).toBe(0.45);
  });
  test("默认计划：下一镜 1.08 缩回 1 并淡入；圆形大羽化无方向", () => {
    const ease = bezierOf({});
    const start = pipPlanAt("dissolve", 0, ease);
    const end = pipPlanAt("dissolve", 1, ease);
    expect(start).toMatchObject({ opacity: 0, maskKind: "none" });
    expect(start.scale).toBeCloseTo(1.08, 2);
    expect(end).toMatchObject({ opacity: 1, scale: 1 });
    const circle = pipPlanAt("mask-circle", 0.5, ease);
    expect(circle.maskKind).toBe("circle");
    expect(circle.feather).toBeGreaterThanOrEqual(0.18);
  });
});

describe("去闪烁质检 (v1.6.63)", () => {
  test("亮度峰差/角色大小差检测，一键对齐上一镜", () => {
    expect(brightnessOf({ brightness: "80" })).toBe(80);
    expect(brightnessOf({})).toBeNull();
    expect(charScaleOf({ shotSize: "全身中景，人物居中占画面高约 60%" })).toBe(60);
    expect(charScaleOf({ charScale: "45", shotSize: "占 60%" })).toBe(45);
    const shots: { id: number; title: string; data: Record<string, string> }[] = [
      { id: 1, title: "a", data: { duration: "3", brightness: "80", charScale: "60" } },
      { id: 2, title: "b", data: { duration: "3", brightness: "50", charScale: "35" } },
    ];
    const issues = smoothIssues(shots);
    const labels = issues.map((i) => i.label).join(" ");
    expect(labels).toContain("转场亮度峰差 30");
    expect(labels).toContain("角色大小差 25%");
    const fixed = shots.map((shot) => ({
      ...shot,
      data: { ...shot.data, ...Object.assign({}, ...issues
        .filter((i) => i.shotId === shot.id).map((i) => i.fix)) },
    }));
    const remaining = smoothIssues(fixed).map((i) => i.label).join(" ");
    expect(remaining).not.toContain("闪烁");
    expect(remaining).not.toContain("跳变");
    expect(fixed[1]!.data.brightness).toBe("80");
    expect(fixed[1]!.data.charScale).toBe("60");
  });
});

describe("转场微调 + 构图锁定 (v1.6.64)", () => {
  test("时长/羽化/偏移/对齐/手柄钳制，换类型保留时长", () => {
    expect(transDurOf({})).toBe(0.45);
    expect(transDurOf({ transDur: "0.05" })).toBe(0.1);
    expect(transDurOf({ transDur: "9" })).toBe(2);
    expect(transFeatherOf({ transFeather: "30" })).toBeCloseTo(0.3);
    expect(cutOffsetOf({ cutOffset: "-9" })).toBe(-1);
    expect(transAlignOf({})).toBe("center");
    expect(transAlignOf({ transAlign: "start" })).toBe("start");
    expect(handleOf({ tailHandle: "0.5" }, "tailHandle")).toBe(0.5);
    // Changing type patches only pipTransition; duration stays.
    const data = { pipTransition: "cross", transDur: "1.20" };
    const changed = { ...data, pipTransition: "mask-circle" };
    expect(transDurOf(changed)).toBe(1.2);
  });
  test("构图锁定偏移/缺位置/手柄不足质检一键修复", () => {
    const shots: { id: number; title: string; data: Record<string, string> }[] = [
      { id: 1, title: "a", data: { duration: "3", charX: "50", charY: "55", tailHandle: "0.1" } },
      { id: 2, title: "b", data: { duration: "3", charX: "75", charY: "55", compLock: "1" } },
      { id: 3, title: "c", data: { duration: "3", compLock: "1" } },
    ];
    const labels = smoothIssues(shots).map((i) => i.label).join(" ");
    expect(labels).toContain("构图未锁定");
    expect(labels).toContain("构图锁定缺角色位置");
    expect(labels).toContain("尾冗余帧手柄不足");
  });
});

describe("防变形质检 (v1.6.65)", () => {
  test("安全框/推近上限/动作分级/绑定矛盾/变形质检", () => {
    expect(pushCapOf({})).toBe(5);
    expect(pushCapOf({ pushCap: "99" })).toBe(15);
    const shots: { id: number; title: string; data: Record<string, string> }[] = [
      { id: 1, title: "a", data: { duration: "3", charX: "5", charY: "50",
        charScale: "92", camera: "推近", pushCap: "12",
        actionLevel: "大幅", subjectBound: "1", deformCheck: "变形",
        negative: "模糊" } },
      { id: 2, title: "b", data: { duration: "3", deformCheck: "未检" } },
    ];
    const labels = smoothIssues(shots).map((i) => i.label).join(" ");
    for (const k of ["安全框警告", "贴边易裁切", "推近上限 12%",
      "大幅动作叠推近", "主体绑定矛盾", "变形质检未过",
      "未做变形质检", "负面词缺防变形"])
      expect(labels).toContain(k);
  });
});

describe("背景统一检查 (v1.6.66)", () => {
  test("双层框线警告 + 背景色不一致一键对齐", () => {
    const shots: { id: number; title: string; data: Record<string, string> }[] = [
      { id: 1, title: "a", data: { duration: "3", bgColor: "#fff4e2" } },
      { id: 2, title: "b", data: { duration: "3", bgColor: "#ffffff", bgFrame: "双层" } },
    ];
    const issues = smoothIssues(shots);
    const labels = issues.map((i) => i.label).join(" ");
    expect(labels).toContain("背景双层框线警告");
    expect(labels).toContain("背景不统一");
    const fix = Object.assign({}, ...issues.map((i) => i.fix));
    expect(fix.bgColor).toBe("#fff4e2");
    expect(fix.bgFrame).toBe("无");
  });
});
