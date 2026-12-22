// Precise panel sequences (v1.6.95): BoardMenu archive
// flows, TextCardBody task lines + inline edit, image anim
// Lottie export, AssetList similar/collection/show-more.
import { describe, expect, test } from "bun:test";
import { clickLabel, mount95, openFolds, setInput, wait } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { BoardMenu } from "../client/src/components/panels/BoardMenu";
import { TextCardBody } from "../client/src/components/canvas/cards/TextCardBody";
import { ImageAnimSection } from "../client/src/components/panels/AnimSections";
import { AssetList } from "../client/src/components/panels/AssetPanels";

const boards = [
  { id: 1, name: "甲项目", rev: 1, createdAt: "", updatedAt: "" },
  { id: 2, name: "乙项目", rev: 1, createdAt: "", updatedAt: "" },
  { id: 3, name: "丙项目", rev: 1, createdAt: "", updatedAt: "" },
];

describe("BoardMenu 归档", () => {
  test("归档非当前→展开→打开→取消归档；归档当前自动切换", async () => {
    const m = await mount95("BoardMenu", BoardMenu, {
      boards, activeId: 1, leaving: false,
    });
    try {
      expect(await clickLabel(m.probe, "归档项目 乙项目")).toBe(true);
      expect(m.notices.flat().join(" ")).toContain("已归档");
      expect(await clickLabel(m.probe, "展开已归档项目")).toBe(true);
      expect(m.probe.text()).toContain("已归档");
      expect(await clickLabel(m.probe, "打开已归档项目 乙项目")).toBe(true);
      expect(await clickLabel(m.probe, "取消归档项目 乙项目")).toBe(true);
      expect(m.notices.flat().join(" ")).toContain("已取消归档");
      // Archiving the active board switches to a landing board.
      expect(await clickLabel(m.probe, "归档项目 甲项目")).toBe(true);
      const switches = m.spies.get("onSwitch")?.calls ?? [];
      expect(switches.length).toBeGreaterThan(0);
    } finally { m.dispose(); }
  }, 60000);

  test("改名空名报错、改名保存、删除确认", async () => {
    const m = await mount95("BoardMenu", BoardMenu, {
      boards, activeId: 1, leaving: false,
    });
    try {
      expect(await clickLabel(m.probe, "重命名项目 乙项目")).toBe(true);
      await setInput(m.probe, "给项目 乙项目 改名", "   ");
      const form = m.probe.hosts.find(
        (h) => typeof h.props.onSubmit === "function");
      expect(form).toBeTruthy();
      (form?.props.onSubmit as (e: unknown) => void)({
        preventDefault: () => {},
      });
      await wait(m.probe, 30);
      expect(m.probe.text()).toContain("项目名不能为空");
      await setInput(m.probe, "给项目 乙项目 改名", "乙项目新名");
      const form2 = m.probe.hosts.find(
        (h) => typeof h.props.onSubmit === "function");
      (form2?.props.onSubmit as (e: unknown) => void)({
        preventDefault: () => {},
      });
      await wait(m.probe, 60);
      expect(m.notices.flat().join(" ")).toContain("已改名");
      expect(await clickLabel(m.probe, "删除项目 丙项目")).toBe(true);
      expect(await clickLabel(m.probe, "确认删除项目 丙项目")).toBe(true);
      await wait(m.probe, 60);
      expect(m.notices.flat().join(" ")).toContain("回收站");
    } finally { m.dispose(); }
  }, 60000);
});

describe("TextCardBody 任务清单", () => {
  const textStyle = {
    fontSize: 16, bold: false, align: "left", color: "",
    stroke: true, fontFamily: "sans",
  };
  function mountText(data: Record<string, string>, editing = false) {
    const node = makeNode({ kind: "text", title: "清单", data });
    return mount95("TextCardBody", TextCardBody, {
      layerVis: () => ({}), zOf: () => 1, node,
      textDraft: data.text ?? "", textStyle,
      props: {
        editingText: editing, viewportK: 1, readOnly: false,
        onCommitText: () => {}, onCancelText: () => {},
        onNotice: () => {},
      },
    });
  }

  test("任务行渲染、勾选、进度、空文本、纯文本", async () => {
    const m = await mountText({
      text: "周末清单\n- [ ] 买菜 https://example.com\n- [x] 浇花\n  - [ ] 子任务",
    });
    try {
      expect(m.probe.text()).toContain("1 / 3");
      expect(await clickLabel(m.probe, "标记完成：买菜")).toBe(true);
      expect(await clickLabel(m.probe, "取消完成：浇花")).toBe(true);
    } finally { m.dispose(); }
    const empty = await mountText({ text: "" });
    try {
      expect(empty.probe.text()).toContain("双击输入文字");
    } finally { empty.dispose(); }
    const plain = await mountText({ text: "普通一段话" });
    try {
      expect(plain.probe.text()).toContain("普通一段话");
    } finally { plain.dispose(); }
  }, 60000);

  test("编辑态失焦提交、Esc 取消", async () => {
    const m = await mountText({ text: "原文" }, true);
    try {
      const area = m.probe.hosts.find(
        (h) => h.props["aria-label"] === "编辑文字");
      expect(area).toBeTruthy();
      (area?.props.onBlur as () => void)();
      await wait(m.probe, 20);
      let prevented = false;
      (area?.props.onKeyDown as (e: unknown) => void)({
        key: "Escape",
        preventDefault: () => { prevented = true; },
        stopPropagation: () => {},
        currentTarget: { blur: () => {}, value: "原文" },
      });
      expect(prevented).toBe(true);
      (area?.props.onKeyDown as (e: unknown) => void)({
        key: "Enter", ctrlKey: true,
        preventDefault: () => {},
        stopPropagation: () => {},
        currentTarget: { blur: () => {}, value: "原文" },
      });
      await wait(m.probe, 20);
    } finally { m.dispose(); }
  }, 60000);
});

describe("ImageAnimSection 导出", () => {
  test("Lottie JSON 导出与播放控制", async () => {
    const node = richNodes().find((n) => n.kind === "image") ??
      makeNode({ kind: "image" });
    const m = await mount95("ImageAnimSection", ImageAnimSection, {
      node, title: node.title,
      data: { animPreset: "float", animLoop: "loop", animDuration: "2" },
    });
    try {
      await openFolds(m.probe);
      await clickLabel(m.probe, "暂停动画预览");
      await clickLabel(m.probe, "播放动画预览");
      await clickLabel(m.probe, "从头播放动画预览");
      expect(await clickLabel(m.probe, "导出 Lottie JSON")).toBe(true);
      await wait(m.probe, 200);
      expect(m.notices.length).toBeGreaterThan(0);
    } finally { m.dispose(); }
  }, 60000);
});

describe("AssetList 相似与分页", () => {
  test("相似推荐、收藏夹筛选、显示更多", async () => {
    const many = Array.from({ length: 170 }, (_, i) =>
      makeNode({
        id: 1000 + i, kind: "image",
        title: i < 3 ? `小鹿草地 ${i}` : `素材 ${i}`,
        data: {
          tags: "小鹿,草地",
          collection: i % 2 === 0 ? "精选" : "",
        },
      }));
    const m = await mount95("AssetList", AssetList, {
      leaving: false, tab: "list", nodes: many, edges: [],
      boardId: 1, searchNav: null,
    });
    try {
      await openFolds(m.probe);
      expect(await clickLabel(m.probe, "看与小鹿草地 0相似的卡")).toBe(true);
      expect(m.probe.text()).toContain("相似");
      await clickLabel(m.probe, "定位到相似卡");
      await clickLabel(m.probe, "关闭相似推荐");
      expect(await clickLabel(m.probe, "显示更多")).toBe(true);
      await clickLabel(m.probe, "精选");
      expect(await clickLabel(m.probe, "批量导出当前列表")).toBe(true);
      await wait(m.probe, 60);
    } finally { m.dispose(); }
  }, 90000);
});
