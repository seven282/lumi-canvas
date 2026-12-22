// Precise panel sequences (v1.6.95): TopBarExportMenu every
// item, GenericCardBody video/empty states, TimelineSmooth
// keyframe chips + issue fix, ImageRefineDialog reverse /
// grid split / layer split.
import { describe, expect, test } from "bun:test";
import {
  clickAllButtons, clickLabel, mount95, openFolds, wait,
} from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { TopBarExportMenu } from "../client/src/components/chrome/TopBarExportMenu";
import { GenericCardBody } from "../client/src/components/canvas/cards/GenericCardBody";
import { TimelineSmooth } from "../client/src/components/panels/TimelineSmooth";
import { ImageRefineDialog } from "../client/src/components/panels/ImageRefineDialog";
import { KIND_META } from "../client/src/lib/kind-meta";

describe("TopBarExportMenu 导出项", () => {
  test("选中两张、展开更多格式、逐项点击", async () => {
    const nodes = richNodes();
    const m = await mount95("TopBarExportMenu", TopBarExportMenu, {
      nodes,
      activeBoard: { id: 1, name: "小鹿lumi" },
      exportPresence: { mounted: true, leaving: false },
      exportSelection: nodes.slice(0, 2),
      exportBusy: null,
      showExportMore: true,
      uiFrameNodes: nodes.filter((n) => n.kind === "ui"),
      selectedUiFrame: null,
      codeTarget: { mode: "all-ui", frames: [] },
      importInputRef: { current: null },
    });
    try {
      expect(m.probe.text()).toContain("已选中 2 张卡");
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 120);
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
    } finally { m.dispose(); }
  }, 90000);
});

describe("GenericCardBody 视频与空图", () => {
  test("镜头成片视频、无图提示", async () => {
    const shot = makeNode({
      kind: "shot", title: "成片镜", genVideoUrl: "blob:probe/clip",
      data: { seq: "1", role: "insert" },
    });
    const m = await mount95("GenericCardBody", GenericCardBody, {
      animWrapRef: { current: null }, cardAnimLabel: null,
      favorite: false, hasImage: true, hasMeta: true,
      isFrame: false, layerLocked: false,
      layerVis: () => ({}), lines: [], meta: KIND_META.shot,
      node: shot, tags: [],
      props: {
        viewportK: 1, shotIndex: 0, readOnly: false,
        coverUrl: null, subjectRefUrls: [],
      },
    });
    try {
      expect(m.probe.text()).toContain("真视频");
    } finally { m.dispose(); }
    for (const kind of ["subject", "character", "ipadapter", "instantid"] as const) {
      const node = makeNode({ kind, title: "空卡", imageUrl: null, data: {} });
      const mm = await mount95("GenericCardBody", GenericCardBody, {
        animWrapRef: { current: null }, cardAnimLabel: null,
        favorite: false, hasImage: true, hasMeta: true,
        isFrame: false, layerLocked: false,
        layerVis: () => ({}), lines: [], meta: KIND_META[kind],
        node, tags: [],
        props: {
          viewportK: 1, shotIndex: -1, readOnly: false,
          coverUrl: null, subjectRefUrls: [],
        },
      });
      try {
        expect(mm.probe.text()).toContain("点顶栏上传");
      } finally { mm.dispose(); }
    }
  }, 60000);
});

describe("TimelineSmooth 关键帧", () => {
  test("属性/速度关键帧、问题修复、曲线拖动", async () => {
    const shot = makeNode({
      id: 41, kind: "shot", title: "快镜",
      data: {
        seq: "1", duration: "2", camera: "快速推近",
        propKeyframes: JSON.stringify([
          { t: 0, scale: 1, x: 0, y: 0, rotate: 0, opacity: 1, mask: 100 },
          { t: 50, scale: 1.3, x: 20, y: 0, rotate: 2, opacity: 0.8, mask: 100 },
          { t: 100, scale: 1.6, x: 40, y: 0, rotate: 0, opacity: 1, mask: 100 },
        ]),
        speedKeyframes: JSON.stringify([
          { t: 0, speed: 1 }, { t: 50, speed: 2.5 }, { t: 100, speed: 1 },
        ]),
      },
    });
    const m = await mount95("TimelineSmooth", TimelineSmooth, {
      shots: [shot], selectedId: 41, readOnly: false,
    });
    try {
      await openFolds(m.probe);
      expect(m.probe.text()).toContain("关键帧");
      await clickAllButtons(m.probe);
      await wait(m.probe, 120);
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
    } finally { m.dispose(); }
  }, 90000);
});

describe("ImageRefineDialog 精修", () => {
  test("反推、存卡、写回、宫格切分、拆图层", async () => {
    const node = makeNode({
      kind: "image", title: "小鹿图", imageUrl: "blob:probe/img",
      data: {},
    });
    const m = await mount95("ImageRefineDialog", ImageRefineDialog, {
      node, patchBoard: () => true,
    });
    try {
      await wait(m.probe, 60);
      expect(await clickLabel(m.probe, "开始提示词反推")).toBe(true);
      await wait(m.probe, 150);
      expect(m.probe.text()).toContain("复制英文");
      expect(await clickLabel(m.probe, "存为提示词卡")).toBe(true);
      await wait(m.probe, 120);
      expect(await clickLabel(m.probe, "写回本卡提示词")).toBe(true);
      await wait(m.probe, 120);
      await clickLabel(m.probe, "宫格");
      await wait(m.probe, 60);
      await clickAllButtons(m.probe);
      await wait(m.probe, 200);
      await clickAllButtons(m.probe);
      await wait(m.probe, 200);
      expect(m.notices.length).toBeGreaterThan(0);
    } finally { m.dispose(); }
  }, 90000);
});
