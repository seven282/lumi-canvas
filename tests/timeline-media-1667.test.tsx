// v1.6.67: shot roles, unified media resolution, export
// preflight modes and timeline geometry. The regression: a
// 12s 分镜参考 card counted as shot 5 and the merged export
// silently used image animation instead of real clips.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { TimelineHeader } from "../client/src/components/panels/timeline/TimelineHeader";
import { TimelineInspector } from "../client/src/components/panels/timeline/TimelineInspector";
import { TimelineTracks } from "../client/src/components/panels/timeline/TimelineTracks";
import {
  isTimelineShot, resolveShotMedia, shotGenStatusOf, shotRoleOf,
  summarizeShotMedia,
} from "../client/src/lib/shot-media";
import { sortedShots } from "../client/src/lib/node-utils";
import {
  buildPreflight, defaultExportMode,
} from "../client/src/lib/export-preflight";
import {
  clipWidth, clipWidths, playheadX, rulerTicks, trackWidth,
} from "../client/src/lib/timeline-geometry";
import type { CanvasNode } from "../client/src/lib/types";

function node(partial: Partial<CanvasNode>): CanvasNode {
  return {
    id: 1, boardId: 1, kind: "shot", title: "镜", x: 0, y: 0,
    w: 288, h: 330, z: 1, color: "lime", data: {},
    imageUrl: null, thumbUrl: null, genVideoUrl: null,
    createdAt: "", updatedAt: "", ...partial,
  } as CanvasNode;
}

describe("镜头角色 (v1.6.67)", () => {
  test("explicit role wins; legacy reference/final recognised", () => {
    expect(shotRoleOf(node({ data: { shotRole: "reference" } })))
      .toBe("reference");
    expect(shotRoleOf(node({ data: { shotRole: "cover" } }))).toBe("cover");
    expect(shotRoleOf(node({ data: { finalFilm: "1" } }))).toBe("final");
    expect(shotRoleOf(node({
      title: "周末短片 · 分镜参考",
      data: { importKey: "lumi-weekend-shot", duration: "12" },
    }))).toBe("reference");
    expect(shotRoleOf(node({ title: "分镜参考图" }))).toBe("reference");
    expect(shotRoleOf(node({ data: {} }))).toBe("timeline");
    // Explicit timeline beats a legacy-looking title.
    expect(shotRoleOf(node({
      title: "分镜参考", data: { shotRole: "timeline" },
    }))).toBe("timeline");
  });

  test("sortedShots: 4 real shots, 12s — reference/final excluded", () => {
    const shots = [1, 2, 3, 4].map((i) => node({
      id: i, title: `周末短片 0${i}`,
      data: { seq: String(i), duration: "3", shotRole: "timeline" },
    }));
    const ref = node({
      id: 55, title: "周末短片 · 分镜参考",
      data: { importKey: "lumi-weekend-shot", duration: "12" },
    });
    const final = node({
      id: 63, title: "周末短片 · 成片",
      data: { finalFilm: "1", shotRole: "final", duration: "12" },
    });
    const cover = node({ id: 64, data: { shotRole: "cover" } });
    const sorted = sortedShots([...shots, ref, final, cover]);
    expect(sorted.map((s) => s.id)).toEqual([1, 2, 3, 4]);
    expect(isTimelineShot(ref)).toBe(false);
    expect(isTimelineShot(final)).toBe(false);
  });
});

describe("统一媒体解析 (v1.6.67)", () => {
  test("priority: generated > imported > image > missing", () => {
    const gen = resolveShotMedia(node({
      genVideoUrl: "blob:clip",
      data: { genVideoKey: "gen-video/1.mp4", genStatus: "已生成验收",
        importedVideoUrl: "https://x/v.mp4", duration: "3" },
    }), "img.png");
    expect(gen).toMatchObject({
      kind: "video", source: "generated", label: "已验收",
      hasVideo: true, url: "blob:clip", poster: "img.png",
    });
    const imported = resolveShotMedia(node({
      data: { importedVideoUrl: "https://x/v.mp4", duration: "3" },
    }), "img.png");
    expect(imported).toMatchObject({
      kind: "video", source: "imported", label: "真视频",
    });
    const image = resolveShotMedia(node({ data: { duration: "3" } }), "i.png");
    expect(image).toMatchObject({ kind: "image", label: "图片动画" });
    const missing = resolveShotMedia(node({ data: {} }), null);
    expect(missing).toMatchObject({ kind: "missing", label: "待生成" });
  });

  test("persisted generation states surface as badges", () => {
    expect(shotGenStatusOf({ genStatus: "生成中" })).toBe("running");
    expect(shotGenStatusOf({ genStatus: "生成失败" })).toBe("failed");
    expect(shotGenStatusOf({ genVideoKey: "gen-video/a.mp4" })).toBe("ready");
    const running = resolveShotMedia(
      node({ data: { genStatus: "生成中", duration: "3" } }), "i.png");
    expect(running.label).toBe("生成中");
    expect(running.hasVideo).toBe(false);
    const failed = resolveShotMedia(
      node({ data: { genStatus: "生成失败", genError: "超时" } }), null);
    expect(failed.label).toBe("失败");
  });

  test("summary counts video/image/missing and seconds", () => {
    const list = [
      resolveShotMedia(node({ genVideoUrl: "v", data: { duration: "3" } })),
      resolveShotMedia(node({ data: { duration: "3" } }), "i.png"),
      resolveShotMedia(node({ data: { duration: "3" } }), null),
    ];
    expect(summarizeShotMedia(list)).toMatchObject({
      total: 3, video: 1, image: 1, missing: 1, totalSec: 9,
    });
  });
});

describe("导出预检三模式 (v1.6.67)", () => {
  const shots = [1, 2, 3, 4].map((i) => ({
    id: i, title: `镜${i}`, data: { duration: "3" },
  }));
  const mediaOf = (videos: number) => shots.map((s, i) =>
    resolveShotMedia(node({
      id: s.id,
      genVideoUrl: i < videos ? "v" : null,
      data: { duration: "3" },
    }), "i.png"));

  test("all-video board: 真视频 mode allowed, default is video", () => {
    const pf = buildPreflight(shots, mediaOf(4));
    expect(pf.video).toBe(4);
    expect(pf.image).toBe(0);
    expect(pf.totalSec).toBe(12);
    expect(pf.canExport("video")).toBe(true);
    expect(defaultExportMode(mediaOf(4))).toBe("video");
  });

  test("missing clip blocks 真视频， mixed lists the fallback", () => {
    const pf = buildPreflight(shots, mediaOf(3));
    expect(pf.canExport("video")).toBe(false);
    expect(pf.blockers.map((r) => r.shotId)).toEqual([4]);
    expect(pf.canExport("mixed")).toBe(true);
    expect(pf.canExport("image")).toBe(true);
    expect(pf.rows[3]!.use).toBe("image");
    expect(defaultExportMode(mediaOf(3))).toBe("mixed");
  });

  test("no media at all blocks every mode", () => {
    const pf = buildPreflight(shots, shots.map(() =>
      resolveShotMedia(node({ data: { duration: "3" } }), null)));
    expect(pf.canExport("video")).toBe(false);
    expect(pf.canExport("mixed")).toBe(false);
    expect(pf.canExport("image")).toBe(false);
  });
});

describe("时间线几何 (v1.6.67)", () => {
  test("width strictly proportional, clamped for touch", () => {
    expect(clipWidth(3)).toBe(132);
    expect(clipWidth(6)).toBe(264);
    expect(clipWidth(1)).toBe(112);
    expect(clipWidth(30)).toBe(360);
    expect(clipWidths([3, 3, 3, 3])).toEqual([132, 132, 132, 132]);
    expect(trackWidth([132, 132])).toBe(272);
  });

  test("ruler ticks and playhead share the clip geometry", () => {
    const widths = clipWidths([3, 3]);
    expect(rulerTicks([3, 3], widths)).toEqual([
      { x: 0, sec: 0 }, { x: 140, sec: 3 }, { x: 272, sec: 6 },
    ]);
    expect(playheadX([3, 3], widths, 0)).toBe(0);
    expect(playheadX([3, 3], widths, 4.5)).toBe(140 + 66);
  });
});

describe("时间线组件渲染 (v1.6.67)", () => {
  test("header shows media summary and height toggle", () => {
    const html = renderToString(
      <TimelineHeader shotCount={4}
        summary={{ total: 4, video: 4, image: 0, missing: 0,
          running: 0, failed: 0, totalSec: 12 }}
        unchecked={0} needsFix={0} tab="shot" height="half"
        onTab={() => undefined} onHeight={() => undefined}
        onPreview={() => undefined} onClose={() => undefined} />,
    );
    expect(html).toContain("00:12");
    expect(html).toContain("真视频 4");
    expect(html).toContain("时间线面板高度：半屏");
    expect(html).toContain('aria-label="关闭时间线"');
  });

  test("inspector shows current shot media + set-reference", () => {
    const shot = node({
      title: "周末短片 01", genVideoUrl: "v",
      data: { duration: "3", genStatus: "已生成验收" },
    });
    const html = renderToString(
      <TimelineInspector shot={shot} index={0} thumb="i.png"
        readOnly={false} onUpdateShotData={() => undefined} />,
    );
    expect(html).toContain("已验收");
    expect(html).toContain("设为参考");
  });

  test("tracks: media badges + transition chips, no arrows", () => {
    const shots = [1, 2].map((i) => node({
      id: i, title: `镜${i}`, genVideoUrl: "v",
      data: { duration: "3", seq: String(i), trans: "叠化" },
    }));
    const html = renderToString(
      <TimelineTracks
        shown={shots.map((shot, i) => ({
          shot, i, thumb: "i.png", meta: "全景",
          media: resolveShotMedia(shot, "i.png"),
        }))}
        shots={shots} widths={[132, 132]} durations={[3, 3]}
        starts={[0, 3]} leftSpacer={0} rightSpacer={0}
        selectedId={1} readOnly={false}
        audiosByShot={new Map()}
        onSelect={() => undefined} onReorder={() => undefined}
        onWindow={() => undefined} />,
    );
    expect(html).toContain("tl-media-badge");
    expect(html).toContain("真视频");
    expect(html).toContain("tl-trans-chip");
    expect(html).toContain("tl-ruler");
    expect(html).not.toContain("前移");
    expect(html).not.toContain("后移");
  });
});
