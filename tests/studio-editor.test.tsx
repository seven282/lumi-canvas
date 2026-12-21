// Studio batch 1: editor node model + rendered tracks/actions.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EditorCardBody } from "../client/src/components/canvas/cards/EditorCardBody";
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
  test("渲染预览/标尺/三轨/片段动作", () => {
    const html = renderToString(
      <EditorCardBody node={node({ kind: "frame",
        data: { cardType: "editor" } })} shots={shots} nodes={shots}
        readOnly={false} onAction={() => {}} onSelectShot={() => {}} />);
    for (const text of [
      "多轨剪辑器", "智能字幕", "全屏编辑", "时间标尺",
      "视频轨", "字幕轨", "音频轨", "重拍", "换素材",
      "按台词字幕", "分离音频", "框选重生成", "播放预览",
    ]) expect(html).toContain(text);
  });
});
