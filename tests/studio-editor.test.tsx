// Studio batch 1: editor node model + rendered tracks/actions.
// v1.7.9: clip animation presets + film-export lifecycle.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EditorCardBody } from "../client/src/components/canvas/cards/EditorCardBody";
import { EditorWorkspace } from "../client/src/components/chrome/EditorWorkspace";
import {
  clampRange, editorClips, smartSubtitleUpdates,
} from "../client/src/lib/studio";
import type { CanvasNode } from "../client/src/lib/types";
import { el, flush, mount } from "./probe-harness";
import { makeNode } from "./probe-fixtures";
import {
  CLIP_ANIMS, animFieldOf, animStyleAt, clipAnimStyle,
} from "../client/src/lib/editor-anim";
import { useFilmExport } from "../client/src/hooks/useFilmExport";

const node = (patch: Partial<CanvasNode>): CanvasNode => ({
  id: 1, boardId: 1, kind: "shot", title: "镜头", x: 0, y: 0,
  w: 288, h: 300, z: 1, color: "lime", data: {},
  imageUrl: null, thumbUrl: null, genVideoUrl: null,
  createdAt: "", updatedAt: "", ...patch,
} as CanvasNode);
const shots = [
  node({ id: 1, title: "镜1", genVideoUrl: "v1.mp4", data: {
    duration: "3 秒", dialogue: "小鹿：走吧", genStatus: "已生成验收",
    genVideoKey: "k1",
  } }),
  node({ id: 2, title: "镜2", data: {
    duration: "4 秒", dialogue: "无对白", burnedText: "走吧",
  } }),
];

describe("多轨剪辑器节点", () => {
  test("片段累计时间/媒体/字幕/音频轨", () => {
    const clips = editorClips(shots, [
      ...shots,
      node({ id: 3, kind: "audio", title: "配音",
        data: { sourceShotId: "1" } }),
    ]);
    expect(clips.map((c) => [c.start, c.dur])).toEqual([[0, 3], [3, 4]]);
    expect(clips[0]?.media.label).toBe("已验收");
    expect(clips[0]?.subtitle).toBe("走吧");
    expect(clips[0]?.audio).toBe("配音");
  });
  test("智能字幕带时间且与内置文字去重", () => {
    const { updates } = smartSubtitleUpdates([
      shots[0]!,
      node({ id: 4, data: {
        duration: "3 秒", dialogue: "小鹿：走吧", burnedText: "走吧",
      } }),
    ]);
    expect(updates[0]?.data.subtitleText).toBe("走吧");
    expect(updates[0]?.data.subtitleStartSec).toBe("0.2");
    expect(updates[1]?.data.subtitleOff).toBe("1");
  });
  test("框选范围夹在片段内", () => {
    expect(clampRange(3, -1, 9)).toEqual([0, 3]);
    expect(clampRange(3, 2.8, 2.9)).toEqual([2.5, 3]);
  });
  test("剪辑器卡只作封面入口：镜数/总时长/状态/打开剪辑", () => {
    const four = [1, 2, 3, 4].map((i) => node({ id: i,
      genVideoUrl: `v${i}.mp4`,
      data: { duration: "3 秒", genStatus: "已生成验收", genVideoKey: `k${i}` } }));
    const html = renderToString(
      <EditorCardBody node={node({ kind: "frame",
        data: { cardType: "editor" } })} shots={four} nodes={four}
        readOnly={false} onAction={() => {}} onSelectShot={() => {}} />).replaceAll("<!-- -->", "");
    // 4 shots x 3s recomputed from clips = 00:12 everywhere
    for (const text of ["4 镜 · 00:12", "真视频 4", "缺失 0", "打开剪辑"])
      expect(html).toContain(text);
    expect(html).not.toContain("视频轨");
  });
  test("节拍末点为真实片段时长：4秒字段+0-3s节拍=3秒", () => {
    const clips = editorClips([
      node({ id: 1, data: { duration: "3" } }),
      node({ id: 2, data: { duration: "4 秒",
        beats: "0-0.8s 乖巧；0.8-1.8s 收起；1.8-3s 跺脚" } }),
    ], []);
    expect(clips.map((c) => c.dur)).toEqual([3, 3]);
  });
  test("独立剪辑工作区五区与三轨矩形片段", () => {
    const four = [1, 2, 3, 4].map((i) => node({ id: i,
      title: `周末短片 0${i}`,
      genVideoUrl: `v${i}.mp4`,
      data: { duration: "3 秒", dialogue: `台词${i}`,
        genStatus: "已生成验收", genVideoKey: `k${i}`,
        genVideoW: "720", genVideoH: "1280" } }));
    const ref = node({ id: 55, title: "周末短片 · 分镜参考",
      data: { shotRole: "reference", duration: "12 秒" } });
    const final = node({ id: 63, title: "周末短片 · 成片",
      data: { shotRole: "final", duration: "12 秒",
        genVideoW: "720", genVideoH: "1280" } });
    const tools = {
      edges: [], onExportSrt: () => {}, onExportAss: () => {},
      onExportEditList: () => {}, onExportStoryboardBatch: () => {},
      onGenerateShots: () => {}, onVideoGenShots: () => {},
      onAddShot: () => {}, onPreview: () => {},
      onBatchShotData: () => {}, onApplyMusic: () => {},
      onCreateFilmShots: () => {}, onDeleteClip: () => {},
    };
    const html = renderToString(
      <EditorWorkspace shots={four} nodes={[...four, ref, final]}
        edges={[]} boardName="小鹿"
        editorNode={node({ id: 99, kind: "frame",
          data: { cardType: "editor" } })}
        selectedId={1} readOnly={false} mutating={false}
        canUndo canRedo onUndo={() => {}} onRedo={() => {}}
        onClose={() => {}} onSelect={() => {}} onReorder={() => {}}
        onUpdateShotData={() => {}} onUpdateNodeData={() => {}}
        onBatchShotData={() => {}}
        onStudioAction={() => {}} onExport={() => {}}
        onOpenAi={() => {}} showNotice={() => {}}
        tools={tools} />).replaceAll("<!-- -->", "");
    for (const text of [
      "独立剪辑工作区", "返回画布", "素材区", "属性区", "多轨时间线",
      "视频轨", "字幕轨", "音频轨", "AI 剪辑",
      "安全框", "吸附", "联动", "时间线缩放", "视频属性", "字幕属性",
      "音频属性", "转场属性", "节目监视器 9:16", "完整显示",
      "素材分类 分镜", "素材分类 音频", "素材分类 文本",
      "切点转场", "波纹删除", "00:00", "00:12",
    ]) expect(html).toContain(text);
    // Reference/final/images never enter the editor pool;
    // no 专业剪辑 entry in the header.
    expect(html).not.toContain("分镜参考");
    expect(html).not.toContain("周末短片 · 成片");
    expect(html).not.toContain("专业剪辑");
    expect(html).not.toContain("素材分类 参考");
    expect(html).not.toContain("视频/图片");
    // One linear geometry: clip 1 at left:0, playhead at head+0.
    expect(html).toContain("left:0;");
    expect(html).toContain("left:104px");
    // No second timeline embedded.
    expect(html).not.toContain("更多工具");
  });
});

const shot = (id: number, data: Record<string, string> = {},
  extra: Partial<CanvasNode> = {}): CanvasNode => makeNode({
  id, kind: "shot", title: `镜${id}`,
  data: { seq: String(id), duration: "3 秒", ...data },
  imageUrl: null, thumbUrl: null, genVideoUrl: null, ...extra,
});

describe("片段动画预设", () => {
  test("预设表与字段映射", () => {
    const keys = CLIP_ANIMS.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const a of CLIP_ANIMS) {
      expect(["in", "out", "loop"]).toContain(a.phase);
      expect(a.label.length).toBeGreaterThan(0);
    }
    expect(animFieldOf("in")).toBe("clipAnimIn");
    expect(animFieldOf("out")).toBe("clipAnimOut");
    expect(animFieldOf("loop")).toBe("clipAnimLoop");
  });

  test("入场预设从偏移/透明到就位", () => {
    expect(animStyleAt("fade-in", 0).opacity).toBe(0);
    expect(animStyleAt("fade-in", 1).opacity).toBe(1);
    expect(animStyleAt("rise-in", 0).transform)
      .toBe("translateY(6%)");
    expect(animStyleAt("rise-in", 1).transform)
      .toBe("translateY(0%)");
    expect(animStyleAt("zoom-in", 0).transform)
      .toBe("scale(0.92)");
    expect(animStyleAt("zoom-in", 1).transform).toBe("scale(1)");
    expect(animStyleAt("slide-in", 0).transform)
      .toBe("translateX(-8%)");
    expect(animStyleAt("slide-in", 1).opacity).toBe(1);
    // Mid-window eases ahead of linear (ease-out).
    expect(animStyleAt("fade-in", 0.5).opacity)
      .toBeGreaterThan(0.5);
  });

  test("出场预设淡出并偏移，循环预设周期运动", () => {
    expect(animStyleAt("fade-out", 0).opacity).toBe(1);
    expect(animStyleAt("fade-out", 1).opacity).toBe(0);
    expect(animStyleAt("sink-out", 1).transform)
      .toBe("translateY(6%)");
    expect(animStyleAt("sink-out", 1).opacity).toBe(0);
    expect(animStyleAt("zoom-out", 1).transform)
      .toBe("scale(0.92)");
    expect(animStyleAt("breathe", 0.25).transform)
      .toBe("scale(1.02)");
    expect(animStyleAt("breathe", 0.25).opacity).toBe(1);
    expect(animStyleAt("float", 0.25).transform)
      .toBe("translateY(-1.5%)");
    expect(animStyleAt("pulse", 0.5).transform)
      .toBe("scale(1.04)");
    expect(animStyleAt("pulse", 0).transform).toBe("scale(1)");
  });

  test("未知/无动画是恒等，进度钳制在 0..1", () => {
    expect(animStyleAt("", 0.5))
      .toEqual({ transform: "none", opacity: 1 });
    expect(animStyleAt("不存在", 0.5).opacity).toBe(1);
    expect(animStyleAt("fade-in", -2).opacity).toBe(0);
    expect(animStyleAt("fade-in", 5).opacity).toBe(1);
  });

  test("clipAnimStyle 按入/出/循环窗口取样式", () => {
    const data = {
      clipAnimIn: "fade-in", clipAnimOut: "fade-out",
      clipAnimLoop: "breathe",
    };
    // In-window wins at the head, out-window at the tail.
    expect(clipAnimStyle(data, 0, 3).opacity).toBe(0);
    expect(clipAnimStyle(data, 3, 3).opacity).toBe(0);
    expect(clipAnimStyle(data, 2.775, 3).opacity)
      .toBeGreaterThan(0);
    // Middle: loop breathes, never fades.
    const mid = clipAnimStyle(data, 1.5, 3);
    expect(mid.opacity).toBe(1);
    expect(mid.transform).toContain("scale(");
    // Loop-only wraps every 2s; zero duration is identity-ish.
    expect(clipAnimStyle({ clipAnimLoop: "float" }, 2.5, 4)
      .transform).toBe(clipAnimStyle(
        { clipAnimLoop: "float" }, 0.5, 4).transform);
    expect(clipAnimStyle({ clipAnimLoop: "float" }, 1, 0)
      .transform).toBe("translateY(0%)");
    // Short clip: out-window skipped, in-window still applies.
    expect(clipAnimStyle({ clipAnimOut: "fade-out" }, 0.4, 0.4)
      .opacity).toBe(1);
    expect(clipAnimStyle({}, 1, 3))
      .toEqual({ transform: "none", opacity: 1 });
  });
});


describe("成片导出 useFilmExport", () => {
  const videoShot = (id: number,
    data: Record<string, string> = {}) => shot(id,
    { duration: "0.3", ...data },
    { genVideoUrl: `blob:probe/clip${id}` });

  function mountFilm(props: {
    shots: CanvasNode[]; nodes: CanvasNode[];
    edges?: { id: number; boardId: number; fromId: number;
      toId: number; label: string }[];
  }) {
    const notices: string[] = [];
    const logs: string[] = [];
    let film: ReturnType<typeof useFilmExport> | null = null;
    function Probe() {
      film = useFilmExport({
        shots: props.shots, nodes: props.nodes,
        edges: (props.edges ?? []) as never,
        boardName: "小鹿板",
        showNotice: (m: string) => notices.push(m),
        logClient: (a: string, d: string) =>
          logs.push(`${a}:${d}`),
      });
      return el("div", {});
    }
    const mounted = mount(el(Probe, {}));
    return {
      ...mounted, notices, logs,
      film: () => film as ReturnType<typeof useFilmExport>,
    };
  }

  test("无镜头不开预检；缺真视频时导出被预检拦下", async () => {
    const empty = mountFilm({ shots: [], nodes: [] });
    try {
      empty.film().openPreflight();
      empty.probe.render();
      expect(empty.film().open).toBe(false);
      expect(empty.film().preflight.canExport()).toBe(false);
      await empty.film().exportFilm();
      expect(empty.notices).toEqual([]);
      await empty.film().downloadFinal();
      expect(empty.notices).toEqual([]);
      empty.film().cancelExport();
      empty.film().close();
    } finally { empty.dispose(); }

    const missing = mountFilm({
      shots: [shot(1), videoShot(2)],
      nodes: [shot(1), videoShot(2)],
    });
    try {
      expect(missing.film().preflight.missing).toBe(1);
      missing.film().openPreflight();
      missing.probe.render();
      expect(missing.film().open).toBe(true);
      await missing.film().exportFilm();
      expect(missing.film().exporting).toBe(false);
      expect(missing.logs).toEqual([]);
      missing.film().close();
      missing.probe.render();
      expect(missing.film().open).toBe(false);
    } finally { missing.dispose(); }
  });

  test("已有成片下载：取消保存/成功/读取失败", async () => {
    const final = shot(9, { shotRole: "final" },
      { genVideoUrl: "blob:probe/final", title: "完整成片" });
    const shots = [videoShot(1)];
    const ctx = mountFilm({ shots, nodes: [...shots, final] });
    const win = (globalThis as unknown as
      Record<string, unknown>).window as Record<string, unknown>;
    try {
      expect(ctx.film().finalTitle).toBe("完整成片");
      // Picker cancelled: notice, no fetch, no file.
      win.showSaveFilePicker = () =>
        Promise.reject(new DOMException("x", "AbortError"));
      await ctx.film().downloadFinal();
      expect(ctx.notices.at(-1)).toContain("已取消保存");
      // Picker chosen + fetch ok: writes through the handle.
      let written: unknown = null;
      win.showSaveFilePicker = () => Promise.resolve({
        name: "成片.mp4",
        createWritable: () => Promise.resolve({
          write: (b: unknown) => { written = b; },
          close: () => Promise.resolve(),
        }),
      });
      const g = globalThis as unknown as
        Record<string, unknown>;
      const realFetch = g.fetch;
      g.fetch = async () => new Response(
        new Blob(["mp4"], { type: "video/mp4" }),
        { status: 200 });
      await ctx.film().downloadFinal();
      expect(written).toBeInstanceOf(Blob);
      expect(ctx.notices.at(-1)).toContain("已有完整成片");
      // Fetch failure surfaces the status, writes nothing.
      written = null;
      g.fetch = async () => new Response("no", { status: 404 });
      await ctx.film().downloadFinal();
      expect(ctx.notices.at(-1)).toContain("404");
      expect(written).toBeNull();
      g.fetch = realFetch;
    } finally {
      delete win.showSaveFilePicker;
      ctx.dispose();
    }
  });

  test("合并导出真视频成片并报进度与日志", async () => {
    const shots = [videoShot(1), videoShot(2)];
    const audio = makeNode({
      id: 5, kind: "audio", title: "配音",
      data: { duration: "0.3" },
      imageUrl: "blob:probe/voice",
    });
    const ctx = mountFilm({
      shots, nodes: [...shots, audio],
      edges: [{ id: 1, boardId: 1, fromId: 1, toId: 5,
        label: "" }],
    });
    try {
      expect(ctx.film().preflight.canExport()).toBe(true);
      ctx.film().openPreflight();
      ctx.probe.render();
      expect(ctx.film().open).toBe(true);
      await ctx.film().exportFilm();
      await flush();
      ctx.probe.render();
      expect(ctx.film().exporting).toBe(false);
      expect(ctx.film().open).toBe(false);
      expect(ctx.logs.join(" ")).toContain("合并导出成片");
      expect(ctx.notices.join(" ")).toContain("真视频 2 镜");
    } finally { ctx.dispose(); }
  }, 60000);

  test("合并导出取消保存不启动编码", async () => {
    const shots = [videoShot(1)];
    const ctx = mountFilm({ shots, nodes: shots });
    const win = (globalThis as unknown as
      Record<string, unknown>).window as Record<string, unknown>;
    try {
      win.showSaveFilePicker = () =>
        Promise.reject(new DOMException("x", "AbortError"));
      await ctx.film().exportFilm();
      expect(ctx.film().exporting).toBe(false);
      expect(ctx.notices.at(-1)).toContain("已取消保存");
      expect(ctx.logs).toEqual([]);
    } finally {
      delete win.showSaveFilePicker;
      ctx.dispose();
    }
  });

  test("合并导出读取失败报错并复位状态", async () => {
    const shots = [videoShot(1)];
    const ctx = mountFilm({ shots, nodes: shots });
    const g = globalThis as unknown as Record<string, unknown>;
    const realFetch = g.fetch;
    try {
      g.fetch = async () => new Response("no", { status: 500 });
      await ctx.film().exportFilm();
      await flush();
      ctx.probe.render();
      expect(ctx.film().exporting).toBe(false);
      expect(ctx.notices.length).toBeGreaterThan(0);
      expect(ctx.logs).toEqual([]);
    } finally {
      g.fetch = realFetch;
      ctx.dispose();
    }
  }, 60000);
});
