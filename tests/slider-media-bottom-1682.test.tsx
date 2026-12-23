// v1.6.82: dense sliders, honest video states, bottom coexistence.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { Slider } from "../client/src/components/ui/Toggles";
import { Minimap } from "../client/src/components/panels/Minimap";
import { editorClips } from "../client/src/lib/studio";
import {
  resolveShotMedia, summarizeShotMedia,
} from "../client/src/lib/shot-media";
import type { CanvasNode } from "../client/src/lib/types";
import { read } from "./source-read";

const node = (patch: Partial<CanvasNode>): CanvasNode => ({
  id: 1, boardId: 1, kind: "shot", title: "镜", x: 0, y: 0,
  w: 288, h: 300, z: 1, color: "lime", data: { duration: "3" },
  imageUrl: null, thumbUrl: null, genVideoUrl: null,
  createdAt: "", updatedAt: "", ...patch,
} as CanvasNode);

describe("真视频状态拆分", () => {
  test("只有 key 无 URL 不是真视频，不标已验收", () => {
    const m = resolveShotMedia(node({
      data: { duration: "3", genVideoKey: "gen-video/1.mp4",
        genStatus: "已生成验收" },
    }), "poster.png");
    expect(m.state).toBe("key-unresolved");
    expect(m.hasVideo).toBe(false);
    expect(m.label).toBe("视频地址未解析");
    expect(m.url).toBe("poster.png");
  });
  test("key 未解析回退导入视频", () => {
    const m = resolveShotMedia(node({
      data: { duration: "3", genVideoKey: "gen-video/1.mp4",
        importedVideoUrl: "https://x/v.mp4" },
    }), "poster.png");
    expect(m).toMatchObject({ state: "video-ready",
      source: "imported", hasVideo: true, url: "https://x/v.mp4" });
  });
  test("URL 非空才 video-ready；图片/缺失分开", () => {
    expect(resolveShotMedia(node({ genVideoUrl: "blob:v",
      data: { duration: "3", genStatus: "已生成验收" } })).state)
      .toBe("video-ready");
    expect(resolveShotMedia(node({ genVideoUrl: "  " }), "p.png").state)
      .toBe("image-animation");
    expect(resolveShotMedia(node({}), null).state).toBe("missing");
    const sum = summarizeShotMedia([
      resolveShotMedia(node({ data: { duration: "3",
        genVideoKey: "k" } }), "p.png"),
      resolveShotMedia(node({ genVideoUrl: "v" })),
    ]);
    expect(sum).toMatchObject({ video: 1, unresolved: 1, image: 1 });
  });
  test("editorClips 不回填关联首帧图片", () => {
    const frame = node({ id: 9, kind: "image",
      imageUrl: "frame.png", thumbUrl: "frame-t.png" });
    const shot = node({ id: 2,
      data: { duration: "3", firstFrameId: "9" } });
    const clips = editorClips([shot], [shot, frame]);
    expect(clips[0]!.media.poster).toBeNull();
    expect(clips[0]!.media.hasVideo).toBe(false);
  });
});

describe("滑杆 dense 与固定宽度", () => {
  test("dense 类、w-20 不被 flex-1 覆盖", () => {
    const dense = renderToString(
      <Slider dense label="音量" value={1} className="w-20"
        onChange={() => undefined} />);
    expect(dense).toMatch(/ui-slider-dense/);
    expect(dense).toMatch(/shrink-0 w-20/);
    expect(dense).not.toMatch(/flex-1/);
    const plain = renderToString(
      <Slider label="时长" value={1} onChange={() => undefined} />);
    expect(plain).toMatch(/flex-1/);
    expect(plain).not.toMatch(/ui-slider-dense/);
  });
  test("令牌与粗指针排除 range", () => {
    const tokens = read("client/src/styles/tokens.css");
    expect(tokens).toMatch(/--slider-thumb: 12px; --slider-thumb-dense: 12px/);
    const chrome = read("client/src/styles/chrome.css");
    expect(chrome).toMatch(/input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="range"\]\)/);
    const forms = read("client/src/styles/components-forms.css");
    expect(forms).toMatch(/var\(--slider-thumb-size\)/);
    expect(forms).not.toMatch(/height: var\(--s5\)/);
  });
});

describe("AI 底部锚定与共存", () => {
  test("CSS 无右侧栏断点，桌面底部右侧限宽", () => {
    const chrome = read("client/src/styles/chrome.css");
    const sheet = chrome.slice(chrome.indexOf(".ai-sheet"));
    expect(sheet).not.toMatch(/orientation: landscape|top: var\(--chrome-content-top\)/);
    expect(sheet).toMatch(/@media \(min-width: 640px\)[\s\S]*bottom: var\(--chrome-bottom\)/);
    expect(sheet).not.toMatch(/margin-left: calc\(var\(--spacing\) \* 31\)/);
  });
  test("小地图 raised 时在抽屉之上", () => {
    const html = renderToString(
      <Minimap raised nodes={[node({})]} canvasW={800} canvasH={600}
        viewport={{ x: 0, y: 0, k: 1 }} selectedId={null}
        selectedIds={[]} onJump={() => undefined}
        onZoom={() => undefined} onClose={() => undefined} />);
    expect(html).toMatch(/z-dialog/);
    expect(html).toMatch(/小地图/);
  });
});
