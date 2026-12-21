// v1.6.78 JSON Canvas (.canvas) interop: export mapping +
// downgrade, import validation, round-trip, bilingual copy.
import { describe, expect, test } from "bun:test";
import { buildJsonCanvas, parseJsonCanvas } from "../client/src/lib/json-canvas";
import { filterHelpGroups } from "../client/src/lib/help-content";
import { translateText } from "../client/src/lib/i18n";
import type { CanvasEdge, CanvasNode, Kind } from "../client/src/lib/types";

const node = (id: number, kind: Kind, over: Partial<CanvasNode> = {}): CanvasNode => ({
  id, boardId: 1, kind, title: `卡${id}`, x: id * 100.4, y: id * 50.6,
  w: 200.4, h: 120.6, z: id, color: "blue", data: {},
  imageUrl: null, thumbUrl: null, genVideoUrl: null,
  imageBlobKey: null, thumbBlobKey: null, updatedAt: "2026-12-21T00:00:00Z",
  ...over,
});
const edge = (id: number, fromId: number, toId: number, label = ""): CanvasEdge =>
  ({ id, fromId, toId, label });
type DocNode = ReturnType<typeof buildJsonCanvas>["nodes"][number];
const textOf = (n: DocNode | undefined) => (n?.type === "text" ? n.text : undefined);
const fileOf = (n: DocNode | undefined) => (n?.type === "file" ? n.file : undefined);
const urlOf = (n: DocNode | undefined) => (n?.type === "link" ? n.url : undefined);

describe("JSON Canvas 导出 v1.6.78", () => {
  test("四类映射：group/text/file/link，坐标取整、颜色转 hex", () => {
    const doc = buildJsonCanvas([
      node(1, "frame", { title: "第一组" }),
      node(2, "text", { data: { text: "标题文字" } }),
      node(3, "image", { title: "定妆图", imageUrl: "https://x/a.webp?k=1" }),
      node(4, "audio", { data: { fileName: "配音.mp3" }, imageUrl: "blob:a" }),
      node(5, "lottie", { title: "加载", imageUrl: "blob:l" }),
      node(6, "shot", { title: "镜头 01", genVideoUrl: "https://x/v.webm" }),
      node(7, "note", { data: { text: "https://example.com/a" } }),
      node(8, "note", { data: { url: "https://example.org", text: "说明" } }),
    ], []);
    expect(doc.nodes.map((n) => n.type)).toEqual(
      ["group", "text", "file", "file", "file", "file", "link", "link"]);
    expect(doc.nodes[0]).toMatchObject({ label: "第一组", x: 100, y: 51, width: 200, height: 121, color: "#2f8fc4" });
    expect(textOf(doc.nodes[1])).toBe("标题文字");
    expect(fileOf(doc.nodes[2])).toBe("定妆图-3.webp");
    expect(fileOf(doc.nodes[3])).toBe("配音.mp3");
    expect(fileOf(doc.nodes[4])).toBe("加载-5.json");
    expect(fileOf(doc.nodes[5])).toBe("镜头-01-6.webm");
    expect(urlOf(doc.nodes[6])).toBe("https://example.com/a");
    expect(urlOf(doc.nodes[7])).toBe("https://example.org");
  });

  test("无法映射卡型降级 text：保留标题与提示词摘要，不丢卡", () => {
    const doc = buildJsonCanvas([
      node(1, "character", { title: "小鹿", data: { appearance: "圆脸", prompt: "cute deer", negative: "blurry" } }),
      node(2, "prompt", { title: "风格", data: { prompt: "水彩风", params: "16:9" } }),
      node(3, "image", { title: "无图参考", data: { caption: "氛围", prompt: "forest" } }),
      node(4, "ui", { title: "首页", data: { note: "给谁用" } }),
      node(5, "shape", { title: "图形", data: { label: "重点" } }),
    ], []);
    expect(doc.nodes).toHaveLength(5);
    expect(doc.nodes.every((n) => n.type === "text")).toBe(true);
    expect(textOf(doc.nodes[0])).toContain("# 小鹿");
    expect(textOf(doc.nodes[0])).toContain("cute deer");
    expect(textOf(doc.nodes[0])).toContain("负面：blurry");
    expect(textOf(doc.nodes[1])).toContain("水彩风");
    expect(textOf(doc.nodes[2])).toContain("forest");
    expect(textOf(doc.nodes[4])).toContain("重点");
  });

  test("连线方向侧按相对位置，带标签与颜色，悬空连线丢弃", () => {
    const doc = buildJsonCanvas(
      [node(1, "text", { x: 0, y: 0 }), node(2, "text", { x: 500, y: 10 }),
       node(3, "text", { x: 10, y: 600 })],
      [edge(11, 1, 2, "引用"), edge(12, 1, 3), edge(13, 1, 99)],
    );
    expect(doc.edges).toHaveLength(2);
    expect(doc.edges[0]).toMatchObject({
      id: "11", fromNode: "1", toNode: "2", fromSide: "right", toSide: "left",
      fromEnd: "none", toEnd: "arrow", label: "引用", color: "#2f8fc4",
    });
    expect(doc.edges[1]).toMatchObject({ fromSide: "bottom", toSide: "top" });
    expect(doc.edges[1]?.label).toBeUndefined();
  });
});

describe("JSON Canvas 导入 v1.6.78", () => {
  test("四类节点映射回卡型，file 按扩展名占位并保留原文件名", () => {
    const doc = parseJsonCanvas(JSON.stringify({
      nodes: [
        { id: "a", type: "text", x: 0, y: 0, width: 200, height: 100, text: "# 你好\n正文", color: "1", extra: true },
        { id: "b", type: "group", x: -10, y: -10, width: 600, height: 400, label: "组一" },
        { id: "c", type: "link", x: 300, y: 0, width: 200, height: 100, url: "https://example.com/x" },
        { id: "d", type: "file", x: 0, y: 300, width: 200, height: 100, file: "assets/图.png" },
        { id: "e", type: "file", x: 300, y: 300, width: 200, height: 100, file: "配音.wav" },
        { id: "f", type: "file", x: 600, y: 300, width: 200, height: 100, file: "成片.mp4" },
        { id: "g", type: "file", x: 900, y: 300, width: 200, height: 100, file: "动效.json" },
        { id: "h", type: "file", x: 1200, y: 300, width: 200, height: 100, file: "笔记.md", subpath: "标题" },
      ],
      edges: [{ id: "e1", fromNode: "a", toNode: "c", fromSide: "right", toSide: "left", label: "参考", color: "#ff0000" }],
      unknownRoot: 1,
    }));
    expect(doc.nodes.map((n) => n.kind)).toEqual(
      ["text", "frame", "note", "image", "audio", "shot", "lottie", "note"]);
    expect(doc.nodes[0]).toMatchObject({ title: "你好", color: "rose" });
    expect(doc.nodes[1]?.title).toBe("组一");
    expect(doc.nodes[2]?.data.url).toBe("https://example.com/x");
    expect(doc.nodes[3]?.data.fileName).toBe("图.png");
    expect(doc.nodes[3]?.data.caption).toContain("assets/图.png");
    expect(doc.nodes[5]?.data.shotRole).toBe("reference");
    expect(doc.nodes[7]?.data.text).toContain("#标题");
    expect(doc.edges).toEqual([{ fromId: 1, toId: 3, label: "参考" }]);
    expect(doc.skippedNodes).toBe(0);
  });

  test("未知类型/坏节点/坏连线跳过计数，几何钳制，危险链接不存 url", () => {
    const doc = parseJsonCanvas(JSON.stringify({
      nodes: [
        { id: "a", type: "text", x: 999999, y: 0, width: 99999, height: 1, text: "x" },
        { id: "b", type: "alien", x: 0, y: 0, width: 10, height: 10 },
        { id: "c", type: "text", x: "no", y: 0, width: 10, height: 10, text: "y" },
        { id: "d", type: "link", x: 0, y: 0, width: 200, height: 100, url: "javascript:alert(1)" },
        "junk",
      ],
      edges: [
        { fromNode: "a", toNode: "a" }, { fromNode: "a", toNode: "zz" }, 42,
        { fromNode: "a", toNode: "d", label: "x".repeat(90) },
      ],
    }));
    expect(doc.nodes).toHaveLength(2);
    expect(doc.skippedNodes).toBe(3);
    expect(doc.skippedEdges).toBe(3);
    expect(doc.nodes[0]).toMatchObject({ x: 100000, w: 3000, h: 24 });
    expect(doc.nodes[1]?.data.url).toBeUndefined();
    expect(doc.edges[0]?.label).toHaveLength(60);
  });

  test("非法 JSON/错形状/超限/重复 id/空节点先校验抛错", () => {
    expect(() => parseJsonCanvas("{oops")).toThrow("不是合法 JSON");
    expect(() => parseJsonCanvas("{}")).toThrow("缺少 nodes");
    expect(() => parseJsonCanvas('{"nodes":[],"edges":{}}')).toThrow("缺少 nodes");
    expect(() => parseJsonCanvas('{"nodes":[]}')).toThrow("没有可导入节点");
    const many = { nodes: Array.from({ length: 5001 }, (_, i) =>
      ({ id: String(i), type: "text", x: 0, y: 0, width: 10, height: 10, text: "x" })) };
    expect(() => parseJsonCanvas(JSON.stringify(many))).toThrow("超出导入上限");
    const manyEdges = { nodes: [{ id: "a", type: "text", x: 0, y: 0, width: 10, height: 10, text: "x" }],
      edges: Array.from({ length: 10001 }, () => ({ fromNode: "a", toNode: "a" })) };
    expect(() => parseJsonCanvas(JSON.stringify(manyEdges))).toThrow("超出导入上限");
    const dup = { nodes: [
      { id: "a", type: "text", x: 0, y: 0, width: 10, height: 10, text: "x" },
      { id: "a", type: "text", x: 0, y: 0, width: 10, height: 10, text: "y" }] };
    expect(() => parseJsonCanvas(JSON.stringify(dup))).toThrow("重复节点 id");
  });

  test("往返 round-trip：节点/连线数与位置一致", () => {
    const nodes = [
      node(1, "frame", { title: "组", x: -20, y: -30, w: 700, h: 500 }),
      node(2, "text", { x: 10, y: 20, data: { text: "你好" } }),
      node(3, "image", { x: 400, y: 20, imageUrl: "https://x/a.png" }),
      node(4, "character", { x: 10, y: 400, data: { prompt: "deer" } }),
    ];
    const exported = buildJsonCanvas(nodes, [edge(9, 2, 3, "参考"), edge(10, 4, 2)]);
    const back = parseJsonCanvas(JSON.stringify(exported));
    expect(back.nodes).toHaveLength(nodes.length);
    expect(back.edges).toHaveLength(2);
    expect(back.nodes.map((n) => [n.x, n.y, n.w, n.h])).toEqual(
      nodes.map((n) => [Math.round(n.x), Math.round(n.y), Math.round(n.w), Math.round(n.h)]));
    expect(back.nodes.map((n) => n.kind)).toEqual(["frame", "text", "image", "text"]);
    expect(back.edges[0]?.label).toBe("参考");
  });

  test("新文案双语齐全，帮助可搜到 JSON Canvas", () => {
    for (const zh of [
      "导入项目 / .canvas",
      "已导入 JSON Canvas「x」（3 张卡、2 条连线）；1 个无效节点已跳过",
      "JSON Canvas 不是合法 JSON，已拒绝导入，未新建画布",
      "更多格式导出 .canvas，导入新建画布。",
      "可在 Obsidian 打开；媒体卡只引用文件名",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    const hits = filterHelpGroups("JSON Canvas").flatMap((g) => g.items);
    expect(hits.some((i) => i.title === "JSON Canvas")).toBe(true);
  });
});
