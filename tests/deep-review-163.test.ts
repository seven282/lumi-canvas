// v1.6.3–1.6.7 deep-review batches: data safety, state,
// performance, entry slimming, a11y/component adoption.
// Source guards pin the fixes so they cannot silently regress.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { shotCheck } from "../client/src/lib/shot-check";
import { isMenuNavKey, nextMenuIndex } from "../client/src/lib/menu-nav";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("1.6.3 数据安全", () => {
  test("镜号填大数不卡死核对（缺号算术计数，不遍历区间）", () => {
    const check = shotCheck([
      { id: 1, title: "a", data: { seq: "1", shotChecked: "1" } },
      { id: 2, title: "b", data: { seq: "999999999", shotChecked: "1" } },
    ]);
    expect(check.total).toBe(2);
    expect(check.seqIssues.join()).not.toContain("缺号");
  });
  test("小缺号仍报出", () => {
    const check = shotCheck([
      { id: 1, title: "a", data: { seq: "1" } },
      { id: 2, title: "b", data: { seq: "3" } },
    ]);
    expect(check.seqIssues.join()).toContain("缺号：2");
  });
  test("主体资产包辅助图引用面纳入 blob 删除检查", () => {
    const blobs = read("server/src/shared-blobs.ts");
    expect(blobs).toContain("like(schema.cardTemplates.data, needle)");
  });
  test("连线校验两端同项目；锁定提示词单卡+批量都守", () => {
    const nodes = read("server/src/actions/nodes.ts") + read("server/src/actions/nodes-edges.ts");
    expect(nodes).toContain("from.boardId !== args.boardId");
    expect(nodes).not.toContain('data.locked === "1" &&');
    expect(nodes).toContain("先解锁再批量修改");
  });
});

describe("1.6.4 状态", () => {
  test("撤销栈绑定画布，自动备份读最新状态，UI 编辑关窗 flush，生成队列防重入", () => {
    expect(read("client/src/hooks/useHistory.ts")).toContain(
      "last.boardId !== activeBoardId",
    );
    expect(read("client/src/hooks/useAutoBackup.ts")).toContain("backupStateRef");
    const ui = read("client/src/hooks/useUiDesignEditor.ts");
    expect(ui).toContain("onSaveRef");
    expect(ui).toContain("sentJson");
    const queue = read("client/src/hooks/useGenerationQueue.ts");
    expect(queue).toContain("queueRunningRef");
    expect(queue).toContain("Promise<Map<string, number> | null>");
  });
});

describe("1.6.5 性能", () => {
  test("NodeCard memo 比较器跳过平移帧；派生数据预计算一次", () => {
    const card = read("client/src/components/canvas/NodeCard.tsx");
    expect(card).toContain("nodeCardPropsEqual");
    expect(card).toContain("memo(function NodeCard");
    const world = read("client/src/components/chrome/CanvasWorld.tsx");
    expect(world).toContain("shotIndexById");
    expect(world).not.toContain("sortedShots(nodes).findIndex");
  });
});

describe("1.6.6 入口精简", () => {
  test("更多菜单去掉与顶栏同条件的重复项，功能仍在顶栏", () => {
    const more = read("client/src/components/canvas/cards/MoreCardMenu.tsx");
    expect(more).not.toContain("图片动画：预设");
    expect(more).not.toContain("原图或透明抠图");
    const bar = read("client/src/components/canvas/cards/CardTopBar.tsx");
    expect(bar).toContain("图片动画");
    expect(bar).toContain("抠图");
  });
});

describe("1.6.7 无障碍/组件", () => {
  test("菜单方向键索引：环绕、Home/End、无焦点进入", () => {
    expect(isMenuNavKey("ArrowDown")).toBe(true);
    expect(isMenuNavKey("Tab")).toBe(false);
    expect(nextMenuIndex(3, 0, "ArrowDown")).toBe(1);
    expect(nextMenuIndex(3, 2, "ArrowDown")).toBe(0);
    expect(nextMenuIndex(3, 0, "ArrowUp")).toBe(2);
    expect(nextMenuIndex(3, -1, "ArrowDown")).toBe(0);
    expect(nextMenuIndex(3, -1, "ArrowUp")).toBe(2);
    expect(nextMenuIndex(3, 1, "Home")).toBe(0);
    expect(nextMenuIndex(3, 1, "End")).toBe(2);
    expect(nextMenuIndex(0, -1, "ArrowDown")).toBe(-1);
  });
  test("菜单键盘钩子全局安装；Slider 组件被采用", () => {
    expect(read("client/src/App.tsx")).toContain("useMenuArrowKeys()");
    expect(read("client/src/components/canvas/cards/ShapeCardMenu.tsx")).toContain("<Slider");
    expect(
      read("client/src/components/panels/inspector/ShapeStyleSection.tsx"),
    ).toContain("<Slider");
  });
});
