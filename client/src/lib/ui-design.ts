// UI design mode (ui-designer skill model, adapted to a canvas card):
// one card = one frame (画板) whose design.json lives in node.data.uiDesign.
// Pure logic only — rendering in ../UiDesign.tsx, AI in server actions.
// Everything here is unit-tested in tests/ui-design.test.ts.
// The insertable component library lives in lib/ui-components.ts
// (v1.3.9 split) and is re-exported below.
import { UI_COMPONENTS } from "./ui-components";
export { UI_COMPONENTS, type UiComponentDef } from "./ui-components";

export const UI_ELEMENT_TYPES = [
  "box", "text", "button", "input", "image", "icon", "divider", "badge",
  "avatar", "toggle", "checkbox", "select", "tabs", "table", "chart", "card",
  "lottie",
] as const;
export type UiElementType = (typeof UI_ELEMENT_TYPES)[number];

export interface UiElement {
  id: string;
  type: UiElementType;
  name: string;
  x: number; y: number; w: number; h: number;
  text: string;
  fill: string;   // token name or #hex or ""
  color: string;  // token name or #hex or ""
  fontSize: number;
  weight: number;
  radius: number; // -1 = follow theme radius
  opacity: number;
  hidden: boolean;
  locked: boolean;
  align: "left" | "center" | "right";
  items: string[];      // tabs / table columns
  rows: string[][];     // table rows
  data: number[];       // chart data
  chartKind: "bar" | "line" | "donut";
  checked: boolean;
  icon: string;
  /** Component variant state (Figma variants): default / pressed / disabled. */
  state: UiElementState;
  /** Prototype flow: canvas node id of the UI board this element jumps
   *  to when tapped in prototype preview; 0 = no jump. */
  linkNodeId: number;
  /** Component note （组件注释）: intent / handoff remark, exported
   *  as a code comment and design.json props.note. */
  note: string;
}
export const UI_ELEMENT_STATES = ["default", "pressed", "disabled"] as const;
export type UiElementState = (typeof UI_ELEMENT_STATES)[number];
export const UI_STATE_LABELS: Record<UiElementState, string> = {
  default: "默认", pressed: "按下", disabled: "禁用",
};

export interface UiTheme {
  primary: string; onPrimary: string; bg: string; surface: string;
  surface2: string; text: string; muted: string; border: string;
  success: string; warning: string; danger: string;
  radius: number; fontSize: number;
  /** Spacing base unit (pt): the exported space scale derives from
   *  it (xs = unit/2 … 2xl = unit×6); 8 = the iOS 8pt grid. */
  space: number;
}

export interface UiDesign {
  version: 1;
  name: string;
  frame: { preset: string; w: number; h: number };
  theme: UiTheme;
  elements: UiElement[];
  /** Manual walkthrough ticks （设计走查清单）, keyed by item key. */
  checklist?: Record<string, boolean>;
}

export const FRAME_PRESETS = [
  { key: "phone", label: "手机 390×844", w: 390, h: 844 },
  { key: "phone-sm", label: "手机小 360×740", w: 360, h: 740 },
  { key: "tablet", label: "平板 768×1024", w: 768, h: 1024 },
  { key: "desktop", label: "桌面 1440×900", w: 1440, h: 900 },
  { key: "desktop-sm", label: "桌面小 1280×800", w: 1280, h: 800 },
  { key: "square", label: "方形 800×800", w: 800, h: 800 },
] as const;

/* iOS design spec (apple-design skill / Apple HIG): semantic colours,
   type scale, layout constants. Values are the iOS system colours in
   their light/dark variants; components and AI generation follow the
   same spec so a generated screen reads as native iOS. */
export const IOS_LAYOUT = {
  margin: 16,          // layout margin (16/20)
  safeTop: 59,         // Dynamic Island safe area
  safeBottom: 34,      // home indicator safe area
  navBarH: 44,
  tabBarH: 49,
  tabBarTotalH: 83,    // 49 + 34 safe area
  touchTarget: 44,     // default control size
  rowH: 44,            // grouped list row
  searchH: 44,
  buttonH: 50,
  radiusCard: 12,
  radiusButton: 14,
  radiusSearch: 10,
} as const;

/** iOS text styles (Dynamic Type default sizes): name, size, weight. */
export const IOS_TYPE_SCALE = [
  { key: "largeTitle", label: "大标题", size: 34, weight: 700, leading: 41 },
  { key: "title1", label: "标题1", size: 28, weight: 700, leading: 34 },
  { key: "title2", label: "标题2", size: 22, weight: 700, leading: 28 },
  { key: "title3", label: "标题3", size: 20, weight: 600, leading: 25 },
  { key: "headline", label: "头条", size: 17, weight: 600, leading: 22 },
  { key: "body", label: "正文", size: 17, weight: 400, leading: 22 },
  { key: "callout", label: "标注", size: 16, weight: 400, leading: 21 },
  { key: "subheadline", label: "副标题", size: 15, weight: 400, leading: 20 },
  { key: "footnote", label: "脚注", size: 13, weight: 400, leading: 18 },
  { key: "caption1", label: "说明1", size: 12, weight: 400, leading: 16 },
  { key: "caption2", label: "说明2", size: 11, weight: 400, leading: 13 },
] as const;
export const IOS_FONT_SIZES: readonly number[] = IOS_TYPE_SCALE.map((s) => s.size);

export const THEME_PRESETS: { key: string; label: string; theme: UiTheme }[] = [
  {
    // iOS light: systemGroupedBackground / secondarySystemGroupedBackground,
    // label / secondaryLabel, separator, systemBlue tint.
    key: "ios-light", label: "iOS 浅色",
    theme: { primary: "#007aff", onPrimary: "#ffffff", bg: "#f2f2f7", surface: "#ffffff", surface2: "#e5e5ea", text: "#000000", muted: "#6e6e73", border: "#c6c6c8", success: "#34c759", warning: "#ff9500", danger: "#ff3b30", radius: 12, fontSize: 17, space: 8 },
  },
  {
    // iOS dark: same semantic roles, dark variants (systemBlue dark #0A84FF…).
    key: "ios-dark", label: "iOS 深色",
    theme: { primary: "#0a84ff", onPrimary: "#ffffff", bg: "#000000", surface: "#1c1c1e", surface2: "#2c2c2e", text: "#ffffff", muted: "#98989f", border: "#38383a", success: "#30d158", warning: "#ff9f0a", danger: "#ff453a", radius: 12, fontSize: 17, space: 8 },
  },
  {
    key: "dark", label: "深色",
    theme: { primary: "#cc4e02", onPrimary: "#ffffff", bg: "#101012", surface: "#1e1e23", surface2: "#2a2a31", text: "#f4f4f6", muted: "#a6a6b0", border: "#33333b", success: "#34d399", warning: "#fbbf24", danger: "#f87171", radius: 14, fontSize: 15, space: 8 },
  },
  {
    key: "light", label: "浅色",
    theme: { primary: "#cc4e02", onPrimary: "#ffffff", bg: "#f6f6f8", surface: "#ffffff", surface2: "#efeff2", text: "#17171a", muted: "#5f5f69", border: "#e2e2e8", success: "#059669", warning: "#b45309", danger: "#dc2626", radius: 14, fontSize: 15, space: 8 },
  },
  {
    key: "indigo", label: "靛蓝深色",
    theme: { primary: "#4f46e5", onPrimary: "#ffffff", bg: "#0b0f17", surface: "#111827", surface2: "#1b2436", text: "#e5e7eb", muted: "#94a3b8", border: "#263244", success: "#22c55e", warning: "#f59e0b", danger: "#ef4444", radius: 12, fontSize: 15, space: 8 },
  },
  {
    key: "mint", label: "薄荷浅色",
    theme: { primary: "#0f766e", onPrimary: "#ffffff", bg: "#f2f7f5", surface: "#ffffff", surface2: "#e6f0ec", text: "#12211d", muted: "#5c726b", border: "#d7e5df", success: "#059669", warning: "#d97706", danger: "#dc2626", radius: 16, fontSize: 15, space: 8 },
  },
];

export const HEX = /^#[0-9a-fA-F]{6}$/;
export function safeHex(v: unknown, fallback: string): string {
  return typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : fallback;
}
export const TOKEN_KEYS = ["primary", "onPrimary", "bg", "surface", "surface2", "text", "muted", "border", "success", "warning", "danger"] as const;
export type ThemeColorKey = (typeof TOKEN_KEYS)[number];

/** Resolve a token name / hex / "" to a concrete colour. */
export function resolveColor(theme: UiTheme, value: string, fallbackKey: ThemeColorKey): string {
  if (!value) return theme[fallbackKey];
  if ((TOKEN_KEYS as readonly string[]).includes(value)) return theme[value as ThemeColorKey];
  return safeHex(value, theme[fallbackKey]);
}

export function clampNum(v: unknown, fallback: number, lo: number, hi: number): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}
export function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}
let idSeq = 0;
export function newElementId(): string {
  idSeq += 1;
  return `el-${Date.now().toString(36)}-${idSeq}`;
}

export function makeElement(partial: Partial<UiElement> & { type: UiElementType }): UiElement {
  const defaults: Record<UiElementType, Partial<UiElement>> = {
    box: { name: "容器", w: 200, h: 120, fill: "surface" },
    text: { name: "文字", w: 220, h: 28, text: "文字", fontSize: 17 },
    button: { name: "按钮", w: 160, h: 50, text: "按钮", fill: "primary", color: "onPrimary", fontSize: 17, weight: 600, align: "center", radius: 14 },
    input: { name: "输入框", w: 260, h: 44, text: "请输入", fill: "surface2", color: "muted", fontSize: 17, radius: 10 },
    image: { name: "图片", w: 260, h: 160, fill: "surface2", text: "图片" },
    icon: { name: "图标", w: 28, h: 28, icon: "star", color: "text" },
    divider: { name: "分割线", w: 260, h: 1, fill: "border" },
    badge: { name: "徽章", w: 72, h: 26, text: "标签", fill: "primary", color: "onPrimary", fontSize: 12, weight: 600, align: "center", radius: 999 },
    avatar: { name: "头像", w: 44, h: 44, text: "鹿", fill: "surface2", align: "center", weight: 600, radius: 999 },
    toggle: { name: "开关", w: 51, h: 31, checked: true },
    checkbox: { name: "复选框", w: 180, h: 44, text: "选项", fontSize: 17, checked: true },
    select: { name: "下拉框", w: 260, h: 44, text: "请选择", fill: "surface2", color: "muted", fontSize: 17, radius: 10 },
    tabs: { name: "标签页", w: 320, h: 49, items: ["推荐", "关注", "我的"] },
    table: { name: "表格", w: 340, h: 180, items: ["名称", "数量", "状态"], rows: [["示例一", "12", "完成"], ["示例二", "8", "进行中"]] },
    chart: { name: "图表", w: 320, h: 180, data: [32, 54, 41, 68, 59, 82], chartKind: "bar" },
    card: { name: "卡片", w: 300, h: 140, fill: "surface", text: "卡片标题\n卡片说明文字" },
    // Lottie placeholder: text carries the animation file name the
    // exported code loads (animation.json by default).
    lottie: { name: "Lottie 动画", w: 260, h: 200, fill: "surface2", text: "animation.json", align: "center" },
  };
  const d = defaults[partial.type];
  return {
    id: partial.id && /^[a-zA-Z0-9-]{1,64}$/.test(partial.id) ? partial.id : newElementId(),
    type: partial.type,
    name: str(partial.name ?? d.name, 40) || (d.name as string),
    x: clampNum(partial.x, 16, -2000, 4000),
    y: clampNum(partial.y, 16, -2000, 4000),
    w: clampNum(partial.w ?? d.w, 120, 4, 3000),
    h: clampNum(partial.h ?? d.h, 40, 2, 3000),
    text: str(partial.text ?? d.text ?? "", 500),
    fill: str(partial.fill ?? d.fill ?? "", 32),
    color: str(partial.color ?? d.color ?? "", 32),
    fontSize: clampNum(partial.fontSize ?? d.fontSize, 15, 8, 96),
    weight: [400, 500, 600, 700, 800].includes(partial.weight ?? d.weight ?? 400) ? (partial.weight ?? d.weight ?? 400) : 400,
    radius: clampNum(partial.radius ?? d.radius, -1, -1, 999),
    opacity: clampNum(partial.opacity, 1, 0.05, 1),
    hidden: partial.hidden === true,
    locked: partial.locked === true,
    align: partial.align === "center" || partial.align === "right" ? partial.align : (d.align ?? "left"),
    items: Array.isArray(partial.items) ? partial.items.slice(0, 8).map((s) => str(s, 40)) : [...(d.items ?? [])],
    rows: Array.isArray(partial.rows)
      ? partial.rows.slice(0, 12).map((r) => (Array.isArray(r) ? r.slice(0, 6).map((s) => str(s, 60)) : []))
      : (d.rows ?? []).map((r) => [...r]),
    data: Array.isArray(partial.data)
      ? partial.data.slice(0, 24).map((n) => clampNum(n, 0, 0, 100000))
      : [...(d.data ?? [])],
    chartKind: partial.chartKind === "line" || partial.chartKind === "donut" ? partial.chartKind : "bar",
    checked: partial.checked ?? d.checked ?? false,
    icon: str(partial.icon ?? d.icon ?? "", 24),
    state: partial.state === "pressed" || partial.state === "disabled" ? partial.state : "default",
    linkNodeId: Math.max(0, Math.round(clampNum(partial.linkNodeId, 0, 0, 100000000))),
    note: str(partial.note, 300),
  };
}

export function defaultDesign(presetKey = "phone", themeKey = "ios-light"): UiDesign {
  const preset = FRAME_PRESETS.find((p) => p.key === presetKey) ?? { key: "phone", label: "手机 390×844", w: 390, h: 844 };
  const theme = (THEME_PRESETS.find((t) => t.key === themeKey) ?? THEME_PRESETS[0] as (typeof THEME_PRESETS)[number]).theme;
  const W = preset.w;
  const phone = W <= 430;
  const margin = W >= 1000 ? 32 : IOS_LAYOUT.margin;
  const cw = W - margin * 2;
  // iOS large-title page: content starts below the safe area, 34pt
  // large title, search field, grouped card, one prominent button,
  // tab bar pinned over the home-indicator safe area on phones.
  const top = phone ? 68 : 48; // below the 59pt safe area, on the 4pt grid
  const els: UiElement[] = [
    makeElement({ type: "text", name: "大标题", x: margin, y: top, w: cw - 60, h: 41, text: "新页面", fontSize: 34, weight: 700 }),
    makeElement({ type: "avatar", name: "头像", x: W - margin - 44, y: top, w: 44, h: 44, text: "我" }),
    makeElement({ type: "input", name: "搜索框", x: margin, y: top + 56, w: cw, h: IOS_LAYOUT.searchH, text: "搜索", radius: IOS_LAYOUT.radiusSearch }),
    makeElement({ type: "card", name: "主卡片", x: margin, y: top + 120, w: cw, h: 150, text: "主卡片\n点顶栏「UI 设计」打开编辑器，拖组件、改令牌，或让 AI 一句话生成。" }),
    makeElement({ type: "button", name: "主按钮", x: margin, y: top + 288, w: cw, h: IOS_LAYOUT.buttonH, text: "开始使用", radius: IOS_LAYOUT.radiusButton }),
  ];
  if (phone) {
    els.push(...iosTabBarElements(W, preset.h - IOS_LAYOUT.tabBarTotalH));
  }
  return { version: 1, name: "UI 设计", frame: { preset: preset.key, w: preset.w, h: preset.h }, theme: { ...theme }, elements: els };
}

/** iOS tab bar element group at a given y (49pt bar + 34pt safe area,
    hairline on top, filled-style icon + 11pt label, home indicator). */
export function iosTabBarElements(W: number, y0: number): UiElement[] {
  const tabs = [
    { icon: "home", label: "首页" },
    { icon: "grid", label: "发现" },
    { icon: "message", label: "消息" },
    { icon: "user", label: "我的" },
  ];
  const slot = W / tabs.length;
  const els: UiElement[] = [
    makeElement({ type: "box", name: "标签栏底", x: 0, y: y0, w: W, h: IOS_LAYOUT.tabBarTotalH, fill: "surface", radius: 0 }),
    makeElement({ type: "divider", name: "标签栏分割线", x: 0, y: y0, w: W, h: 1, fill: "border", radius: 0 }),
  ];
  tabs.forEach((tab, i) => {
    const cx = slot * i + slot / 2;
    const selected = i === 0;
    els.push(makeElement({
      type: "icon", name: `标签图标·${tab.label}`, x: cx - 14, y: y0 + 6, w: 28, h: 28,
      icon: tab.icon, color: selected ? "primary" : "muted",
    }));
    els.push(makeElement({
      type: "text", name: `标签文字·${tab.label}`, x: slot * i, y: y0 + 36, w: slot, h: 14,
      text: tab.label, fontSize: 11, weight: selected ? 600 : 400,
      color: selected ? "primary" : "muted", align: "center",
    }));
  });
  els.push(makeElement({
    type: "box", name: "Home 指示条", x: W / 2 - 67, y: y0 + IOS_LAYOUT.tabBarTotalH - 8, w: 134, h: 5,
    fill: "text", radius: 999, opacity: 0.85,
  }));
  return els;
}

/** Insert a component group below existing content (or at y). */
export function insertComponent(design: UiDesign, key: string, atY?: number): UiDesign {
  const def = UI_COMPONENTS.find((c) => c.key === key);
  if (!def) return design;
  const parts = def.build(design.frame.w);
  const groupH = Math.max(...parts.map((p) => (p.y ?? 0) + (p.h ?? 40)), 40);
  // A phone tab bar owns the bottom 83pt: new modules land above it,
  // not on top of it.
  const tabBarTop = design.frame.h - IOS_LAYOUT.tabBarTotalH;
  const hasTabBar = design.frame.w <= 430
    && design.elements.some((e) => e.y >= tabBarTop && e.x === 0 && e.w >= design.frame.w);
  const limit = hasTabBar && key !== "ios-tabbar" ? tabBarTop - 16 : design.frame.h - 16;
  const bottom = design.elements
    .filter((e) => !hasTabBar || e.y < tabBarTop)
    .reduce((mx, e) => Math.max(mx, e.y + e.h), 0);
  const y0 = atY ?? Math.min(bottom + 24, Math.max(16, limit - groupH));
  const els = parts.map((p) => makeElement({ ...p, type: p.type as UiElementType, y: (p.y ?? 0) + y0 }));
  return { ...design, elements: [...design.elements, ...els].slice(0, 200) };
}

export function designSummary(design: UiDesign): string {
  const counts = new Map<string, number>();
  for (const e of design.elements) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  return `画板 ${design.frame.w}×${design.frame.h} · ${design.elements.length} 个元素`;
}

/** One-tap state variants (Figma-style): duplicate an element into a
 *  默认 / 按下 / 禁用 row under the original so all three states can be
 *  reviewed and exported side by side. Copies keep the prototype link
 *  off (they are specimens, not flow hotspots). */
export function addStateVariants(design: UiDesign, elementId: string): UiDesign {
  const src = design.elements.find((e) => e.id === elementId);
  if (!src) return design;
  const gap = 16;
  const rowW = src.w * 3 + gap * 2;
  const startX = Math.max(0, Math.min(src.x, design.frame.w - rowW));
  const y = Math.min(src.y + src.h + 24, Math.max(0, design.frame.h - src.h - 16));
  const copies = UI_ELEMENT_STATES.map((state, i) =>
    makeElement({
      ...src,
      id: undefined,
      name: `${src.name}·${UI_STATE_LABELS[state]}`.slice(0, 40),
      x: Math.round(startX + i * (src.w + gap)),
      y: Math.round(y),
      state,
      linkNodeId: 0,
      locked: false,
    }),
  );
  return { ...design, elements: [...design.elements, ...copies] };
}

/** Prototype flow targets referenced by a design's elements. */
export function prototypeTargets(design: UiDesign): number[] {
  return [...new Set(
    design.elements.filter((e) => !e.hidden && e.linkNodeId > 0).map((e) => e.linkNodeId),
  )];
}


// v1.3.4 split: parse/serialise live in ui-design-io.ts.
export { parseDesign, serializeDesign, toSkillDesignJson } from "./ui-design-io";
