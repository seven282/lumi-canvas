// Precise panel sequences (v1.6.95): ShortcutPanel rebind,
// PrototypePreview flow navigation, SubjectPanel states,
// UiGenerateDialog validation + generate.
import { describe, expect, test } from "bun:test";
import { dispatchWindowEvent } from "./probe-harness";
import {
  clickAllButtons, clickLabel, mount95, openFolds, setInput, wait,
} from "./probe95-drive";
import { seedQueries } from "./probe-fixtures";
import { ShortcutPanel } from "../client/src/components/chrome/ShortcutPanel";
import {
  PrototypePreview, UiGenerateDialog, blankUiDesign,
} from "../client/src/components/panels/UiGenerate";
import { SubjectPanel } from "../client/src/components/panels/SubjectPanel";

describe("ShortcutPanel 改键", () => {
  test("监听改键、冲突、Esc 取消、恢复默认", async () => {
    const m = await mount95("ShortcutPanel", ShortcutPanel, {});
    try {
      await wait(m.probe, 60);
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
      // Rebind: click a binding row, then press a key.
      const rows = m.probe.hosts.filter(
        (h) => String(h.props["aria-label"] ?? "").includes("快捷键"));
      if (rows.length > 0) {
        await clickLabel(m.probe, "快捷键");
        dispatchWindowEvent("keydown", { key: "q" });
        await wait(m.probe, 60);
        await clickLabel(m.probe, "快捷键");
        dispatchWindowEvent("keydown", { key: "Escape" });
        await wait(m.probe, 60);
      }
      await clickLabel(m.probe, "恢复默认");
      await wait(m.probe, 60);
      await clickAllButtons(m.probe);
      await wait(m.probe, 60);
    } finally { m.dispose(); }
  }, 60000);
});

describe("PrototypePreview 流程", () => {
  test("点击元素跳转、流程连线、返回", async () => {
    const design = blankUiDesign();
    const screens = [
      { nodeId: 1, title: "首页", design },
      { nodeId: 2, title: "详情", design: blankUiDesign() },
    ];
    const m = await mount95("PrototypePreview", PrototypePreview, {
      screens, startNodeId: 1,
      flowEdges: [{ fromId: 1, toId: 2, label: "打开详情" }],
    });
    try {
      await wait(m.probe, 80);
      await clickAllButtons(m.probe);
      await wait(m.probe, 100);
      await clickAllButtons(m.probe);
      await wait(m.probe, 80);
    } finally { m.dispose(); }
  }, 60000);
});

describe("SubjectPanel 状态", () => {
  test("主体列表逐项、搜索", async () => {
    const m = await mount95("SubjectPanel", SubjectPanel, {
      leaving: false, tab: "subjects", readOnly: false,
      selectedShotTitle: "镜头一",
    });
    try {
      await wait(m.probe, 150);
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
      await setInput(m.probe, "搜索主体", "小鹿");
      await wait(m.probe, 400);
      await clickAllButtons(m.probe);
      await wait(m.probe, 100);
    } finally { m.dispose(); }
  }, 90000);

  test("空主体库", async () => {
    const m = await mount95("SubjectPanel", SubjectPanel, {
      leaving: false, tab: "subjects", readOnly: false,
      selectedShotTitle: null,
    }, (qc) => {
      seedQueries(qc);
      qc.setQueryData(["library-subjects", ""], { items: [], total: 0 });
      qc.setQueryData(["subjectAssets", 100], { assets: [], total: 0 });
    });
    try {
      await wait(m.probe, 150);
      expect(m.probe.text()).toContain("主体");
      await clickAllButtons(m.probe);
      await wait(m.probe, 80);
    } finally { m.dispose(); }
  }, 60000);
});

describe("UiGenerateDialog 生成", () => {
  test("空描述校验、示例填入、生成", async () => {
    const m = await mount95("UiGenerateDialog", UiGenerateDialog, {});
    try {
      await wait(m.probe, 60);
      await clickAllButtons(m.probe);
      await wait(m.probe, 100);
      await setInput(m.probe, "界面描述", "健康 App 首页");
      await clickAllButtons(m.probe);
      await wait(m.probe, 200);
    } finally { m.dispose(); }
  }, 60000);
});
