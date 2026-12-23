// v1.6.81 editor refactor: aspect derivation, pool roles, one
// linear geometry, snapping, ripple/roll trim, real waveform.
import { describe, expect, test } from "bun:test";
import {
  clipRect, deriveProjectAspect, mediaDims, poolItems, poolRole,
  realWaveform, rollTrim, rulerTicks, snapPoints, snapTime,
  timeToX, trimDur, xToTime,
} from "../client/src/lib/editor-model";
import { resolveShotMedia } from "../client/src/lib/shot-media";
import type { CanvasNode } from "../client/src/lib/types";

const node = (patch: Partial<CanvasNode>): CanvasNode => ({
  id: 1, boardId: 1, kind: "shot", title: "镜", x: 0, y: 0,
  w: 288, h: 300, z: 1, color: "lime", data: {},
  imageUrl: null, thumbUrl: null, genVideoUrl: null,
  createdAt: "", updatedAt: "", ...patch,
} as CanvasNode);
const portrait = (id: number) => node({ id, data: {
  duration: "3 秒", genVideoW: "720", genVideoH: "1280" } });

describe("项目画幅推导", () => {
  test("新项目画幅跟随首个真视频片段，成片卡不决定画幅", () => {
    const shots = [1, 2, 3, 4].map((id) => node({ id,
      genVideoUrl: "v", data: { duration: "3 秒",
        genVideoW: "720", genVideoH: "1280" } }));
    expect(deriveProjectAspect(null, shots, shots).key).toBe("9:16");
    expect(deriveProjectAspect(null, shots, shots).source)
      .toBe("first-video");
    const final = node({ id: 9, data: { shotRole: "final",
      genVideoW: "1920", genVideoH: "1080" } });
    expect(deriveProjectAspect(null, shots, [...shots, final]).key)
      .toBe("9:16");
    // First clip missing video: next real-video clip decides.
    const mixed = [portrait(1), ...shots.slice(1)];
    expect(deriveProjectAspect(null, mixed, mixed).source)
      .toBe("first-video");
    expect(deriveProjectAspect({ projectAspect: "1:1" }, shots, shots)
      .key).toBe("1:1");
    expect(deriveProjectAspect(null, [], []).key).toBe("16:9");
  });
  test("genSize/params/orientation 兜底，卡片尺寸不算媒体", () => {
    expect(mediaDims({ genSize: "9:16" })).toEqual(
      { width: 563, height: 1000 });
    expect(mediaDims({ params: "16:9 · 5s" })?.width).toBe(16);
    expect(mediaDims({ orientation: "portrait" }))
      .toEqual({ width: 9, height: 16 });
    expect(mediaDims({})).toBeNull();
  });
  test("媒体模型带 width/height/aspect", () => {
    const m = resolveShotMedia(portrait(1));
    expect(m.width).toBe(720);
    expect(m.height).toBe(1280);
    expect(m.aspect).toBeCloseTo(0.5625);
  });
});

describe("媒体池角色过滤", () => {
  test("图片/参考/成片不进剪辑池，只收分镜/音频/文本", () => {
    const nodes = [
      portrait(1),
      node({ id: 2, title: "周末短片 · 分镜参考",
        data: { importKey: "lumi-weekend-shot" } }),
      node({ id: 3, data: { shotRole: "final" } }),
      node({ id: 4, kind: "audio" }),
      node({ id: 5, kind: "image" }),
      node({ id: 6, kind: "text" }),
    ];
    expect(poolItems(nodes, "shot").map((n) => n.id)).toEqual([1]);
    expect(poolRole(nodes[1]!)).toBeNull();
    expect(poolRole(nodes[2]!)).toBeNull();
    expect(poolRole(nodes[3]!)).toBe("audio");
    expect(poolRole(nodes[4]!)).toBeNull();
    expect(poolRole(nodes[5]!)).toBe("text");
    expect(poolRole(node({ kind: "subject" }))).toBeNull();
    expect(poolRole(node({ kind: "character" }))).toBeNull();
    expect(poolRole(node({ kind: "frame" }))).toBeNull();
  });
});

describe("单一线性几何", () => {
  test("00:00 对齐首镜，12 秒落末镜末尾，缩放同步", () => {
    for (const px of [24, 56, 120]) {
      expect(clipRect(0, 3, px).left).toBe(0);
      expect(clipRect(9, 3, px).left + clipRect(9, 3, px).width)
        .toBe(timeToX(12, px));
      const ticks = rulerTicks(12, px);
      expect(ticks[0]).toEqual({ t: 0, x: 0 });
      expect(ticks[ticks.length - 1]).toEqual(
        { t: 12, x: timeToX(12, px) });
      expect(xToTime(timeToX(7.5, px), px)).toBe(7.5);
    }
  });
  test("吸附切点/字幕/节拍", () => {
    const clips = [0, 3, 6, 9].map((start, i) => ({
      start, dur: 3,
      shot: { data: (i === 0
        ? { subtitleStartSec: "0.2", beats: "0-0.8s a；0.8-1.8s b" }
        : {}) as Record<string, string> },
    }));
    const pts = snapPoints(clips, 5);
    expect(snapTime(3.05, pts)).toBe(3);
    expect(snapTime(0.25, pts)).toBe(0.2);
    expect(snapTime(1.75, pts)).toBe(1.8);
    expect(snapTime(4.5, pts)).toBe(4.5);
  });
  test("Ripple 改时长，Roll 总时长不变", () => {
    expect(trimDur(3, 1)).toBe(4);
    expect(trimDur(3, -9)).toBe(0.5);
    const [a, b] = rollTrim(3, 3, 1);
    expect([a, b]).toEqual([4, 2]);
    expect(a + b).toBe(6);
    expect(rollTrim(3, 3, 99)).toEqual([5.5, 0.5]);
  });
  test("波形只用真实数据，无占位峰值", () => {
    expect(realWaveform(node({ kind: "audio", data: {} }))).toEqual([]);
    expect(realWaveform(node({ kind: "audio",
      data: { waveform: "10,20,30,40,50,60,70,80" } })))
      .toHaveLength(8);
  });
});

import {
  clampSheet, dragSheet, sheetLabel, sheetShouldClose, snapSheet,
} from "../client/src/lib/ai-sheet";
describe("AI 助手底部抽屉", () => {
  test("三档吸附半屏/全屏/收起，拖拽换算与关闭阈值", () => {
    expect(snapSheet(0.6)).toBe(0.62);
    expect(snapSheet(0.85)).toBe(0.92);
    expect(snapSheet(0.38)).toBe(0.36);
    expect(dragSheet(0.5, -100, 800)).toBeCloseTo(0.625);
    expect(dragSheet(0.5, 100, 800)).toBeCloseTo(0.375);
    expect(clampSheet(9)).toBe(0.96);
    expect(sheetShouldClose(0.2)).toBe(true);
    expect(sheetShouldClose(0.36)).toBe(false);
    expect(sheetLabel(0.92)).toBe("全屏");
    expect(sheetLabel(0.62)).toBe("半屏");
    expect(sheetLabel(0.36)).toBe("收起");
  });
});
