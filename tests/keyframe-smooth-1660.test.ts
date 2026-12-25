// Stored keyframe/transition fields still read for prompts and
// the edit list after the editor workspace was removed.
import { describe, expect, test } from "bun:test";
import {
  parsePropKeyframes, parseSpeedKeyframes, pipTransitionOf,
  PIP_TRANSITIONS, transDurOf, smoothSummaryLine,
  frameInterpOn, motionBlurOn, exportFpsOf,
} from "../client/src/lib/keyframe-motion";

describe("属性关键帧字段读取", () => {
  test("脏数据去脏、按 t 排序去重", () => {
    const frames = parsePropKeyframes(JSON.stringify([
      { t: 100, scale: 1.2 }, { t: 0, opacity: 0 },
      { t: 100, scale: 9 }, { t: "x" }, null,
    ]));
    expect(frames.map((f) => f.t)).toEqual([0, 100]);
    expect(frames[1]!.scale).toBe(3); // clamped
    expect(parsePropKeyframes("不是JSON")).toEqual([]);
    expect(parsePropKeyframes(undefined)).toEqual([]);
    expect(parsePropKeyframes("{}")).toEqual([]);
  });

  test("速度曲线去脏与钳制", () => {
    const speed = parseSpeedKeyframes(JSON.stringify([
      { t: 50, speed: 9 }, { t: 0, speed: 0.6 }, { t: "x", speed: 1 }, null,
    ]));
    expect(speed).toEqual([{ t: 0, speed: 0.6 }, { t: 50, speed: 3 }]);
    expect(parseSpeedKeyframes("junk")).toEqual([]);
    expect(parseSpeedKeyframes(undefined)).toEqual([]);
  });
});

describe("转场字段读取", () => {
  test("默认硬切、旧 none 读作叠化、未知值回硬切", () => {
    expect(pipTransitionOf({})).toBe("cut");
    expect(pipTransitionOf({ pipTransition: "none" })).toBe("dissolve");
    expect(pipTransitionOf({ pipTransition: "mask-circle" })).toBe("mask-circle");
    expect(pipTransitionOf({ pipTransition: "bogus" })).toBe("cut");
    expect(PIP_TRANSITIONS[0]!.key).toBe("cut");
  });

  test("转场时长钳制与默认 0.45", () => {
    expect(transDurOf({})).toBe(0.45);
    expect(transDurOf({ transDur: "1.2" })).toBe(1.2);
    expect(transDurOf({ transDur: "9" })).toBe(2);
    expect(transDurOf({ transDur: "0" })).toBe(0.1);
  });

  test("补帧/运动模糊/导出帧率开关", () => {
    expect(frameInterpOn({ frameInterp: "1" })).toBe(true);
    expect(frameInterpOn({})).toBe(false);
    expect(motionBlurOn({ motionBlur: "1" })).toBe(true);
    expect(exportFpsOf({ exportFps: "60" })).toBe(60);
    expect(exportFpsOf({ exportFps: "12" })).toBe(30);
  });

  test("摘要行只报已存字段", () => {
    expect(smoothSummaryLine({})).toBe("");
    const line = smoothSummaryLine({
      propKeyframes: JSON.stringify([{ t: 0 }, { t: 100 }]),
      speedKeyframes: JSON.stringify([{ t: 50, speed: 1.6 }]),
      pipTransition: "cross", transDur: "0.6",
      frameInterp: "1", exportFps: "60",
    });
    expect(line).toContain("属性关键帧 0%/100%");
    expect(line).toContain("速度曲线 50%×1.6");
    expect(line).toContain("600ms");
    expect(line).toContain("补帧开");
    expect(line).toContain("导出 60fps");
  });
});
