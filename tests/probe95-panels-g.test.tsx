// Precise panel sequences (v1.6.95): ContextMenu variants
// (edge / image card / blank canvas) clicking every item,
// GenericCardBody kind variants, ImageEditor layer drags.
import { describe, expect, test } from "bun:test";
import {
  clickAllButtons, clickLabel, mount95, openFolds, wait,
} from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { ContextMenu } from "../client/src/components/chrome/ContextMenu";
import { GenericCardBody } from "../client/src/components/canvas/cards/GenericCardBody";
import { ImageEditor } from "../client/src/components/panels/ImageEditor";
import { KIND_META } from "../client/src/lib/kind-meta";

describe("ContextMenu 变体", () => {
  const nodes = richNodes();
  const base = {
    nodes, edges: [], canvasSize: { w: 1000, h: 700 },
    canvasRef: { current: null },
    nodeById: new Map(nodes.map((n) => [n.id, n])),
    selectedIds: [nodes[0]?.id ?? 1],
    selectedNodes: nodes.slice(0, 1),
    lockedGuideCount: 2,
    uploadSpotRef: { current: null },
    deleteEdge: { mutate: () => {} },
    generateFromCard: { mutate: () => {} },
    groupScopeOf: () => ({ nodes, edges: [] }),
    addCommentFor: async () => {},
    copyNodePack: async () => {},
    detectDuplicates: async () => {},
    exportTransparentZip: async () => {},
    exportZip: async () => {},
    runBatchGenerate: async () => {},
  };

  test("连线菜单", async () => {
    const m = await mount95("ContextMenu", ContextMenu, {
      ...base,
      contextMenu: {
        x: 100, y: 100, worldX: 0, worldY: 0,
        nodeId: null, edgeId: 7,
      },
    });
    try {
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
    } finally { m.dispose(); }
  }, 60000);

  test("图片卡菜单逐项", async () => {
    const image = nodes.find((n) => n.kind === "image") ?? nodes[0];
    const m = await mount95("ContextMenu", ContextMenu, {
      ...base,
      contextMenu: {
        x: 100, y: 100, worldX: 10, worldY: 10,
        nodeId: image?.id, edgeId: null,
      },
    });
    try {
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 120);
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
    } finally { m.dispose(); }
  }, 90000);

  test("空白画布菜单逐项", async () => {
    const m = await mount95("ContextMenu", ContextMenu, {
      ...base,
      contextMenu: {
        x: 100, y: 100, worldX: 50, worldY: 50,
        nodeId: null, edgeId: null,
      },
    });
    try {
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 120);
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
    } finally { m.dispose(); }
  }, 90000);
});

describe("GenericCardBody 卡种", () => {
  const kinds = [
    "ipadapter", "instantid", "subject", "character", "shot",
    "image", "prompt",
  ] as const;
  for (const kind of kinds) {
    test(`${kind} 无图/有图/质检`, async () => {
      for (const hasImage of [false, true]) {
        const node = makeNode({
          kind, title: `${kind}卡`,
          imageUrl: hasImage ? "blob:probe/img" : null,
          data: {
            role: "主角", weight: "0.7", qcVerdict: "通过",
            shotRole: "insert", seq: "3",
          },
        });
        const m = await mount95("GenericCardBody", GenericCardBody, {
          animWrapRef: { current: null },
          cardAnimLabel: hasImage ? "漂浮" : null,
          favorite: true, hasImage, hasMeta: true,
          isFrame: false, layerLocked: true,
          layerVis: () => ({}),
          lines: ["第一行", "第二行"],
          meta: KIND_META[kind],
          node, tags: ["小鹿"],
          props: {
            viewportK: 2, shotIndex: 2, readOnly: false,
            coverUrl: hasImage ? "blob:probe/img" : null,
            subjectRefUrls: ["blob:probe/a", "blob:probe/b"],
          },
        });
        try {
          await wait(m.probe, 30);
          expect(m.probe.text().length).toBeGreaterThan(0);
        } finally { m.dispose(); }
      }
    }, 60000);
  }
});

describe("ImageEditor 图层拖动", () => {
  test("文字/形状图层拖动与比例裁剪", async () => {
    const node = makeNode({
      kind: "image", title: "图",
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
    const m = await mount95("ImageEditor", ImageEditor, {
      node, locked: false, initialTab: "text",
      patchBoard: () => true,
    });
    try {
      await wait(m.probe, 150);
      await openFolds(m.probe);
      // Fire pointer handlers on layer hosts (drag start/move/up).
      const hosts = m.probe.hosts.filter(
        (h) => typeof h.props.onPointerDown === "function");
      for (const host of hosts.slice(0, 12)) {
        const ev = {
          clientX: 160, clientY: 120, pointerId: 1,
          stopPropagation: () => {}, preventDefault: () => {},
          currentTarget: {
            setPointerCapture: () => {},
            getBoundingClientRect: () => ({
              left: 0, top: 0, width: 320, height: 240,
            }),
          },
        };
        try {
          (host.props.onPointerDown as (e: unknown) => void)(ev);
          (host.props.onPointerMove as
            ((e: unknown) => void) | undefined)?.(
              { ...ev, clientX: 200, clientY: 160 });
          (host.props.onPointerUp as
            ((e: unknown) => void) | undefined)?.(ev);
        } catch { /* host shape probe */ }
        m.probe.render();
      }
      await clickLabel(m.probe, "裁剪");
      await wait(m.probe, 60);
      await clickAllButtons(m.probe);
      await wait(m.probe, 80);
    } finally { m.dispose(); }
  }, 90000);
});
