// v1.5.1 unified toggle controls: Switch / Checkbox / Radio /
// Slider in components/ui/Toggles, every hand-rolled switch and
// native checkbox replaced, native range/select share one CSS
// spec. Source guards keep new surfaces from re-rolling their own.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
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
    expect(read("client/src/components/ui/index.ts")).toContain(
      'export { Switch, Checkbox, Radio, Slider } from "./Toggles"',
    );
  });

  test("开关 HIG 几何：51x31 轨道、27 旋钮、44 触控高", () => {
    const toggles = read("client/src/components/ui/Toggles.tsx");
    expect(toggles).toContain("h-[31px] w-[51px]");
    expect(toggles).toContain("h-[27px] w-[27px]");
    expect(toggles).toContain("h-11 w-[59px]");
    expect(toggles).toContain('role="switch"');
    expect(toggles).toContain("aria-checked={props.checked}");
  });

  test("勾选/单选 22px 盒、整行 >=44、焦点环、禁用只淡盒", () => {
    const toggles = read("client/src/components/ui/Toggles.tsx");
    expect(toggles.match(/h-\[22px\] w-\[22px\]/g)?.length).toBe(2);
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

  test("开关令牌四套主题齐全，关态不再用近乎不可见的 --border", () => {
    const tokens = read("client/src/styles/tokens.css");
    expect(tokens.match(/--switch-on:/g)?.length).toBe(4);
    expect(tokens.match(/--switch-off:/g)?.length).toBe(4);
    expect(tokens).toContain("--switch-on: #34c759");
    expect(tokens).toContain("--switch-on: #30d158");
  });

  test("滑杆/下拉/原生勾选全局同一规格", () => {
    const css = read("client/src/styles/components.css");
    expect(css).toContain('input[type="range"]::-webkit-slider-thumb');
    expect(css).toContain('input[type="range"]::-moz-range-progress');
    expect(css).toContain("accent-color: var(--accent)");
    expect(css).toContain('input[type="checkbox"]:not(.sr-only)');
    expect(css).toMatch(/select \{[^}]*appearance: none/);
  });

  test("分段选择触控高升到 36px", () => {
    expect(read("client/src/components/ui/Controls.tsx")).toContain(
      "min-h-9 rounded-full px-2 py-2",
    );
  });
});
