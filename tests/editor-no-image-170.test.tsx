// v1.7.0 behaviour: 专业剪辑 removed; editor takes real
// video/audio/subtitles only (images never enter, never
// backfill); subtitles have no background bar; preview
// stays inside its layout cell. (Slider thumb token is
// asserted in slider-media-bottom-1682.)
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EditorWorkspace }
  from "../client/src/components/chrome/EditorWorkspace";
import { MediaPool }
  from "../client/src/components/editor/MediaPool";
import { ProgramMonitor }
  from "../client/src/components/editor/ProgramMonitor";
import {
  SUBTITLE_TEXT_SHADOW, TRACK_HEAD_W, poolItems,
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
const clipShot = node({ id: 1, title: "镜1", genVideoUrl: "v.mp4",
  thumbUrl: "poster.png",
  data: { seq: "1", duration: "3", dialogue: "大家好，我是小鹿 lumi",
    genVideoW: "720", genVideoH: "1280" } });
const missingShot = node({ id: 2, title: "镜2",
  imageUrl: "frame.png", thumbUrl: "frame.png",
  data: { seq: "2", duration: "3", firstFrameId: "9" } });
const imageNode = node({ id: 9, kind: "image", title: "首帧图",
  imageUrl: "frame.png" });
const tools = {
  edges: [], onExportSrt: () => {}, onExportAss: () => {},
  onExportEditList: () => {}, onExportStoryboardBatch: () => {},
  onGenerateShots: () => {}, onVideoGenShots: () => {},
  onAddShot: () => {}, onPreview: () => {},
  onBatchShotData: () => {}, onApplyMusic: () => {},
  onCreateFilmShots: () => {}, onDeleteClip: () => {},
};
const monitor = (sel: ReturnType<typeof editorClips>[number]) =>
  renderToString(
    <ProgramMonitor sel={sel} previewNode={null}
      aspect={{ key: "9:16", ratio: 9 / 16, width: 720,
        height: 1280, source: "first-video" }}
      fit="contain" onFit={() => undefined}
      onAspect={() => undefined} safe={false}
      onSafe={() => undefined} playing={false} time={0}
      total={3} onToggle={() => undefined}
      onSeek={() => undefined} volume={0.8}
      onVolume={() => undefined}
      videoRef={{ current: null }}
      onFullscreen={() => undefined} readOnly={false} />);

describe("专业剪辑入口已移除、预览不溢出", () => {
  test("工作区渲染无专业剪辑/回流，预览收进布局格子", () => {
    const html = renderToString(
      <EditorWorkspace shots={[clipShot, missingShot]}
        nodes={[clipShot, missingShot, imageNode]} edges={[]}
        boardName="小鹿lumi"
        editorNode={node({ id: 99, kind: "frame",
          data: { cardType: "editor" } })}
        selectedId={1} readOnly={false} mutating={false}
        canUndo canRedo onUndo={() => {}} onRedo={() => {}}
        onClose={() => {}} onSelect={() => {}} onReorder={() => {}}
        onUpdateShotData={() => {}} onUpdateNodeData={() => {}}
        onBatchShotData={() => {}} onStudioAction={() => {}}
        onExport={() => {}} onOpenAi={() => {}}
        showNotice={() => {}} tools={tools} />);
    expect(html).not.toContain("专业剪辑");
    expect(html).not.toContain("FilmCraft");
    expect(html).not.toContain("回流成片卡");
    expect(html).toContain("min-h-0 min-w-0 flex-1 overflow-hidden");
    expect(html).toContain("min-h-0 min-w-0");
    // Aspect follows the first real-video clip (9:16).
    expect(html).toContain("9:16");
    expect(TRACK_HEAD_W).toBeGreaterThanOrEqual(88);
    expect(html).toContain(`width:${TRACK_HEAD_W}px`);
  });
});

describe("图片不进剪辑、不回填", () => {
  test("素材池无图片/参考/成片页签，图片节点不入池", () => {
    const nodes = [clipShot, missingShot, imageNode,
      node({ id: 3, kind: "audio", title: "音效" }),
      node({ id: 4, data: { shotRole: "final" } }),
      node({ id: 5, data: { shotRole: "reference" } })];
    expect(poolItems(nodes, "shot").map((n) => n.id))
      .toEqual([1, 2]);
    const clips = editorClips([clipShot, missingShot], nodes);
    const html = renderToString(
      <MediaPool nodes={nodes} sel={clips[0]!} clips={clips}
        readOnly={false} onPreviewNode={() => undefined}
        onApply={() => undefined}
        onPickClip={() => undefined}
        onUpdateShotData={() => undefined} />);
    expect(html).not.toContain("视频/图片");
    expect(html).not.toContain("首帧图");
    // Missing clip: marked 缺失, its image is not a thumbnail.
    expect(html).toContain("缺失");
    expect(html).not.toContain("frame.png");
    expect(html).toContain("poster.png");
  });

  test("首帧卡不回填成片段画面，缺片段标缺失", () => {
    const clips = editorClips([missingShot],
      [missingShot, imageNode]);
    expect(clips[0]!.media.hasVideo).toBe(false);
    const html = monitor(clips[0]!);
    expect(html).toContain("缺失");
    expect(html).toContain("不用图片顶替");
    expect(html).not.toContain("frame.png");
    expect(html).not.toContain("<img");
  });
});

describe("字幕无背景条", () => {
  test("预览字幕只有文字+描边阴影，无背景色块", () => {
    const html = monitor(editorClips([clipShot], [clipShot])[0]!);
    expect(html).toContain("大家好，我是小鹿 lumi");
    expect(html).toContain("text-shadow");
    expect(SUBTITLE_TEXT_SHADOW).toContain("#000000");
    // The subtitle span carries no bg-* class.
    const at = html.indexOf('aria-label="大家好，我是小鹿 lumi"');
    const span = html.slice(html.lastIndexOf("<span", at),
      html.indexOf(">", at));
    expect(span).not.toContain("bg-");
    expect(span).toContain("max-w-[92%]");
  });

  test("导出渲染字幕描边/阴影，不画背景圆角条", () => {
    const calls: string[] = [];
    const ctx = {
      font: "", fillStyle: "", strokeStyle: "", lineWidth: 0,
      lineJoin: "", textBaseline: "", shadowColor: "",
      shadowBlur: 0, shadowOffsetY: 0,
      measureText: (t: string) => ({ width: t.length * 20 }),
      save: () => calls.push("save"),
      restore: () => calls.push("restore"),
      beginPath: () => calls.push("beginPath"),
      roundRect: () => calls.push("roundRect"),
      fill: () => calls.push("fill"),
      strokeText: () => calls.push("strokeText"),
      fillText: () => calls.push("fillText"),
    };
    drawSubtitle(
      ctx as unknown as CanvasRenderingContext2D, "周末愉快");
    expect(calls).toContain("strokeText");
    expect(calls).toContain("fillText");
    expect(calls).not.toContain("roundRect");
    expect(calls).not.toContain("fill");
    expect(ctx.shadowBlur).toBe(0);
  });
});
