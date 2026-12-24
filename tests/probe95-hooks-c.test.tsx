// useImageEditor precise sequences (v1.6.95): pointer
// gestures per tab (crop move/resize/new with aspect,
// annotate draft commit, paint/inpaint strokes, text layer
// placement), layer save limits, inpaint composite apply,
// upscale/crop/paint apply to self and new card.
import { describe, expect, test } from "bun:test";
import { FakeElement, setProbeFetch } from "./probe-harness";
import { mountHook95 } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { useImageEditor } from "../client/src/hooks/useImageEditor";

type Fn = (...args: never[]) => unknown;
const node = richNodes().find((n) => n.kind === "image") ??
  makeNode({ kind: "image" });

function editorProps(extra: Record<string, unknown> = {}) {
  return {
    node, locked: false, initialTab: "crop",
    patchBoard: (fn: (old: unknown) => unknown) => {
      try { fn({ board: { id: 1 }, nodes: richNodes(), edges: [] }); }
      catch { /* shape probe */ }
      return true;
    },
    ...extra,
  };
}

type EditorFn = (...a: never[]) => unknown;
type Editor = {
  img: unknown; stageRef: { current: unknown };
  crop: { x: number; y: number; w: number; h: number };
  annotations: unknown[]; textLayers: unknown[];
  inpaintError: string;
  applyImage: EditorFn; onStagePointerDown: EditorFn;
  onStagePointerMove: EditorFn; onStagePointerUp: EditorFn;
  saveAnnotations: EditorFn; saveEditorLayers: EditorFn;
  setAspect: EditorFn; setCrop: EditorFn; setInpaintText: EditorFn;
  setTab: EditorFn; setTextLayers: EditorFn;
};

async function mountEditor(extra: Record<string, unknown> = {}) {
  const h = await mountHook95(useImageEditor as Fn, editorProps(extra));
  // Wait for the image load effect to land.
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 25));
    h.render();
    if ((h.value() as Editor).img) break;
  }
  const v = h.value() as Editor;
  v.stageRef.current = new FakeElement("div");
  h.render();
  return { h, v: () => h.value() as Editor };
}

const ptr = (x: number, y: number) => ({
  clientX: x, clientY: y, pointerId: 1,
  currentTarget: new FakeElement("div"),
});

describe("useImageEditor 手势", () => {
  test("裁剪移动/缩放/新框 + 比例锁定", async () => {
    const { h, v } = await mountEditor();
    try {
      expect(v().img).not.toBeNull();
      v().setAspect(1 as never);
      h.render();
      // Move: pointer inside crop box.
      v().onStagePointerDown(ptr(160, 120) as never);
      v().onStagePointerMove(ptr(180, 140) as never);
      v().onStagePointerUp();
      h.render();
      // Resize: near bottom-right corner of crop.
      const crop = v().crop;
      v().onStagePointerDown(ptr(
        (crop.x + crop.w) * 320, (crop.y + crop.h) * 240) as never);
      v().onStagePointerMove(ptr(300, 220) as never);
      v().onStagePointerUp();
      h.render();
      // New box: outside crop.
      v().setCrop({ x: 0.4, y: 0.4, w: 0.2, h: 0.2 } as never);
      h.render();
      v().onStagePointerDown(ptr(10, 10) as never);
      v().onStagePointerMove(ptr(120, 90) as never);
      v().onStagePointerUp();
      h.render();
      expect(v().crop.w).toBeGreaterThan(0.02);
    } finally { h.dispose(); }
  }, 60000);

  test("标注草稿提交/太小丢弃、文字层放置、涂抹笔触", async () => {
    const { h, v } = await mountEditor();
    try {
      v().setTab("annotate" as never);
      h.render();
      const before = v().annotations.length;
      v().onStagePointerDown(ptr(40, 30) as never);
      v().onStagePointerMove(ptr(160, 120) as never);
      h.render();
      v().onStagePointerUp();
      h.render();
      expect(v().annotations.length).toBe(before + 1);
      v().onStagePointerDown(ptr(40, 30) as never);
      v().onStagePointerMove(ptr(42, 32) as never);
      h.render();
      v().onStagePointerUp();
      h.render();
      expect(v().annotations.length).toBe(before + 1);
      v().setTab("text" as never);
      h.render();
      v().onStagePointerDown(ptr(160, 60) as never);
      h.render();
      expect(v().textLayers.length).toBeGreaterThan(0);
      v().setTab("paint" as never);
      h.render();
      v().onStagePointerDown(ptr(80, 80) as never);
      v().onStagePointerMove(ptr(120, 100) as never);
      v().onStagePointerUp();
      h.render();
      await v().applyImage("self" as never);
      await v().applyImage("new" as never);
      expect(h.notices.length).toBeGreaterThan(0);
    } finally { h.dispose(); }
  }, 60000);
});

describe("useImageEditor 保存与应用", () => {
  test("图层保存 self/new、超上限、内容过长", async () => {
    const { h, v } = await mountEditor({ initialTab: "text" });
    try {
      await v().saveEditorLayers("self" as never);
      await v().saveEditorLayers("new" as never);
      const many = Array.from({ length: 40 }, (_, i) => ({
        id: i + 1, text: `层${i}`, x: 0.5, y: 0.5, size: 0.07,
        color: "#fff", bold: true, align: "center", bg: "#000",
        stroke: false,
      }));
      v().setTextLayers(many as never);
      h.render();
      await v().saveEditorLayers("self" as never);
      expect(h.notices.flat().join(" ")).toContain("最多");
      v().setTextLayers(Array.from({ length: 11 }, (_, i) => ({
        id: i + 1, name: "名".repeat(200), text: "长".repeat(400), x: 0.5, y: 0.5, size: 0.07,
        color: "#fff", bold: true, align: "center", bg: "#000",
        stroke: false,
      })) as never);
      h.render();
      await v().saveEditorLayers("self" as never);
      expect(h.notices.flat().join(" ")).toContain("太多了");
    } finally { h.dispose(); }
  }, 60000);

  test("局部重绘：无涂抹/无文字/成功 self 与 new", async () => {
    const { h, v } = await mountEditor({ initialTab: "inpaint" });
    try {
      await v().applyImage("self" as never);
      expect(h.notices.flat().join(" ")).toContain("涂抹");
      v().onStagePointerDown(ptr(80, 80) as never);
      v().onStagePointerMove(ptr(140, 120) as never);
      v().onStagePointerUp();
      h.render();
      await v().applyImage("self" as never);
      h.render();
      expect(v().inpaintError).toContain("先写一句");
      v().setInpaintText("换成溪边草地" as never);
      h.render();
      await v().applyImage("self" as never);
      await v().applyImage("new" as never);
      expect(h.notices.flat().join(" ")).toContain("局部重绘好了");
    } finally { h.dispose(); }
  }, 90000);

  test("超清/裁剪应用 self 与 new、标注保存", async () => {
    const up = await mountEditor({ initialTab: "upscale" });
    try {
      await up.v().applyImage("self" as never);
      await up.v().applyImage("new" as never);
      expect(up.h.notices.flat().join(" ")).toContain("超清");
    } finally { up.h.dispose(); }
    const crop = await mountEditor();
    try {
      await crop.v().applyImage("self" as never);
      await crop.v().applyImage("new" as never);
      await crop.v().saveAnnotations(false as never);
      await crop.v().saveAnnotations(true as never);
      expect(crop.h.notices.length).toBeGreaterThan(0);
    } finally { crop.h.dispose(); }
  }, 90000);

  test("保存失败走错误提示", async () => {
    setProbeFetch(async () => { throw new Error("network down"); });
    const { h, v } = await mountEditor({ initialTab: "text" });
    try {
      await v().saveEditorLayers("self" as never);
      await v().applyImage("self" as never);
      expect(h.notices.flat().join(" ")).toContain("network down");
    } finally {
      setProbeFetch(null);
      h.dispose();
    }
  }, 60000);
});

import { makeEditorPatchers } from
  "../client/src/hooks/useImageEditorSave";

describe("makeEditorPatchers 落卡", () => {
  test("link/patchCreated/patchSelf 真实回调", async () => {
    const patches: unknown[] = [];
    await mountHook95(useImageEditor as Fn, editorProps());
    setProbeFetch(async () => ({ data: {
      edge: { id: 9, boardId: 1, fromId: 1, toId: 2, label: "源" },
      created: true,
    } }));
    const p = makeEditorPatchers({
      node, locked: false,
      onClose: () => {}, showNotice: () => {},
      invalidate: () => {},
      patchBoard: ((fn: (old: unknown) => unknown) => {
        patches.push(fn({
          nodes: richNodes(), edges: [], rev: 1,
          totalNodes: 4, totalEdges: 0, truncated: false,
        }));
        return true;
      }) as never,
      onSelectNode: () => {},
    });
    const link = await p.linkNewCard(1, 2, "源");
    expect(link.linked).toBe(true);
    p.patchCreatedCard(node, null, link);
    p.patchSelfUpload({
      imageUrl: "./blobs/x", thumbUrl: null,
      imageBlobKey: "k", thumbBlobKey: null, updatedAt: "",
    } as never);
    expect(patches.length).toBe(2);
    setProbeFetch(null);
  });
});

import { useStudioActions } from
  "../client/src/hooks/useStudioActions";
import { usePresence } from "../client/src/hooks/usePresence";
import { el, flush, mount, runTimers } from "./probe-harness";

describe("演播室动作与退出动画", () => {
  test("studio actions 真实回调", async () => {
    const h = await mountHook95(
      useStudioActions as Fn,
      { nodes: richNodes(), readOnly: false },
    );
    const run = h.value() as unknown as
      ReturnType<typeof useStudioActions>;
    const nodes = richNodes();
    const shotNode = nodes.find((n) => n.kind === "shot") ?? node;
    run("open-timeline", shotNode);
    run("smart-subtitles", shotNode);
    run("subtitle-style", shotNode);
    run("publish-check", shotNode);
    run("move-right", shotNode, shotNode);
    expect(h.notices.length).toBeGreaterThan(0);
    h.dispose();
  });
  test("usePresence 关闭后卸载", async () => {
    let open = true;
    let state = "";
    function Probe() {
      const p = usePresence(open, 10);
      state = `${p.mounted}/${p.leaving}`;
      return el("div", {});
    }
    const { probe, dispose } = mount(el(Probe, {}));
    try {
      await flush(); probe.render();
      expect(state).toBe("true/false");
      open = false;
      probe.render();
      await flush(); probe.render();
      runTimers();
      await flush(); probe.render();
      expect(state).toBe("false/false");
    } finally {
      dispose();
    }
  });
});

import { saveEditorAnnotations } from
  "../client/src/hooks/useImageEditorSave";

describe("saveEditorAnnotations", () => {
  test("busy 时直接返回；空标注诚实提示", async () => {
    const notices: string[] = [];
    const props = {
      node, locked: false,
      onClose: () => {},
      showNotice: (m: string) => notices.push(m),
      invalidate: () => {},
      patchBoard: (() => true) as never,
      onSelectNode: () => {},
    };
    await saveEditorAnnotations({
      props, annotations: [], busy: true,
      setBusy: () => {},
      linkNewCard: async () => ({
        linked: false, edge: null, created: false,
      }),
      makeComment: false,
    });
    expect(notices).toEqual([]);
    await saveEditorAnnotations({
      props, annotations: [], busy: false,
      setBusy: () => {},
      linkNewCard: async () => ({
        linked: false, edge: null, created: false,
      }),
      makeComment: false,
    });
    expect(notices.length).toBeGreaterThan(0);
  });
});
