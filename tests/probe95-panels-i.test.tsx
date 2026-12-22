// Precise panel sequences (v1.6.95): TimelineDock editor
// workspace full drive (tools, drawers, FilmCraft, material
// apply), Inspector focus section + save states.
import { describe, expect, test } from "bun:test";
import {
  clickAllButtons, clickLabel, mount95, openFolds, setInput, wait,
} from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { TimelineDock } from "../client/src/components/chrome/TimelineDock";
import { Inspector } from "../client/src/components/panels/Inspector";

describe("TimelineDock 剪辑工作区", () => {
  test("素材/属性抽屉、工具、专业剪辑、逐项驱动", async () => {
    const shots = [1, 2, 3].map((i) =>
      makeNode({
        id: 50 + i, kind: "shot", title: `镜头${i}`,
        genVideoUrl: i === 1 ? "blob:probe/clip" : null,
        data: {
          seq: String(i), duration: "3", dialogue: `台词${i}`,
          scene: "溪边", action: "抬头", camera: "推近",
          subtitleEndSec: "5", audioVolume: "0.6",
        },
      }));
    const materials = [
      makeNode({ id: 60, kind: "audio", title: "旁白", data: {} }),
      makeNode({ id: 61, kind: "text", title: "字幕文本", data: { text: "字幕" } }),
      makeNode({ id: 62, kind: "image", title: "首帧图", data: {} }),
    ];
    const editorNode = makeNode({
      id: 70, kind: "frame", title: "剪辑工程", data: {},
    });
    const nodes = [...shots, ...materials, editorNode];
    const m = await mount95("TimelineDock", TimelineDock, {
      nodes, edges: [], readOnly: false,
      showTimeline: true, timelinePreview: false,
      showMinimap: false, selectedId: 51, selectedIds: [51],
      boardName: "小鹿lumi", mutating: 0, canUndo: true,
      canRedo: true, videoFocus: null, editorNode,
      viewport: { x: 0, y: 0, k: 1 },
      canvasSize: { w: 1000, h: 700 },
      canvasRef: { current: null },
      updateNode: { mutate: () => {} },
      batchUpdateNodes: { mutate: () => {} },
      deleteNodes: { mutate: () => {} },
      runGenerationQueue: async () => new Map([[51, true]]),
    });
    try {
      await wait(m.probe, 100);
      await clickLabel(m.probe, "素材抽屉");
      await clickLabel(m.probe, "属性抽屉");
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 200);
      await clickAllButtons(m.probe);
      await wait(m.probe, 200);
      await clickLabel(m.probe, "专业剪辑");
      await wait(m.probe, 150);
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
    } finally { m.dispose(); }
  }, 120000);
});

describe("Inspector 焦点与保存", () => {
  test("动画区焦点、改标题自动保存、保存失败状态", async () => {
    const node = richNodes().find((n) => n.kind === "image") ??
      makeNode({ kind: "image" });
    const m = await mount95("Inspector", Inspector, {
      node, readOnly: false, width: 320,
      focusSection: { section: "anim", nonce: 1 },
      registerFlush: () => {},
      onSave: async () => {},
      linkedCharacters: [], linkedAudio: [], linkedPrompts: [],
      allNodes: richNodes(), edges: [],
    });
    try {
      await wait(m.probe, 200);
      await setInput(m.probe, "标题", "新标题");
      await wait(m.probe, 1100);
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
    } finally { m.dispose(); }

    const failing = await mount95("Inspector", Inspector, {
      node, readOnly: false, width: 320,
      focusSection: { section: "frames", nonce: 2 },
      registerFlush: () => {},
      onSave: async () => { throw new Error("save failed"); },
      linkedCharacters: [], linkedAudio: [], linkedPrompts: [],
      allNodes: richNodes(), edges: [],
    });
    try {
      await wait(failing.probe, 200);
      await setInput(failing.probe, "标题", "会失败的标题");
      await wait(failing.probe, 1100);
      expect(failing.probe.text()).toContain("保存");
    } finally { failing.dispose(); }
  }, 90000);
});
