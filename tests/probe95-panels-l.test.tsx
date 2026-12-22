// Precise panel sequences (v1.6.95): LayersPanel card +
// overlay layers, TimelinePreview playback, TopBarMoreMenu
// every item.
import { describe, test } from "bun:test";
import {
  clickAllButtons, mount95, openFolds, wait,
} from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { LayersPanel } from "../client/src/components/panels/LayersPanel";
import { TimelinePreview } from "../client/src/components/panels/TimelinePreview";
import { TopBarMoreMenu } from "../client/src/components/chrome/TopBarMoreMenu";

describe("LayersPanel 图层", () => {
  test("卡片列表、添加图层逐项", async () => {
    const nodes = richNodes();
    const card = makeNode({
      id: 81, kind: "image", title: "图层卡",
      imageUrl: "blob:probe/img",
      data: {
        layers: JSON.stringify([
          {
            id: "ov-1", type: "text", text: "标题", x: 0.5, y: 0.3,
            size: 0.08, color: "#fff", bold: true, align: "center",
            bg: "#000", textStroke: true,
          },
          {
            id: "ov-2", type: "shape", shape: "rect", x: 0.2, y: 0.2,
            w: 0.3, h: 0.2, fill: "#f80", stroke: "#000",
          },
        ]),
      },
    });
    const m = await mount95("LayersPanel", LayersPanel, {
      nodes: [card, ...nodes], selectedId: 81, card,
      activeLayerId: "ov-1", readOnly: false,
    });
    try {
      await wait(m.probe, 80);
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
      await clickAllButtons(m.probe);
      await wait(m.probe, 100);
    } finally { m.dispose(); }
  }, 90000);
});

describe("TimelinePreview 预览", () => {
  test("播放推进、逐项控制", async () => {
    const shots = [1, 2].map((i) =>
      makeNode({
        id: 90 + i, kind: "shot", title: `预览镜${i}`,
        genVideoUrl: i === 1 ? "blob:probe/clip" : null,
        data: { seq: String(i), duration: "1", dialogue: `台词${i}` },
      }));
    const audio = makeNode({
      id: 95, kind: "audio", title: "旁白", imageUrl: "blob:probe/audio",
      data: {},
    });
    const m = await mount95("TimelinePreview", TimelinePreview, {
      shots, nodes: [...shots, audio],
      edges: [{ id: 1, boardId: 1, fromId: 91, toId: 95, label: "" }],
    });
    try {
      await wait(m.probe, 1200);
      await clickAllButtons(m.probe);
      await wait(m.probe, 300);
      await clickAllButtons(m.probe);
      await wait(m.probe, 100);
    } finally { m.dispose(); }
  }, 60000);
});

describe("TopBarMoreMenu 更多", () => {
  test("逐项点击", async () => {
    const m = await mount95("TopBarMoreMenu", TopBarMoreMenu, {
      nodes: richNodes(),
      topMorePresence: { mounted: true, leaving: false },
      autoBackup: { enabled: true, intervalMin: 30, lastAt: Date.now() },
      boardView: "canvas", canvasBg: "dots", gridDensity: 1,
      duplicateBusy: false, lastDataTab: "trash",
      offlineQueue: [], perfNow: null, readOnly: false,
      readOnlyManual: false, showHistory: false,
      showTidyMenu: true, theme: "dark", usingCache: false,
    });
    try {
      await wait(m.probe, 80);
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
      await clickAllButtons(m.probe);
      await wait(m.probe, 100);
    } finally { m.dispose(); }
  }, 90000);
});
