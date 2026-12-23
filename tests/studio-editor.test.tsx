// Studio batch 1: editor node model + rendered tracks/actions.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EditorCardBody } from "../client/src/components/canvas/cards/EditorCardBody";
import { EditorWorkspace } from "../client/src/components/chrome/EditorWorkspace";
import {
  clampRange, editorClips, smartSubtitleUpdates,
} from "../client/src/lib/studio";
import type { CanvasNode } from "../client/src/lib/types";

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
      "视频轨", "字幕轨", "音频轨", "4 镜 · 00:12", "AI 助手",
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
    expect(html).toContain("left:88px");
    // No second timeline embedded.
    expect(html).not.toContain("更多工具");
  });
});
