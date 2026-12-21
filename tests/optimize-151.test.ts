// v1.5.1 unified toggle controls: Switch / Checkbox / Radio /
// Slider in components/ui/Toggles, every hand-rolled switch and
// native checkbox replaced, native range/select share one CSS
// spec. Source guards keep new surfaces from re-rolling their own.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

function tsxFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) return tsxFiles(rel);
    return name.endsWith(".tsx") ? [rel] : [];
  });
}

describe("统一开关/勾选组件", () => {
  test("Toggles 导出 Switch/Checkbox/Radio/Slider 且经 ui 出口", () => {
    const toggles = read("client/src/components/ui/Toggles.tsx");
    for (const name of ["Switch", "Checkbox", "Radio", "Slider"]) {
      expect(toggles).toContain(`export function ${name}`);
    }
    // Review #350: no barrel; consumers import Toggles directly.
    expect(read("client/src/components/ui/index.ts")).not.toContain("from \"./");
  });

  test("开关 HIG 几何：51x31 轨道、27 旋钮、44 触控高", () => {
    const toggles = read("client/src/components/ui/Toggles.tsx");
    // Geometry lives in the component spec since v1.6.30.
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(css).toContain("width: 51px");
    expect(css).toContain("height: 31px");
    expect(css).toContain("width: 27px");
    expect(toggles).toContain("ui-switch-hit flex h-11");
    expect(toggles).toContain('role="switch"');
    expect(toggles).toContain("aria-checked={props.checked}");
  });

  test("勾选/单选 22px 盒、整行 >=44、焦点环、禁用只淡盒", () => {
    const toggles = read("client/src/components/ui/Toggles.tsx");
    expect(toggles.match(/ui-check-box/g)?.length).toBe(2);
    expect((["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"))).toContain("width: var(--s55)");
    expect(toggles.match(/min-h-11/g)?.length).toBeGreaterThanOrEqual(2);
    expect(toggles).toContain("peer-focus-visible:outline");
    expect(toggles).toContain("sr-only");
  });

  test("全站无散落原生 checkbox / 手写 switch（只剩 Toggles 内）", () => {
    for (const file of tsxFiles("client/src")) {
      if (file.endsWith("ui/Toggles.tsx")) continue;
      const src = read(file);
      expect(src, file).not.toContain('type="checkbox"');
      expect(src, file).not.toContain('role="switch"');
    }
  });

  test("原调用点全部改用统一组件，aria-label 不变", () => {
    const sites: [string, string][] = [
      ["client/src/components/panels/DataPanel.tsx", "自动备份开关"],
      ["client/src/components/panels/OpsTab.tsx", "流畅模式开关"],
      ["client/src/components/panels/UiChecklist.tsx", "走查项："],
      ["client/src/components/panels/TimelineCheck.tsx", "已确认`"],
      ["client/src/components/panels/PngExportDialog.tsx", "裁掉透明边距"],
      ["client/src/components/panels/BatchEditExtras.tsx", "以第一张卡为版式源套版"],
      ["client/src/components/panels/UiDesign.tsx", "选中状态"],
    ];
    for (const [file, label] of sites) {
      const src = read(file);
      expect(src, file).toContain(label);
      expect(src, file).toMatch(/<(Switch|Checkbox)\b/);
    }
  });

  test("开关令牌主题齐全（根=亮/暗，亮色副本已去重），关态不再用近乎不可见的 --border", () => {
    const tokens = read("client/src/styles/tokens.css");
    // v1.6.44: .theme-light inherits the :root light values and
    // only overrides --favorite/--panel, so switch tokens are
    // defined twice (light root + dark), not three times.
    expect(tokens.match(/--switch-on:/g)?.length).toBe(2);
    expect(tokens.match(/--switch-off:/g)?.length).toBe(2);
    expect(tokens).toContain("--switch-on: #34c759");
    expect(tokens).toContain("--switch-on: #30d158");
    expect(tokens).toContain(":root.theme-light");
  });

  test("滑杆/下拉规格归 ui 组件类（v1.6.22/23 收归）", () => {
    const css = (["components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms"].map((n) => read(`client/src/styles/${n}.css`)).join("\n"));
    expect(css).toContain(".ui-slider::-webkit-slider-thumb");
    expect(css).toContain(".ui-slider::-moz-range-progress");
    expect(css).not.toContain('input[type="range"]');
    expect(css).toMatch(/\.ui-select \{[^}]*appearance: none/);
  });

  test("分段选择触控高升到 36px", () => {
    const controls = read("client/src/components/ui/Controls.tsx");
    expect(controls).toContain("<ToggleChip");
    expect(controls).toContain("min-h-9 min-w-0 flex-1 truncate");
  });
});
