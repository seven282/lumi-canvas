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
import { buildPreflight }
  from "../client/src/lib/export-preflight";
import type { CanvasNode } from "../client/src/lib/types";
import {
  FakeElement, dispatchWindowEvent, el, mount, triggerMutations,
} from "./probe-harness";
import { makeNode } from "./probe-fixtures";
import { usePlayback } from "../client/src/hooks/usePlayback";
import { useMenuArrowKeys } from
  "../client/src/hooks/useMenuArrowKeys";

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

describe("导出预检只认真视频 (v1.7.0)", () => {
  const shots = [1, 2, 3, 4].map((i) => ({
    id: i, title: `镜${i}`, data: { duration: "3" },
  }));
  const mediaOf = (videos: number) => shots.map((s, i) =>
    resolveShotMedia(node({
      id: s.id,
      genVideoUrl: i < videos ? "v" : null,
      data: { duration: "3" },
    }), "i.png"));

  test("all-video board exports", () => {
    const pf = buildPreflight(shots, mediaOf(4));
    expect(pf.video).toBe(4);
    expect(pf.missing).toBe(0);
    expect(pf.totalSec).toBe(12);
    expect(pf.canExport()).toBe(true);
  });

  test("missing clip is 缺失 and blocks — image never substitutes", () => {
    const pf = buildPreflight(shots, mediaOf(3));
    expect(pf.canExport()).toBe(false);
    expect(pf.blockers.map((r) => r.shotId)).toEqual([4]);
    expect(pf.rows[3]!.use).toBe("missing");
    expect(pf.missing).toBe(1);
  });

  test("no media at all blocks export", () => {
    const pf = buildPreflight(shots, shots.map(() =>
      resolveShotMedia(node({ data: { duration: "3" } }), null)));
    expect(pf.canExport()).toBe(false);
    expect(pf.missing).toBe(4);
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
    // playhead full-height at track-head 104 + 672 = 776.
    expect(html).toContain("left:0;");
    expect(html).toContain("left:672px");
    expect(html).toContain("left:776px");
    expect(html).toContain("00:00");
    expect(html).toContain("00:12");
    expect(html).toContain("视频轨");
    expect(html).toContain("切点转场");
    expect(html).toContain("裁剪片段 1 左边缘");
    expect(html).toContain("裁剪片段 4 右边缘");
  });
});

const shot = (id: number, data: Record<string, string> = {},
  extra: Partial<CanvasNode> = {}): CanvasNode => makeNode({
  id, kind: "shot", title: `镜${id}`,
  data: { seq: String(id), duration: "3 秒", ...data },
  imageUrl: null, thumbUrl: null, genVideoUrl: null, ...extra,
});

describe("播放时钟 usePlayback", () => {
  const clip = (id: number, start: number, dur: number,
    kind: string) => ({
    shot: shot(id), index: id - 1, start, dur,
    media: { kind }, subtitle: "", audio: "",
  });

  test("seek 钳制/切镜/同步视频元素，toggle 播放暂停与到尾重播", async () => {
    const clips = [clip(1, 0, 3, "video"), clip(2, 3, 3, "video")];
    const seen: number[] = [];
    let pb: ReturnType<typeof usePlayback> | null = null;
    function Probe() {
      pb = usePlayback(clips as never, 6,
        (id: number) => seen.push(id));
      return el("div", {});
    }
    const { probe, dispose } = mount(el(Probe, {}));
    try {
      const run = () => pb as ReturnType<typeof usePlayback>;
      const video = {
        currentTime: 0, readyState: 4, paused: true,
        ended: false, plays: 0, pauses: 0,
        play() { this.plays++; this.paused = false;
          return Promise.resolve(); },
        pause() { this.pauses++; this.paused = true; },
      };
      run().videoRef.current = video as never;
      run().seek(4.5);
      probe.render();
      expect(run().time).toBe(4.5);
      expect(seen).toContain(2);
      expect(video.currentTime).toBe(1.5);
      run().seek(99);
      probe.render();
      expect(run().time).toBe(6);
      run().seek(-5);
      probe.render();
      expect(run().time).toBe(0);
      // Toggle from the end restarts at zero and plays.
      run().seek(6);
      probe.render();
      run().toggle();
      probe.render();
      expect(run().playing).toBe(true);
      expect(run().time).toBe(0);
      expect(video.plays).toBeGreaterThan(0);
      run().toggle();
      probe.render();
      expect(run().playing).toBe(false);
      expect(video.pauses).toBeGreaterThan(0);
    } finally { dispose(); }
  });

  test("rAF 步进：视频时钟为准、切镜通知、到尾停", async () => {
    const clips = [clip(1, 0, 3, "video"), clip(2, 3, 3, "image")];
    const seen: number[] = [];
    let pb: ReturnType<typeof usePlayback> | null = null;
    function Probe() {
      pb = usePlayback(clips as never, 6,
        (id: number) => seen.push(id));
      return el("div", {});
    }
    const { probe, dispose } = mount(el(Probe, {}));
    const g = globalThis as unknown as Record<string, unknown>;
    const realRaf = g.requestAnimationFrame;
    const frames: ((t: number) => void)[] = [];
    g.requestAnimationFrame = (cb: (t: number) => void) => {
      frames.push(cb);
      return frames.length;
    };
    try {
      const run = () => pb as ReturnType<typeof usePlayback>;
      const video = {
        currentTime: 1, readyState: 4, paused: false,
        ended: false, plays: 0, pauses: 0,
        play() { this.plays++; this.paused = false;
          return Promise.resolve(); },
        pause() { this.pauses++; this.paused = true; },
      };
      run().videoRef.current = video as never;
      const stepFrame = (t: number) => {
        const cb = frames.shift();
        expect(cb).toBeDefined();
        cb?.(t);
        probe.render();
      };
      run().toggle();
      probe.render();
      expect(run().playing).toBe(true);
      const t0 = performance.now();
      // Video clock says 1s into clip 1.
      stepFrame(t0 + 16);
      expect(run().time).toBeCloseTo(1, 5);
      // Same 20fps bucket, same clip: clock advances silently.
      stepFrame(t0 + 17);
      expect(run().time).toBeCloseTo(1, 5);
      // Video ends: jump to clip end, notify clip 2, play it.
      video.ended = true;
      video.currentTime = 2.99;
      stepFrame(t0 + 32);
      expect(seen).toContain(2);
      expect(run().time).toBeGreaterThanOrEqual(3);
      // Image clip advances by rAF delta to the end and stops.
      // (First queued frame is the clip-change play() call.)
      video.ended = false;
      frames.shift()?.(t0 + 48);
      stepFrame(t0 + 32 + 3100);
      expect(run().playing).toBe(false);
      expect(run().time).toBe(6);
      expect(video.pauses).toBeGreaterThan(0);
    } finally {
      g.requestAnimationFrame = realRaf;
      dispose();
    }
  });
});

describe("菜单方向键 useMenuArrowKeys", () => {
  test("方向键在菜单内循环聚焦，Home/End 跳首尾", async () => {
    function Probe() {
      useMenuArrowKeys();
      return el("div", {});
    }
    const { dispose } = mount(el(Probe, {}));
    try {
      const doc = (globalThis as unknown as
        Record<string, unknown>).document as Record<string, unknown>;
      const menu = new FakeElement("div");
      menu.setAttribute("role", "menu");
      const items = [0, 1, 2].map(() => {
        const item = new FakeElement("button");
        item.setAttribute("role", "menuitem");
        item.focus = () => { doc.activeElement = item; };
        menu.appendChild(item);
        return item;
      });
      (menu as unknown as Record<string, unknown>)
        .querySelectorAll = () => items;
      const target = items[0] as FakeElement;
      const key = (k: string, init: Record<string, unknown> = {}) =>
        dispatchWindowEvent("keydown",
          { key: k, target, ...init });
      doc.activeElement = items[0];
      key("ArrowDown");
      expect(doc.activeElement).toBe(items[1]);
      key("ArrowDown");
      expect(doc.activeElement).toBe(items[2]);
      key("ArrowDown"); // wraps
      expect(doc.activeElement).toBe(items[0]);
      key("ArrowUp"); // wraps back
      expect(doc.activeElement).toBe(items[2]);
      key("Home");
      expect(doc.activeElement).toBe(items[0]);
      key("End");
      expect(doc.activeElement).toBe(items[2]);
      // Modifier combos and non-menu targets are left alone.
      key("ArrowDown", { metaKey: true });
      expect(doc.activeElement).toBe(items[2]);
      dispatchWindowEvent("keydown",
        { key: "ArrowDown", target: new FakeElement("div") });
      expect(doc.activeElement).toBe(items[2]);
      // Empty menu: no crash, no focus change.
      const empty = new FakeElement("div");
      empty.setAttribute("role", "menu");
      (empty as unknown as Record<string, unknown>)
        .querySelectorAll = () => [];
      const orphan = new FakeElement("button");
      empty.appendChild(orphan);
      dispatchWindowEvent("keydown",
        { key: "ArrowDown", target: orphan });
      expect(doc.activeElement).toBe(items[2]);
    } finally { dispose(); }
  });

  test("键盘打开菜单自动聚焦首项，关闭后焦点回触发钮", async () => {
    function Probe() {
      useMenuArrowKeys();
      return el("div", {});
    }
    const { dispose } = mount(el(Probe, {}));
    try {
      const doc = (globalThis as unknown as
        Record<string, unknown>).document as Record<string, unknown>;
      const trigger = new FakeElement("button");
      let triggerFocused = 0;
      trigger.focus = () => {
        triggerFocused++;
        doc.activeElement = trigger;
      };
      (trigger as unknown as Record<string, unknown>)
        .isConnected = true;
      const menu = new FakeElement("div");
      menu.setAttribute("role", "menu");
      const items = [0, 1].map(() => {
        const item = new FakeElement("button");
        item.setAttribute("role", "menuitem");
        item.focus = () => { doc.activeElement = item; };
        menu.appendChild(item);
        return item;
      });
      (menu as unknown as Record<string, unknown>)
        .querySelectorAll = () => items;
      // Menu nested inside an added wrapper node.
      const wrapper = new FakeElement("div");
      wrapper.appendChild(menu);
      (wrapper as unknown as Record<string, unknown>)
        .querySelectorAll = () => [menu];
      // Keyboard-opened: first item takes focus, trigger kept.
      dispatchWindowEvent("keydown",
        { key: "Tab", target: trigger });
      doc.activeElement = trigger;
      triggerMutations([{
        addedNodes: [wrapper], removedNodes: [],
      }]);
      expect(doc.activeElement).toBe(items[0]);
      // Close while focus is inside: focus returns to trigger.
      triggerMutations([{
        addedNodes: [], removedNodes: [wrapper],
      }]);
      expect(triggerFocused).toBeGreaterThan(0);
      expect(doc.activeElement).toBe(trigger);
      // Non-element mutation nodes are ignored.
      triggerMutations([{
        addedNodes: [{ nodeType: 3 }],
        removedNodes: [{ nodeType: 3 }],
      }]);
      expect(doc.activeElement).toBe(trigger);
    } finally { dispose(); }
  });
});

