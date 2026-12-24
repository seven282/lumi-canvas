// v1.7.1 editor layout: five fixed zones, pinned inspector
// tabs, one aspect control, subtitle safe area, timeline
// fit-all against measured width, equal-duration equal-width
// clips, media-pool list rows. Behaviour, not snapshots.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EditorWorkspace }
  from "../client/src/components/chrome/EditorWorkspace";
import { EditorInspector }
  from "../client/src/components/editor/EditorInspector";
import { EditorTimeline }
  from "../client/src/components/editor/EditorTimeline";
import { MediaPool }
  from "../client/src/components/editor/MediaPool";
import { ProgramMonitor }
  from "../client/src/components/editor/ProgramMonitor";
import {
  clipRect, fitPxPerSec, rulerTicks, stageBoxSize,
  subtitleBottomPct, TIMELINE_END_PAD, TRACK_HEAD_W,
} from "../client/src/lib/editor-model";
import { drawSubtitle } from "../client/src/lib/film-export";
import { editorClips } from "../client/src/lib/studio";
import type { CanvasNode } from "../client/src/lib/types";

const node = (patch: Partial<CanvasNode>): CanvasNode => ({
  id: 1, boardId: 1, kind: "shot", title: "镜", x: 0, y: 0,
  w: 288, h: 300, z: 1, color: "lime", data: {},
  imageUrl: null, thumbUrl: null, genVideoUrl: null,
  createdAt: "", updatedAt: "", ...patch,
} as CanvasNode);
const shots = [1, 2, 3, 4].map((i) => node({
  id: i, title: `周末短片 0${i} · 打招呼（图生视频）`,
  genVideoUrl: `v${i}.mp4`, thumbUrl: `p${i}.png`,
  data: { seq: String(i), duration: "3",
    dialogue: "周末愉快，lumi 先去玩啦",
    genVideoW: "720", genVideoH: "1280" },
}));
const tools = {
  edges: [], onExportSrt: () => {}, onExportAss: () => {},
  onExportEditList: () => {}, onExportStoryboardBatch: () => {},
  onGenerateShots: () => {}, onVideoGenShots: () => {},
  onAddShot: () => {}, onPreview: () => {},
  onBatchShotData: () => {}, onApplyMusic: () => {},
  onCreateFilmShots: () => {}, onDeleteClip: () => {},
};
const workspace = () => renderToString(
  <EditorWorkspace shots={shots} nodes={shots} edges={[]}
    boardName="小鹿lumi"
    editorNode={node({ id: 99, kind: "frame",
      data: { cardType: "editor", projectAspect: "16:9" } })}
    selectedId={4} readOnly={false} mutating={false}
    canUndo canRedo onUndo={() => {}} onRedo={() => {}}
    onClose={() => {}} onSelect={() => {}} onReorder={() => {}}
    onUpdateShotData={() => {}} onUpdateNodeData={() => {}}
    onBatchShotData={() => {}} onStudioAction={() => {}}
    onExport={() => {}} onOpenAi={() => {}}
    showNotice={() => {}} tools={tools} />);

describe("时间线适应全部真适应", () => {
  test("12 秒全长在实测宽度内完整可见，含轨道头与末尾留白", () => {
    for (const avail of [1208, 800, 390]) {
      const px = fitPxPerSec(12, avail)!;
      expect(px).toBeGreaterThan(0);
      expect(TRACK_HEAD_W + 12 * px + TIMELINE_END_PAD)
        .toBeLessThanOrEqual(avail);
    }
    // Long timelines fit below the old 16px/s floor.
    expect(fitPxPerSec(120, 800)!).toBeLessThan(16);
    expect(fitPxPerSec(0, 800)).toBeNull();
    expect(fitPxPerSec(12, 50)).toBeNull();
  });

  test("等时长等宽，标尺刻度与片段起点对齐", () => {
    const px = fitPxPerSec(12, 1208)!;
    const widths = [0, 3, 6, 9].map((s) => clipRect(s, 3, px).width);
    expect(new Set(widths).size).toBe(1);
    const ticks = rulerTicks(12, px);
    expect(ticks[ticks.length - 1]).toEqual({ t: 12, x: 12 * px });
    for (const s of [0, 3, 6, 9])
      expect(clipRect(s, 3, px).left).toBe(s * px);
  });

  test("时间线渲染：末刻度、播放头、单行截断、无波形长文案", () => {
    const clips = editorClips(shots, shots);
    const px = fitPxPerSec(12, 1208)!;
    const html = renderToString(
      <EditorTimeline clips={clips} nodes={shots} total={12}
        time={12} selId={4} selType="video" readOnly={false}
        px={px} onPx={() => {}} snap link
        onSnap={() => {}} onLink={() => {}}
        onSeek={() => {}} onPick={() => {}} onReorder={() => {}}
        shots={shots} onUpdateShotData={() => {}}
        onBatchShotData={() => {}} onSplit={() => {}}
        onDeleteClip={() => {}} onDropNode={() => {}}
        onTransition={() => {}} />);
    expect(html).toContain("00:12");
    expect(html).toContain("translateX(-100%)");
    expect(html).toContain('data-testid="playhead"');
    expect(html).toContain(`left:${TRACK_HEAD_W + 12 * px}px`);
    expect(html).not.toContain("无波形数据");
    expect(html).toContain("truncate whitespace-nowrap");
    expect(html).toContain("适应全部");
    // No hard-coded 720px fit guess left in the render path.
    expect(html).not.toContain("720 / total");
  });
});

describe("五区布局收口与面板折叠", () => {
  test("左右窄栏可折叠，中区与时间线不溢出", () => {
    const html = workspace();
    expect(html).toContain('aria-label="折叠素材区"');
    expect(html).toContain('aria-label="折叠属性区"');
    expect(html).toContain("width:208px");
    expect(html).toContain("width:240px");
    expect(html).toContain("拖动调整素材区宽度");
    expect(html).toContain("min-h-0 min-w-0 flex-1 overflow-hidden");
    expect(html).not.toContain("专业剪辑");
  });

  test("检查器页签吸顶在滚动区外，按钮分组两列", () => {
    const clips = editorClips(shots, shots);
    const html = renderToString(
      <EditorInspector sel={clips[3]!} selType="video"
        onSelType={() => {}} readOnly={false} time={12}
        onUpdateShotData={() => {}} onStudioAction={() => {}}
        onDeleteClip={() => {}} onOpenTools={() => {}} />);
    const tabsAt = html.indexOf('aria-label="属性类型"');
    const scrollAt = html.indexOf("overflow-y-auto");
    expect(tabsAt).toBeGreaterThan(-1);
    expect(scrollAt).toBeGreaterThan(tabsAt);
    expect(html).toContain("shrink-0 px-2 pt-2");
    expect(html).toContain("grid grid-cols-4 gap-1");
    expect(html).toContain("truncate pt-1.5");
    // First slider row label lives in tooltip/aria (icon chrome).
    expect(html).toContain("时长（秒）");
  });
});

describe("预览：比例唯一、填高、字幕安全区", () => {
  test("舞台按限制维度填满", () => {
    // Height-limited: vertical clip frame fills stage height.
    expect(stageBoxSize(900, 500, 9 / 16).h).toBe(500);
    // Width-limited 16:9: fills width, height from ratio.
    const box = stageBoxSize(800, 600, 16 / 9);
    expect(box.w).toBe(800);
    expect(box.h).toBeCloseTo(450);
    expect(stageBoxSize(0, 600, 1)).toEqual({ w: 0, h: 0 });
  });

  test("画幅控制只出现一处分组", () => {
    const html = workspace();
    expect(html.split('aria-label="项目画幅"').length - 1).toBe(1);
    for (const key of ["9:16", "3:4", "1:1", "4:3", "16:9"])
      expect(html.split(`aria-label="画幅 ${key}"`).length - 1)
        .toBe(1);
  });

  test("字幕进安全区、深描边、无背景条", () => {
    expect(subtitleBottomPct({})).toBe(8);
    expect(subtitleBottomPct({ subtitleBottomPct: "3" })).toBe(6);
    expect(subtitleBottomPct({ subtitleBottomPct: "20" })).toBe(20);
    const clips = editorClips(shots, shots);
    const html = renderToString(
      <ProgramMonitor sel={clips[3]!} previewNode={null}
        aspect={{ key: "16:9", ratio: 16 / 9, width: 0,
          height: 0, source: "stored" }}
        fit="contain" onFit={() => {}} onAspect={() => {}}
        safe={false} onSafe={() => {}} playing={false}
        time={12} total={12} onToggle={() => {}}
        onSeek={() => {}} volume={0.8} onVolume={() => {}}
        videoRef={{ current: null }}
        onFullscreen={() => {}} readOnly={false} />);
    const at = html.indexOf("bottom:8%");
    const span = html.slice(html.lastIndexOf("<span", at), at + 20);
    expect(span).toContain("bottom:8%");
    expect(span).toContain("text-shadow");
    expect(span).not.toContain("bg-");
  });

  test("导出字幕同安全区同描边，不画背景条", () => {
    const drawn: [string, number, number][] = [];
    const ctx = {
      font: "", fillStyle: "", strokeStyle: "", lineWidth: 0,
      lineJoin: "", textBaseline: "", shadowColor: "",
      shadowBlur: 0, shadowOffsetY: 0,
      measureText: (t: string) => ({ width: t.length * 20 }),
      save: () => {}, restore: () => {},
      beginPath: () => {}, roundRect: () => {}, fill: () => {},
      strokeText: (t: string, x: number, y: number) =>
        drawn.push([t, x, y]),
      fillText: () => {},
    };
    drawSubtitle(
      ctx as unknown as CanvasRenderingContext2D, "周末愉快");
    // Bottom edge at 8% of 1280, text centre 22px above it.
    expect(drawn[0]![2]).toBeCloseTo(1280 * 0.92 - 22);
    expect(ctx.lineWidth).toBeGreaterThanOrEqual(11);
  });
});

describe("左侧分镜缩略图网格单行名", () => {
  test("缩略图网格+时长角标+单行名截断", () => {
    const clips = editorClips(shots, shots);
    const html = renderToString(
      <MediaPool nodes={shots} sel={clips[3]!} clips={clips}
        readOnly={false} onPreviewNode={() => {}}
        onApply={() => {}} onPickClip={() => {}}
        onUpdateShotData={() => {}} />);
    expect(html).toContain("grid grid-cols-2 gap-1.5");
    expect(html).toContain("block truncate px-1.5 pt-1 text-xs");
    expect(html).toContain("h-14 w-full object-cover");
    expect(html).toContain('data-tooltip-text="分镜"');
    expect(html).toContain("p1.png");
  });
});

import { autoProps, el, mount } from "./probe-harness";
import { commonProps, seedQueries } from "./probe-fixtures";
import { overridesFor } from "./probe-variants";

describe("五区交互（探针挂载）", () => {
  test("左右面板可折叠展开，检查器页签可切换，时间线适应全部", async () => {
    const { probe, dispose } = mount(
      <EditorWorkspace shots={shots} nodes={shots} edges={[]}
        boardName="小鹿lumi"
        editorNode={node({ id: 99, kind: "frame",
          data: { cardType: "editor", projectAspect: "16:9" } })}
        selectedId={4} readOnly={false} mutating={false}
        canUndo canRedo onUndo={() => {}} onRedo={() => {}}
        onClose={() => {}} onSelect={() => {}} onReorder={() => {}}
        onUpdateShotData={() => {}} onUpdateNodeData={() => {}}
        onBatchShotData={() => {}} onStudioAction={() => {}}
        onExport={() => {}} onOpenAi={() => {}}
        showNotice={() => {}} tools={tools} />, seedQueries);
    try {
      expect(probe.renderErrors).toEqual([]);
      const byLabel = (label: string) => (h: { props: Record<string, unknown> }) =>
        h.props["aria-label"] === label;
      expect(await probe.fire(byLabel("折叠素材区"))).toBe(true);
      expect(probe.findHost(byLabel("展开素材区"))).toBeTruthy();
      expect(String(probe.findHost(byLabel("素材区"))?.props.className))
        .toContain("md:hidden");
      expect(await probe.fire(byLabel("展开素材区"))).toBe(true);
      expect(await probe.fire(byLabel("折叠属性区"))).toBe(true);
      expect(probe.findHost(byLabel("展开属性区"))).toBeTruthy();
      expect(await probe.fire(byLabel("展开属性区"))).toBe(true);
      // Inspector tabs pinned and switchable.
      expect(await probe.fire(byLabel("字幕属性"))).toBe(true);
      expect(probe.findHost(byLabel("字幕文本"))).toBeTruthy();
      expect(await probe.fire(byLabel("适应全部时间线"))).toBe(true);
      expect(probe.text()).toContain("00:12");
      for (const tab of ["音频属性", "转场属性", "视频属性"])
        expect(await probe.fire(byLabel(tab))).toBe(true);
      expect(await probe.fire(byLabel("画幅 9:16"))).toBe(true);
      // Aspect persists through onUpdateNodeData (noop here),
      // so the derived frame stays at the stored 16:9.
      expect(probe.findHost(byLabel("节目监视器 16:9"))).toBeTruthy();
      expect(await probe.fire(byLabel("画面适配 填满裁切")))
        .toBe(true);
      for (const label of ["素材分类 音频", "素材分类 文本",
        "素材分类 分镜"])
        await probe.fire(byLabel(label));
      expect(probe.handlerErrors).toEqual([]);
    } finally {
      dispose();
    }
  });

  test("编辑器五组件富状态触发全部交互无错误", async () => {
    const cases: [string, unknown][] = [
      ["EditorWorkspace", EditorWorkspace],
      ["EditorTimeline", EditorTimeline],
      ["EditorInspector", EditorInspector],
      ["MediaPool", MediaPool],
      ["ProgramMonitor", ProgramMonitor],
    ];
    for (const [name, component] of cases) {
      const { props } = autoProps({
        ...commonProps(), ...overridesFor(name),
      });
      const { probe, dispose } = mount(
        el(component, props), seedQueries);
      try {
        expect(probe.renderErrors).toEqual([]);
        await probe.fireAll(3);
        expect(probe.handlerErrors).toEqual([]);
        expect(probe.renderErrors).toEqual([]);
      } finally {
        dispose();
      }
    }
  });
  test("检查器四页签与素材池六分类逐个挂载触发", async () => {
    const clips = editorClips(shots, shots);
    for (const selType of ["video", "subtitle", "audio", "trans"]) {
      const { props } = autoProps({
        ...commonProps(), ...overridesFor("EditorInspector"),
        sel: clips[3], selType, readOnly: false, time: 1,
      });
      const { probe, dispose } = mount(
        el(EditorInspector, props), seedQueries);
      try {
        expect(probe.renderErrors).toEqual([]);
        await probe.fireAll(2);
        expect(probe.handlerErrors).toEqual([]);
      } finally {
        dispose();
      }
    }
    const { props } = autoProps({
      ...commonProps(), ...overridesFor("MediaPool"),
      nodes: shots, sel: clips[3], clips, readOnly: false,
    });
    const pool = mount(el(MediaPool, props), seedQueries);
    try {
      for (const label of ["分镜", "音频", "文本", "转场",
        "特效/滤镜", "调节"]) {
        await pool.probe.fire(
          (h) => h.props["aria-label"] === `素材分类 ${label}`);
        await pool.probe.fireAll(1);
      }
      expect(pool.probe.handlerErrors).toEqual([]);
      expect(pool.probe.renderErrors).toEqual([]);
    } finally {
      pool.dispose();
    }
  });

});
