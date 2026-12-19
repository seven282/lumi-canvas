// Design-token export, enhanced （设计令牌导出增强， v1.3.0): the
// same theme tokens in the shapes other tools eat — W3C design
// tokens JSON ($value/$type, Style Dictionary / Tokens Studio),
// SCSS variables, and a Tailwind v4 @theme block — beside the
// existing CSS variables export. One token table drives all three
// so formats can never drift apart.
import { IOS_LAYOUT, IOS_TYPE_SCALE, type UiDesign } from "./ui-design";

export interface TokenEntry {
  /** kebab-case name without prefix, e.g. "color-primary". */
  name: string;
  value: string;
  type: "color" | "dimension" | "number";
  group: "color" | "radius" | "font" | "space" | "layout";
}

export function tokenEntries(design: UiDesign): TokenEntry[] {
  const t = design.theme;
  const colors: [string, string][] = [
    ["color-primary", t.primary],
    ["color-on-primary", t.onPrimary],
    ["color-bg", t.bg],
    ["color-surface", t.surface],
    ["color-surface-2", t.surface2],
    ["color-text", t.text],
    ["color-muted", t.muted],
    ["color-border", t.border],
    ["color-success", t.success],
    ["color-warning", t.warning],
    ["color-danger", t.danger],
  ];
  const px = (n: number) => `${Math.round(n * 100) / 100}px`;
  return [
    ...colors.map(([name, value]): TokenEntry => ({
      name, value, type: "color", group: "color",
    })),
    { name: "radius-card", value: px(IOS_LAYOUT.radiusCard), type: "dimension", group: "radius" },
    { name: "radius-button", value: px(IOS_LAYOUT.radiusButton), type: "dimension", group: "radius" },
    { name: "radius-search", value: px(IOS_LAYOUT.radiusSearch), type: "dimension", group: "radius" },
    { name: "radius-md", value: px(t.radius), type: "dimension", group: "radius" },
    { name: "radius-lg", value: px(t.radius + 6), type: "dimension", group: "radius" },
    { name: "font-size-md", value: px(t.fontSize), type: "dimension", group: "font" },
    ...IOS_TYPE_SCALE.map((s): TokenEntry => ({
      name: `font-${s.key}`, value: px(s.size), type: "dimension", group: "font",
    })),
    { name: "space-unit", value: px(t.space), type: "dimension", group: "space" },
    { name: "space-xs", value: px(t.space / 2), type: "dimension", group: "space" },
    { name: "space-sm", value: px(t.space), type: "dimension", group: "space" },
    { name: "space-md", value: px(t.space * 2), type: "dimension", group: "space" },
    { name: "space-lg", value: px(t.space * 3), type: "dimension", group: "space" },
    { name: "space-xl", value: px(t.space * 4), type: "dimension", group: "space" },
    { name: "space-2xl", value: px(t.space * 6), type: "dimension", group: "space" },
    { name: "layout-margin", value: px(IOS_LAYOUT.margin), type: "dimension", group: "layout" },
    { name: "touch-target", value: px(IOS_LAYOUT.touchTarget), type: "dimension", group: "layout" },
    { name: "safe-area-top", value: px(IOS_LAYOUT.safeTop), type: "dimension", group: "layout" },
    { name: "safe-area-bottom", value: px(IOS_LAYOUT.safeBottom), type: "dimension", group: "layout" },
    { name: "nav-bar-height", value: px(IOS_LAYOUT.navBarH), type: "dimension", group: "layout" },
    { name: "tab-bar-height", value: px(IOS_LAYOUT.tabBarTotalH), type: "dimension", group: "layout" },
  ];
}

/** W3C design tokens JSON, grouped, for Style Dictionary etc. */
export function exportTokensJson(design: UiDesign): string {
  const groups: Record<string, Record<string, { $value: string; $type: string }>> = {};
  for (const entry of tokenEntries(design)) {
    const leaf = entry.name.replace(/^[a-z]+-/, "");
    const group = (groups[entry.group] ??= {});
    group[leaf] = { $value: entry.value, $type: entry.type };
  }
  return `${JSON.stringify(
    { $description: `${design.name || "UI 设计"} 设计令牌（无限画布工作台导出）`, ...groups },
    null,
    2,
  )}\n`;
}

/** SCSS variables: $color-primary: #007aff; … */
export function exportTokensScss(design: UiDesign): string {
  const lines = tokenEntries(design).map((e) => `$${e.name}: ${e.value};`);
  return `// ${design.name || "UI 设计"} 设计令牌（无限画布工作台导出）\n${lines.join("\n")}\n`;
}

/** Tailwind v4 @theme block: --color-primary etc. become utilities. */
export function exportTokensTailwind(design: UiDesign): string {
  const lines = tokenEntries(design).map((e) => `  --${e.name}: ${e.value};`);
  return `/* ${design.name || "UI 设计"} 设计令牌 · Tailwind v4（并入全局 CSS） */\n@theme {\n${lines.join("\n")}\n}\n`;
}
