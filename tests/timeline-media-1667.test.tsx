// v1.6.67: shot roles, unified media resolution, export
// preflight modes and timeline geometry. The regression: a
// 12s 分镜参考 card counted as shot 5 and the merged export
// silently used image animation instead of real clips.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EditorTimeline } from "../client/src/components/editor/EditorTimeline";
import { editorClips } from "../client/src/lib/studio";
import {
  isTimelineShot, resolveShotMedia, shotGenStatusOf, shotRoleOf,
  summarizeShotMedia,
} from "../client/src/lib/shot-media";
import { sortedShots } from "../client/src/lib/node-utils";
import {
  buildPreflight, defaultExportMode,
} from "../client/src/lib/export-preflight";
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

describe("时间线组件渲染 (v1.6.81 单一几何)", () => {
  test("ruler/playhead/tracks share timeToX; 12s ends last clip", () => {
    const shots = [1, 2, 3, 4].map((i) => node({
      id: i, title: `镜${i}`, genVideoUrl: "v",
      data: { duration: "3", seq: String(i), dialogue: `台词${i}` },
    }));
    const clips = editorClips(shots, shots);
    const html = renderToString(
      <EditorTimeline clips={clips} nodes={shots} total={12}
        time={12} selId={4} selType="video" readOnly={false}
        px={56} onPx={() => undefined} snap onSnap={() => undefined}
        link onLink={() => undefined} onSeek={() => undefined}
        onPick={() => undefined} onReorder={() => undefined}
        shots={shots} onUpdateShotData={() => undefined}
        onBatchShotData={() => undefined} onSplit={() => undefined}
        onDeleteClip={() => undefined} onDropNode={() => undefined}
        onTransition={() => undefined} />,
    ).replaceAll("<!-- -->", "");
    // 00:00 at x=0 (clip 1 left edge), 00:12 tick at 12*56=672,
    // playhead full-height at track-head 64 + 672 = 736.
    expect(html).toContain("left:0;");
    expect(html).toContain("left:672px");
    expect(html).toContain("left:736px");
    expect(html).toContain("00:00");
    expect(html).toContain("00:12");
    expect(html).toContain("视频轨");
    expect(html).toContain("切点转场");
    expect(html).toContain("裁剪片段 1 左边缘");
    expect(html).toContain("裁剪片段 4 右边缘");
  });
});
