// UI design mode (ui-designer skill model, adapted to a canvas card):
// one card = one frame (画板) whose design.json lives in node.data.uiDesign.
// Pure logic only — rendering in ../UiDesign.tsx, AI in server actions.
// Everything here is unit-tested in tests/ui-design.test.ts.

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

const HEX = /^#[0-9a-fA-F]{6}$/;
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

function clampNum(v: unknown, fallback: number, lo: number, hi: number): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}
function str(v: unknown, max: number): string {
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

/** Parse + sanitise stored/AI design JSON. Never throws. */
export function parseDesign(raw: string | undefined, fallbackPreset = "phone"): UiDesign {
  try {
    const v: unknown = JSON.parse(raw ?? "");
    if (!v || typeof v !== "object" || Array.isArray(v)) return defaultDesign(fallbackPreset);
    const o = v as Record<string, unknown>;
    const base = defaultDesign(fallbackPreset);
    const frameRaw = (o.frame ?? {}) as Record<string, unknown>;
    const preset = FRAME_PRESETS.find((p) => p.key === frameRaw.preset);
    const w = clampNum(frameRaw.w, preset?.w ?? base.frame.w, 200, 3000);
    const h = clampNum(frameRaw.h, preset?.h ?? base.frame.h, 200, 3000);
    const themeRaw = (o.theme ?? {}) as Record<string, unknown>;
    const theme: UiTheme = { ...base.theme };
    for (const k of TOKEN_KEYS) theme[k] = safeHex(themeRaw[k], base.theme[k]);
    theme.radius = clampNum(themeRaw.radius, base.theme.radius, 0, 48);
    theme.fontSize = clampNum(themeRaw.fontSize, base.theme.fontSize, 11, 22);
    theme.space = clampNum(themeRaw.space, base.theme.space, 2, 16);
    const seen = new Set<string>();
    const elements = (Array.isArray(o.elements) ? o.elements : [])
      .slice(0, 200)
      .flatMap((rawEl) => {
        if (!rawEl || typeof rawEl !== "object") return [];
        const e = rawEl as Record<string, unknown>;
        const type = UI_ELEMENT_TYPES.find((t) => t === e.type);
        if (!type) return [];
        const el = makeElement({ ...(e as Partial<UiElement>), type });
        if (seen.has(el.id)) el.id = newElementId();
        seen.add(el.id);
        // Colour fields: token or hex only, anything else dropped.
        for (const f of ["fill", "color"] as const) {
          if (el[f] && !(TOKEN_KEYS as readonly string[]).includes(el[f]) && !HEX.test(el[f])) el[f] = "";
        }
        return [el];
      });
    return {
      version: 1,
      name: str(o.name, 60) || "UI 设计",
      frame: { preset: preset?.key ?? "custom", w, h },
      theme,
      elements,
    };
  } catch {
    return defaultDesign(fallbackPreset);
  }
}

export function serializeDesign(design: UiDesign): string {
  return JSON.stringify(design);
}

/** design.json in the ui-designer skill shape (frames/nodes/theme). */
export function toSkillDesignJson(design: UiDesign): string {
  const nodes: Record<string, unknown> = {
    "f-main-root": {
      id: "f-main-root", type: "box", name: design.name, parent: null,
      children: design.elements.map((e) => e.id),
      x: 0, y: 0, w: design.frame.w, h: design.frame.h, opacity: 1,
      hidden: false, locked: false,
      layout: { mode: "absolute", gap: 0, padding: 0, align: "start", justify: "start" },
      style: { fill: "bg" }, props: {},
    },
  };
  for (const e of design.elements) {
    nodes[e.id] = {
      id: e.id, type: e.type, name: e.name, parent: "f-main-root", children: [],
      x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.w), h: Math.round(e.h),
      opacity: e.opacity, hidden: e.hidden, locked: e.locked,
      layout: { mode: "absolute", gap: 0, padding: 0, align: "start", justify: "start" },
      style: {
        ...(e.fill ? { fill: e.fill } : {}),
        ...(e.radius >= 0 ? { radius: e.radius } : {}),
        font: { size: e.fontSize, weight: e.weight, ...(e.color ? { color: e.color } : {}) },
      },
      props: {
        ...(e.text ? { text: e.text, label: e.text, placeholder: e.text } : {}),
        ...(e.items.length ? { items: e.items, columns: e.items } : {}),
        ...(e.rows.length ? { rows: e.rows } : {}),
        ...(e.data.length ? { data: e.data, kind: e.chartKind } : {}),
        ...(e.icon ? { name: e.icon } : {}),
        ...(e.type === "lottie" ? { lottieSrc: e.text || "animation.json" } : {}),
        checked: e.checked,
        ...(e.state !== "default" ? { state: e.state } : {}),
        ...(e.linkNodeId > 0 ? { prototypeTargetNodeId: e.linkNodeId } : {}),
      },
    };
  }
  return JSON.stringify({
    version: 1, name: design.name,
    theme: {
      font: "system-ui",
      colors: {
        bg: design.theme.bg, surface: design.theme.surface, surface2: design.theme.surface2,
        text: design.theme.text, muted: design.theme.muted, primary: design.theme.primary,
        onPrimary: design.theme.onPrimary, border: design.theme.border,
        success: design.theme.success, warning: design.theme.warning, danger: design.theme.danger,
      },
      radius: { sm: 6, md: design.theme.radius, lg: design.theme.radius + 6, xl: 24, full: 999 },
      space: {
        xs: design.theme.space / 2, sm: design.theme.space, md: design.theme.space * 2,
        lg: design.theme.space * 3, xl: design.theme.space * 4, "2xl": design.theme.space * 6,
      },
      fontSize: Object.fromEntries(IOS_TYPE_SCALE.map((s) => [s.key, s.size])),
      shadow: { sm: "0 1px 3px rgba(0,0,0,.12)", md: "0 8px 24px rgba(0,0,0,.16)", lg: "0 16px 44px rgba(0,0,0,.22)" },
    },
    frames: [{ id: "f-main", name: design.name, x: 0, y: 0, width: design.frame.w, height: design.frame.h, background: "bg" }],
    rootIds: { "f-main": "f-main-root" },
    nodes,
  }, null, 2);
}

/* ---- Component library: 30 insertable modules (element groups) ---- */
export interface UiComponentDef {
  key: string; label: string; group: string;
  build: (W: number) => Partial<UiElement>[];
}
const M = (W: number) => (W >= 1000 ? 32 : 16);
export const UI_COMPONENTS: UiComponentDef[] = [
  /* ---- iOS components (HIG): large title, nav bar, grouped list,
     tab bar, search field, segmented control, buttons, data card ---- */
  { key: "ios-large-title", label: "iOS 大标题", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "text", name: "大标题", x: m, y: 0, w: cw - 108, h: 41, text: "健康", fontSize: 34, weight: 700 },
      { type: "box", name: "通知按钮底", x: W - m - 96, y: 0, w: 44, h: 44, fill: "surface", radius: 999 },
      { type: "icon", name: "通知图标", x: W - m - 88, y: 8, w: 28, h: 28, icon: "bell" },
      { type: "avatar", name: "头像", x: W - m - 44, y: 0, w: 44, h: 44, text: "我", fill: "primary", color: "onPrimary" },
      { type: "text", name: "大标题副题", x: m, y: 45, w: cw, h: 18, text: "12月18日 · 星期五", color: "muted", fontSize: 13 },
    ];
  }},
  { key: "ios-navbar", label: "iOS 导航栏", group: "iOS", build: (W) => {
    const m = M(W);
    return [
      { type: "box", name: "导航栏底", x: 0, y: 0, w: W, h: IOS_LAYOUT.navBarH, fill: "surface", radius: 0 },
      { type: "divider", name: "导航栏分割线", x: 0, y: IOS_LAYOUT.navBarH, w: W, h: 1, fill: "border", radius: 0 },
      { type: "text", name: "返回", x: m, y: 11, w: 90, h: 22, text: "‹ 返回", color: "primary", fontSize: 17 },
      { type: "text", name: "导航标题", x: W / 2 - 80, y: 11, w: 160, h: 22, text: "详情", fontSize: 17, weight: 600, align: "center" },
      { type: "text", name: "导航操作", x: W - m - 60, y: 11, w: 60, h: 22, text: "编辑", color: "primary", fontSize: 17, align: "right" },
    ];
  }},
  { key: "ios-grouped-list", label: "iOS 分组列表", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2, rowH = 52;
    const rows = [
      { icon: "bell", fill: "danger", label: "消息通知", kind: "toggle" as const },
      { icon: "moon", fill: "primary", label: "深色模式", kind: "value" as const, value: "跟随系统" },
      { icon: "shield", fill: "success", label: "隐私与安全", kind: "chevron" as const },
    ];
    const els: Partial<UiElement>[] = [
      { type: "text", name: "分组标题", x: m + 16, y: 0, w: cw - 32, h: 18, text: "通用", color: "muted", fontSize: 13 },
      { type: "box", name: "分组卡底", x: m, y: 24, w: cw, h: rowH * rows.length, fill: "surface", radius: IOS_LAYOUT.radiusCard },
    ];
    rows.forEach((row, i) => {
      const y = 24 + i * rowH;
      els.push(
        { type: "box", name: `${row.label}图标底`, x: m + 16, y: y + 11, w: 30, h: 30, fill: row.fill, radius: 8 },
        { type: "icon", name: `${row.label}图标`, x: m + 21, y: y + 16, w: 20, h: 20, icon: row.icon, color: "onPrimary" },
        { type: "text", name: row.label, x: m + 58, y: y + 15, w: cw - 160, h: 22, text: row.label, fontSize: 17 },
      );
      if (row.kind === "toggle") {
        els.push({ type: "toggle", name: `${row.label}开关`, x: m + cw - 16 - 51, y: y + 10, w: 51, h: 31, checked: true });
      } else {
        if (row.kind === "value") {
          els.push({ type: "text", name: `${row.label}值`, x: m + cw - 140, y: y + 15, w: 100, h: 22, text: row.value, color: "muted", fontSize: 17, align: "right" });
        }
        els.push({ type: "text", name: `${row.label}箭头`, x: m + cw - 32, y: y + 13, w: 16, h: 24, text: "›", color: "muted", fontSize: 20, align: "center" });
      }
      if (i < rows.length - 1) {
        els.push({ type: "divider", name: `分组分割${i + 1}`, x: m + 58, y: y + rowH, w: cw - 58, h: 1, fill: "border", radius: 0 });
      }
    });
    return els;
  }},
  { key: "ios-tabbar", label: "iOS 标签栏", group: "iOS", build: (W) => iosTabBarElements(W, 0) },
  { key: "ios-search", label: "iOS 搜索栏", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "搜索栏底", x: m, y: 0, w: cw, h: IOS_LAYOUT.searchH, fill: "surface2", radius: IOS_LAYOUT.radiusSearch },
      { type: "icon", name: "搜索图标", x: m + 12, y: 12, w: 20, h: 20, icon: "search", color: "muted" },
      { type: "text", name: "搜索占位", x: m + 40, y: 11, w: cw - 56, h: 22, text: "搜索", color: "muted", fontSize: 17 },
    ];
  }},
  { key: "ios-segmented", label: "iOS 分段控件", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2, seg = (cw - 8) / 3;
    const labels = ["日", "周", "月"];
    const els: Partial<UiElement>[] = [
      { type: "box", name: "分段底", x: m, y: 0, w: cw, h: 44, fill: "surface2", radius: 10 },
      { type: "box", name: "分段选中", x: m + 4, y: 4, w: seg, h: 36, fill: "surface", radius: 8 },
    ];
    labels.forEach((label, i) => {
      els.push({
        type: "text", name: `分段·${label}`, x: m + 4 + seg * i, y: 12, w: seg, h: 20,
        text: label, fontSize: 15, weight: i === 0 ? 600 : 400, align: "center",
      });
    });
    return els;
  }},
  { key: "ios-buttons", label: "iOS 按钮组", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "button", name: "主按钮", x: m, y: 0, w: cw, h: IOS_LAYOUT.buttonH, text: "继续", radius: IOS_LAYOUT.radiusButton },
      { type: "button", name: "次按钮", x: m, y: 62, w: cw, h: IOS_LAYOUT.buttonH, text: "稍后再说", fill: "surface", color: "primary", radius: IOS_LAYOUT.radiusButton },
      { type: "text", name: "危险操作", x: m, y: 126, w: cw, h: 22, text: "删除账户", color: "danger", fontSize: 17, align: "center" },
    ];
  }},
  { key: "ios-data-card", label: "iOS 数据卡", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "数据卡底", x: m, y: 0, w: cw, h: 132, fill: "surface", radius: 16 },
      { type: "icon", name: "数据卡图标", x: m + 16, y: 16, w: 20, h: 20, icon: "zap", color: "success" },
      { type: "text", name: "数据卡标题", x: m + 42, y: 15, w: 160, h: 20, text: "今日步数", color: "muted", fontSize: 15, weight: 600 },
      { type: "text", name: "数据卡目标", x: m + cw - 116, y: 16, w: 100, h: 18, text: "目标 10,000 步", color: "muted", fontSize: 13, align: "right" },
      { type: "text", name: "数据卡数字", x: m + 16, y: 44, w: cw - 120, h: 36, text: "8,432 步", fontSize: 28, weight: 700 },
      { type: "text", name: "数据卡百分比", x: m + cw - 96, y: 50, w: 80, h: 28, text: "84%", color: "success", fontSize: 20, weight: 700, align: "right" },
      { type: "box", name: "进度槽", x: m + 16, y: 100, w: cw - 32, h: 8, fill: "surface2", radius: 999 },
      { type: "box", name: "进度条", x: m + 16, y: 100, w: Math.round((cw - 32) * 0.84), h: 8, fill: "success", radius: 999 },
    ];
  }},
  { key: "navbar", label: "顶部导航栏", group: "导航", build: (W) => [
    { type: "box", name: "导航栏底", x: 0, y: 0, w: W, h: 64, fill: "surface", radius: 0 },
    { type: "text", name: "导航标题", x: M(W), y: 18, w: 200, h: 30, text: "应用名", fontSize: 19, weight: 700 },
    { type: "icon", name: "搜索图标", x: W - M(W) - 84, y: 14, w: 36, h: 36, icon: "search" },
    { type: "avatar", name: "导航头像", x: W - M(W) - 40, y: 12, w: 40, h: 40, text: "我" },
  ]},
  { key: "tabbar", label: "底部标签栏", group: "导航", build: (W) => [
    { type: "box", name: "标签栏底", x: 0, y: 0, w: W, h: 72, fill: "surface", radius: 0 },
    { type: "tabs", name: "底部标签", x: M(W), y: 14, w: W - M(W) * 2, h: 44, items: ["首页", "发现", "消息", "我的"] },
  ]},
  { key: "sidebar", label: "侧边栏", group: "导航", build: () => [
    { type: "box", name: "侧边栏底", x: 0, y: 0, w: 220, h: 560, fill: "surface" },
    { type: "text", name: "侧栏标题", x: 20, y: 20, w: 180, h: 30, text: "工作台", fontSize: 19, weight: 700 },
    { type: "tabs", name: "侧栏菜单", x: 20, y: 72, w: 180, h: 44, items: ["概览", "项目", "设置"] },
    { type: "button", name: "侧栏按钮", x: 20, y: 480, w: 180, h: 46, text: "新建项目" },
  ]},
  { key: "search", label: "搜索框", group: "输入", build: (W) => [
    { type: "input", name: "搜索框", x: M(W), y: 0, w: W - M(W) * 2, h: 50, text: "搜索…" },
  ]},
  { key: "form", label: "登录表单", group: "输入", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 420), x = (W - cw) / 2;
    return [
      { type: "text", name: "表单标题", x, y: 0, w: cw, h: 36, text: "欢迎回来", fontSize: 26, weight: 700 },
      { type: "text", name: "表单副标题", x, y: 44, w: cw, h: 24, text: "登录继续使用", color: "muted", fontSize: 14 },
      { type: "input", name: "邮箱输入", x, y: 88, w: cw, h: 52, text: "邮箱" },
      { type: "input", name: "密码输入", x, y: 156, w: cw, h: 52, text: "密码" },
      { type: "checkbox", name: "记住我", x, y: 224, w: 160, h: 32, text: "记住我" },
      { type: "button", name: "登录按钮", x, y: 268, w: cw, h: 54, text: "登录" },
    ];
  }},
  { key: "hero", label: "英雄区", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "badge", name: "英雄徽章", x: m, y: 0, w: 96, h: 28, text: "新功能" },
      { type: "text", name: "英雄标题", x: m, y: 44, w: cw, h: 88, text: "一句话说清\n产品价值", fontSize: 36, weight: 800 },
      { type: "text", name: "英雄副标题", x: m, y: 144, w: cw, h: 48, text: "副标题补充说明，让访客三秒内知道这是什么、能做什么。", color: "muted", fontSize: 16 },
      { type: "button", name: "英雄主按钮", x: m, y: 208, w: 168, h: 52, text: "免费开始" },
      { type: "button", name: "英雄次按钮", x: m + 184, y: 208, w: 140, h: 52, text: "看演示", fill: "surface2", color: "text" },
    ];
  }},
  { key: "stats", label: "指标行", group: "内容", build: (W) => {
    const m = M(W), gap = 12, cw = (W - m * 2 - gap * 2) / 3;
    return ["总收入\n¥12,480", "订单\n328", "转化率\n4.6%"].map((t, i) => ({
      type: "card" as const, name: `指标卡${i + 1}`, x: m + i * (cw + gap), y: 0, w: cw, h: 104, text: t,
    }));
  }},
  { key: "list-item", label: "列表项", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "列表项底", x: m, y: 0, w: cw, h: 76, fill: "surface" },
      { type: "avatar", name: "列表头像", x: m + 14, y: 14, w: 48, h: 48, text: "鹿" },
      { type: "text", name: "列表标题", x: m + 76, y: 14, w: cw - 140, h: 24, text: "列表标题", weight: 600, fontSize: 16 },
      { type: "text", name: "列表副标题", x: m + 76, y: 42, w: cw - 140, h: 22, text: "副标题说明", color: "muted", fontSize: 13 },
      { type: "badge", name: "列表徽章", x: m + cw - 66, y: 25, w: 52, h: 26, text: "新" },
    ];
  }},
  { key: "card-grid", label: "卡片网格", group: "内容", build: (W) => {
    const m = M(W), gap = 12, cw = (W - m * 2 - gap) / 2;
    return [0, 1, 2, 3].map((i) => ({
      type: "card" as const, name: `网格卡${i + 1}`,
      x: m + (i % 2) * (cw + gap), y: Math.floor(i / 2) * 152, w: cw, h: 140,
      text: `卡片 ${i + 1}\n说明文字`,
    }));
  }},
  { key: "profile", label: "个人主页头", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "主页头底", x: m, y: 0, w: cw, h: 190, fill: "surface" },
      { type: "avatar", name: "主页头像", x: m + 20, y: 24, w: 72, h: 72, text: "鹿" },
      { type: "text", name: "主页名字", x: m + 20, y: 110, w: cw - 40, h: 30, text: "小鹿 lumi", fontSize: 22, weight: 700 },
      { type: "text", name: "主页简介", x: m + 20, y: 144, w: cw - 40, h: 24, text: "平时软乎乎，被惹毛就耷拉眼", color: "muted", fontSize: 14 },
    ];
  }},
  { key: "pricing", label: "定价卡", group: "内容", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 360), x = (W - cw) / 2;
    return [
      { type: "card", name: "定价卡底", x, y: 0, w: cw, h: 300, text: "专业版\n¥29 / 月\n\n· 全部功能\n· 优先支持\n· 无限项目" },
      { type: "button", name: "定价按钮", x: x + 20, y: 232, w: cw - 40, h: 50, text: "升级专业版" },
    ];
  }},
  { key: "empty", label: "空状态", group: "状态", build: (W) => {
    const cw = Math.min(W - 64, 320), x = (W - cw) / 2;
    return [
      { type: "icon", name: "空状态图标", x: W / 2 - 28, y: 0, w: 56, h: 56, icon: "inbox", color: "muted" },
      { type: "text", name: "空状态标题", x, y: 72, w: cw, h: 28, text: "还没有内容", fontSize: 18, weight: 600, align: "center" },
      { type: "text", name: "空状态说明", x, y: 106, w: cw, h: 44, text: "创建第一条，开始使用。", color: "muted", fontSize: 14, align: "center" },
      { type: "button", name: "空状态按钮", x: W / 2 - 80, y: 162, w: 160, h: 48, text: "新建" },
    ];
  }},
  { key: "modal", label: "弹窗", group: "状态", build: (W) => {
    const cw = Math.min(W - 48, 400), x = (W - cw) / 2;
    return [
      { type: "card", name: "弹窗底", x, y: 0, w: cw, h: 240, text: "确认删除？\n删除后无法恢复，请确认。" },
      { type: "button", name: "弹窗取消", x: x + 20, y: 168, w: (cw - 52) / 2, h: 50, text: "取消", fill: "surface2", color: "text" },
      { type: "button", name: "弹窗确认", x: x + 32 + (cw - 52) / 2, y: 168, w: (cw - 52) / 2, h: 50, text: "删除", fill: "danger", color: "onPrimary" },
    ];
  }},
  { key: "settings", label: "设置列表", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "设置底", x: m, y: 0, w: cw, h: 208, fill: "surface" },
      { type: "text", name: "设置项1", x: m + 18, y: 20, w: cw - 120, h: 26, text: "消息通知", fontSize: 16 },
      { type: "toggle", name: "通知开关", x: m + cw - 82, y: 14, w: 64, h: 36, checked: true },
      { type: "divider", name: "设置分割1", x: m + 18, y: 68, w: cw - 36, h: 2 },
      { type: "text", name: "设置项2", x: m + 18, y: 86, w: cw - 120, h: 26, text: "深色模式", fontSize: 16 },
      { type: "toggle", name: "深色开关", x: m + cw - 82, y: 80, w: 64, h: 36, checked: false },
      { type: "divider", name: "设置分割2", x: m + 18, y: 134, w: cw - 36, h: 2 },
      { type: "text", name: "设置项3", x: m + 18, y: 152, w: cw - 120, h: 26, text: "语言", fontSize: 16 },
      { type: "select", name: "语言选择", x: m + cw - 138, y: 144, w: 120, h: 42, text: "简体中文" },
    ];
  }},
  { key: "chat", label: "聊天列表", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "气泡左", x: m, y: 0, w: cw * 0.72, h: 64, fill: "surface" },
      { type: "text", name: "气泡左文", x: m + 16, y: 14, w: cw * 0.72 - 32, h: 40, text: "你好，这版设计怎么样？", fontSize: 15 },
      { type: "box", name: "气泡右", x: m + cw * 0.28, y: 80, w: cw * 0.72, h: 64, fill: "primary" },
      { type: "text", name: "气泡右文", x: m + cw * 0.28 + 16, y: 94, w: cw * 0.72 - 32, h: 40, text: "不错，主按钮再大一点。", color: "onPrimary", fontSize: 15 },
      { type: "input", name: "聊天输入", x: m, y: 164, w: cw - 76, h: 50, text: "输入消息…" },
      { type: "button", name: "发送按钮", x: m + cw - 64, y: 164, w: 64, h: 50, text: "发送" },
    ];
  }},
  { key: "table-page", label: "数据表格", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "text", name: "表格标题", x: m, y: 0, w: 220, h: 32, text: "订单列表", fontSize: 22, weight: 700 },
      { type: "button", name: "表格新建", x: m + cw - 120, y: 0, w: 120, h: 44, text: "新建订单" },
      { type: "table", name: "订单表格", x: m, y: 60, w: cw, h: 220, items: ["订单号", "金额", "状态"], rows: [["#1001", "¥128", "已完成"], ["#1002", "¥256", "待发货"], ["#1003", "¥89", "已完成"]] },
    ];
  }},
  { key: "chart-card", label: "图表卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "图表卡底", x: m, y: 0, w: cw, h: 280, text: "本周访问\n" },
      { type: "chart", name: "访问图表", x: m + 18, y: 76, w: cw - 36, h: 180, data: [32, 54, 41, 68, 59, 82, 74], chartKind: "bar" },
    ];
  }},
  { key: "banner", label: "横幅图", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "image", name: "横幅图", x: m, y: 0, w: cw, h: Math.round(cw * 0.42), text: "横幅图片" },
      { type: "text", name: "横幅标题", x: m, y: Math.round(cw * 0.42) + 14, w: cw, h: 30, text: "横幅标题", fontSize: 20, weight: 700 },
      { type: "text", name: "横幅说明", x: m, y: Math.round(cw * 0.42) + 50, w: cw, h: 44, text: "横幅说明文字，两行以内说清。", color: "muted", fontSize: 14 },
    ];
  }},
  { key: "chips", label: "筛选标签", group: "导航", build: (W) => {
    const m = M(W);
    return ["全部", "推荐", "最新", "热门"].map((t, i) => ({
      type: "badge" as const, name: `筛选${t}`, x: m + i * 84, y: 0, w: 72, h: 36, text: t,
      fill: i === 0 ? "primary" : "surface2", color: i === 0 ? "onPrimary" : "text", fontSize: 14,
    }));
  }},
  { key: "progress", label: "进度卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "进度卡底", x: m, y: 0, w: cw, h: 132, text: "本月目标\n已完成 68%" },
      { type: "box", name: "进度槽", x: m + 18, y: 92, w: cw - 36, h: 12, fill: "surface2", radius: 999 },
      { type: "box", name: "进度条", x: m + 18, y: 92, w: Math.round((cw - 36) * 0.68), h: 12, fill: "primary", radius: 999 },
    ];
  }},
  { key: "product", label: "商品卡", group: "内容", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 320), x = (W - cw) / 2;
    return [
      { type: "card", name: "商品卡底", x, y: 0, w: cw, h: 330, text: "" },
      { type: "image", name: "商品图", x: x + 14, y: 14, w: cw - 28, h: 180, text: "商品图片" },
      { type: "text", name: "商品名", x: x + 18, y: 208, w: cw - 36, h: 28, text: "商品名称", fontSize: 18, weight: 600 },
      { type: "text", name: "商品价", x: x + 18, y: 242, w: 140, h: 30, text: "¥199", color: "primary", fontSize: 22, weight: 700 },
      { type: "button", name: "购买按钮", x: x + cw - 128, y: 262, w: 110, h: 46, text: "加入购物车" },
    ];
  }},
  { key: "wallet", label: "钱包余额卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "余额卡底", x: m, y: 0, w: cw, h: 180, fill: "primary" },
      { type: "text", name: "余额标签", x: m + 22, y: 24, w: 160, h: 24, text: "总余额", color: "onPrimary", fontSize: 14 },
      { type: "text", name: "余额数字", x: m + 22, y: 54, w: cw - 44, h: 48, text: "¥12,480.00", color: "onPrimary", fontSize: 36, weight: 800 },
      { type: "button", name: "充值按钮", x: m + 22, y: 118, w: 110, h: 44, text: "充值", fill: "surface", color: "text" },
      { type: "button", name: "提现按钮", x: m + 146, y: 118, w: 110, h: 44, text: "提现", fill: "surface2", color: "text" },
    ];
  }},
  { key: "calendar", label: "日程卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "日程卡底", x: m, y: 0, w: cw, h: 220, text: "今天的日程\n" },
      { type: "text", name: "日程1", x: m + 18, y: 76, w: cw - 36, h: 28, text: "09:00  团队晨会", fontSize: 15 },
      { type: "text", name: "日程2", x: m + 18, y: 118, w: cw - 36, h: 28, text: "14:00  设计评审", fontSize: 15 },
      { type: "text", name: "日程3", x: m + 18, y: 160, w: cw - 36, h: 28, text: "17:30  健身", fontSize: 15 },
    ];
  }},
  { key: "music", label: "播放器", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "image", name: "专辑封面", x: m, y: 0, w: cw, h: cw, text: "专辑封面" },
      { type: "text", name: "歌名", x: m, y: cw + 18, w: cw, h: 32, text: "歌曲名", fontSize: 22, weight: 700, align: "center" },
      { type: "text", name: "歌手", x: m, y: cw + 56, w: cw, h: 24, text: "歌手", color: "muted", fontSize: 14, align: "center" },
      { type: "button", name: "播放按钮", x: W / 2 - 36, y: cw + 96, w: 72, h: 72, text: "▶", radius: 999 },
    ];
  }},
  { key: "article", label: "文章卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "badge", name: "文章分类", x: m, y: 0, w: 72, h: 28, text: "设计" },
      { type: "text", name: "文章标题", x: m, y: 42, w: cw, h: 64, text: "文章标题写在这里\n最多两行", fontSize: 26, weight: 700 },
      { type: "text", name: "文章摘要", x: m, y: 118, w: cw, h: 66, text: "摘要三行以内，勾起阅读兴趣，不重复标题信息。", color: "muted", fontSize: 15 },
      { type: "avatar", name: "作者头像", x: m, y: 198, w: 36, h: 36, text: "作" },
      { type: "text", name: "作者名", x: m + 48, y: 204, w: 200, h: 24, text: "作者 · 5 分钟读完", color: "muted", fontSize: 13 },
    ];
  }},
  { key: "steps", label: "步骤条", group: "导航", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "tabs", name: "步骤", x: m, y: 0, w: cw, h: 48, items: ["1 填写", "2 确认", "3 完成"] },
      { type: "divider", name: "步骤线", x: m, y: 56, w: cw, h: 2 },
    ];
  }},
  { key: "alert", label: "提示条", group: "状态", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "提示条底", x: m, y: 0, w: cw, h: 60, fill: "surface2" },
      { type: "icon", name: "提示图标", x: m + 14, y: 14, w: 32, h: 32, icon: "bell", color: "warning" },
      { type: "text", name: "提示文字", x: m + 56, y: 18, w: cw - 76, h: 28, text: "系统今晚 23:00 维护", fontSize: 15 },
    ];
  }},
  { key: "rating", label: "评分卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "评分卡底", x: m, y: 0, w: cw, h: 150, text: "给这次体验打分\n" },
      { type: "text", name: "星级", x: m + 18, y: 72, w: cw - 36, h: 36, text: "★★★★☆", color: "warning", fontSize: 30 },
    ];
  }},
  { key: "map-card", label: "地图卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "image", name: "地图占位", x: m, y: 0, w: cw, h: 220, text: "地图" },
      { type: "card", name: "地点卡", x: m + 14, y: 150, w: cw - 28, h: 96, text: "地点名称\n地址 · 距离 1.2km" },
    ];
  }},
  { key: "cta", label: "底部行动栏", group: "导航", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "行动栏底", x: 0, y: 0, w: W, h: 84, fill: "surface", radius: 0 },
      { type: "text", name: "行动栏价", x: m, y: 24, w: 140, h: 34, text: "¥199", fontSize: 26, weight: 800 },
      { type: "button", name: "行动栏按钮", x: m + cw - 180, y: 16, w: 180, h: 54, text: "立即购买" },
    ];
  }},
  { key: "lottie-anim", label: "Lottie 动画", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "lottie", name: "Lottie 动画", x: m, y: 0, w: cw, h: Math.round(cw * 0.72), text: "animation.json" },
      { type: "text", name: "动画说明", x: m, y: Math.round(cw * 0.72) + 12, w: cw, h: 24, text: "把 animation.json 换成自己的 Lottie 文件", color: "muted", fontSize: 13, align: "center" },
    ];
  }},
];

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

/* ---- Critique (deterministic, rubric-based) ----
   Two rubrics in one pass: Apple HIG (safe area / type scale /
   contrast / targets) and anti-slop (anti-slop-design skill: the
   generic-AI tropes — emoji icons, indigo/purple, cookie-cutter
   3-card grids, vanity stats, screaming eyebrows, duplicated
   metrics, badge clutter, placeholder copy, over-rounding).
   Every finding that can be fixed mechanically carries a one-tap
   fix; fixes are ordinary edits, so editor undo covers them. */
export interface UiFinding {
  id: string;
  severity: "high" | "medium" | "low";
  /** hig = iOS spec, slop = AI味 (anti-slop rubric) */
  category: "hig" | "slop";
  title: string;
  detail: string;
  targetId: string | null;
  fix:
    | "contrast" | "clamp-inside" | "target-size" | "snap-grid"
    | "font-size" | "safe-area" | "type-scale"
    | "strip-emoji" | "de-purple" | "break-card-grid" | "strip-copy"
    | "sentence-case" | "trim-badges" | "dedupe-metric"
    | "restrain-radius" | "tokenize-colors" | "demote-buttons"
    | "left-align"
    | null;
}

/** Pictographic emoji only — ★☆✓›· are typographic glyphs real
 *  products use (ratings, checks, chevrons) and stay. */
const EMOJI_RE = /[\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}\u{2600}-\u{2604}\u{2614}\u{2615}\u{2693}\u{26A1}\u{2708}\u{2712}\u{2764}\u{2B50}\u{FE0F}]/u;
export function hasEmoji(s: string): boolean {
  return EMOJI_RE.test(s);
}
export function stripEmojiText(s: string): string {
  return s.replace(new RegExp(EMOJI_RE.source, "gu"), "").replace(/[ \t]{2,}/g, " ").trim();
}
/** Indigo/violet — the default AI palette (hue 238–292, saturated). */
export function isIndigoPurple(hex: string): boolean {
  if (!HEX.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 0.18) return false;
  let hue = 0;
  if (max === r) hue = ((g - b) / (max - min)) % 6;
  else if (max === g) hue = (b - r) / (max - min) + 2;
  else hue = (r - g) / (max - min) + 4;
  hue = (hue * 60 + 360) % 360;
  return hue >= 238 && hue <= 292;
}
/** Vanity / placeholder copy: numbers and phrases with no source,
 *  the filler real products never ship. */
const SLOP_COPY = [
  "99.99%", "99.9%", "10x", "100x", "50k+", "行业领先", "业界领先",
  "极致体验", "赋能", "一站式", "全方位", "颠覆式", "重新定义",
  "Lorem ipsum", "lorem ipsum", "示例一", "示例二", "示例三",
  "占位文字", "占位图", "XXX", "xxx",
];
export function slopCopyIn(s: string): string | null {
  return SLOP_COPY.find((p) => s.includes(p)) ?? null;
}
export function stripSlopCopy(s: string): string {
  let out = s;
  for (const p of SLOP_COPY) out = out.split(p).join("");
  return out.replace(/[ \t]{2,}/g, " ").replace(/^[\s·,，、:：-]+|[\s·,，、:：-]+$/g, "").trim();
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
}
export function uiContrast(a: string, b: string): number {
  const la = luminance(safeHex(a, "#000000"));
  const lb = luminance(safeHex(b, "#ffffff"));
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function critiqueDesign(design: UiDesign): UiFinding[] {
  const out: UiFinding[] = [];
  const { theme, frame } = design;
  let seq = 0;
  const add = (f: Omit<UiFinding, "id" | "category"> & { category?: UiFinding["category"] }) => {
    seq += 1;
    out.push({ category: "hig", ...f, id: `f-${seq}` });
  };
  const visible = design.elements.filter((e) => !e.hidden);
  if (visible.length === 0) {
    add({ severity: "high", title: "画板是空的", detail: "先从组件库插入模块，或让 AI 一句话生成界面。", targetId: null, fix: null });
    return out;
  }
  const phone = frame.w <= 430;
  for (const e of visible) {
    if (e.x < 0 || e.y < 0 || e.x + e.w > frame.w + 1 || e.y + e.h > frame.h + 1) {
      add({ severity: "high", title: `「${e.name}」超出画板`, detail: `位置 ${Math.round(e.x)},${Math.round(e.y)} 尺寸 ${Math.round(e.w)}×${Math.round(e.h)}，画板 ${frame.w}×${frame.h}。`, targetId: e.id, fix: "clamp-inside" });
    }
    // HIG: default control size 44×44pt (the switch's visual 51×31 is
    // the system size, its hit area is larger — exempt).
    const interactive = ["button", "input", "select", "checkbox", "tabs"].includes(e.type);
    if (interactive && (e.h < IOS_LAYOUT.touchTarget || (e.type === "button" && e.w < IOS_LAYOUT.touchTarget))) {
      add({ severity: "medium", title: `「${e.name}」点击区域偏小`, detail: `高 ${Math.round(e.h)}pt，iOS 规范默认控件 44×44pt，太小容易误触。`, targetId: e.id, fix: "target-size" });
    }
    // HIG safe areas on phones: keep tappable content clear of the
    // Dynamic Island (top 59pt) and home indicator (bottom 34pt).
    if (phone && interactive && e.y < IOS_LAYOUT.safeTop && e.y + e.h > 20) {
      add({ severity: "medium", title: `「${e.name}」侵入顶部安全区`, detail: `y=${Math.round(e.y)}pt，灵动岛安全区高 ${IOS_LAYOUT.safeTop}pt，可点内容应下移到安全区以下。`, targetId: e.id, fix: "safe-area" });
    } else if (phone && interactive && e.y + e.h > frame.h - 20 && e.y < frame.h - IOS_LAYOUT.safeBottom) {
      add({ severity: "medium", title: `「${e.name}」侵入底部安全区`, detail: `底边距画板底 ${Math.round(frame.h - e.y - e.h)}pt，Home 指示条安全区 ${IOS_LAYOUT.safeBottom}pt，按钮应上移避开。`, targetId: e.id, fix: "safe-area" });
    }
    if (e.type === "tabs" && e.items.length > 5) {
      add({ severity: "medium", title: `「${e.name}」标签太多`, detail: `${e.items.length} 个标签，iOS 标签栏建议不超过 5 个，多了会挤进「更多」。`, targetId: e.id, fix: null });
    }
    if (e.state !== "disabled" && ["text", "button", "badge", "card"].includes(e.type) && e.text.trim()) {
      const fg = resolveColor(theme, e.color, e.type === "button" || e.type === "badge" ? "onPrimary" : "text");
      const bg = e.fill ? resolveColor(theme, e.fill, "surface") : theme.bg;
      const ratio = uiContrast(fg, bg);
      // HIG/WCAG AA: 4.5:1, relaxed to 3:1 at 18pt+ or semibold/bold.
      const need = e.fontSize >= 18 || e.weight >= 600 ? 3 : 4.5;
      if (ratio < need) {
        add({ severity: "high", title: `「${e.name}」对比度不足`, detail: `文字与背景对比度约 ${ratio.toFixed(1)}:1，低于 iOS 规范 ${need}:1。`, targetId: e.id, fix: "contrast" });
      }
    }
    if (e.type === "text" && e.fontSize < 11) {
      add({ severity: "medium", title: `「${e.name}」字号太小`, detail: `${Math.round(e.fontSize)}pt 低于 iOS 最小字号 11pt（说明2），难以阅读。`, targetId: e.id, fix: "font-size" });
    } else if (e.type === "text" && e.text.trim() && !IOS_FONT_SIZES.includes(Math.round(e.fontSize))) {
      const nearest = IOS_TYPE_SCALE.reduce((best, s) =>
        Math.abs(s.size - e.fontSize) < Math.abs(best.size - e.fontSize) ? s : best);
      add({ severity: "low", title: `「${e.name}」不在 iOS 字阶`, detail: `${Math.round(e.fontSize)}pt 不是系统字阶，建议用${nearest.label} ${nearest.size}pt，层级更成体系。`, targetId: e.id, fix: "type-scale" });
    }
    const offGrid = [e.x, e.y].some((v) => Math.abs(v % 4) > 0.01 && Math.abs(v % 4) < 3.99);
    // Full-bleed bars and the tab-bar zone sit where the system puts
    // them (83pt from the bottom), not on the content grid.
    const systemPlaced = (e.x === 0 && e.w >= frame.w) || (phone && e.y >= frame.h - IOS_LAYOUT.tabBarTotalH) || e.x + e.w === frame.w - IOS_LAYOUT.margin;
    if (offGrid && e.type !== "divider" && !systemPlaced) {
      add({ severity: "low", title: `「${e.name}」不在 4pt 网格`, detail: `位置 ${Math.round(e.x)},${Math.round(e.y)}，对齐到 4 的倍数间距更成体系。`, targetId: e.id, fix: "snap-grid" });
    }
  }
  const primaries = visible.filter((e) => e.type === "button" && e.state === "default" && (e.fill === "primary" || e.fill === theme.primary));
  if (primaries.length > 1) {
    add({ severity: "medium", title: "主按钮不唯一", detail: `有 ${primaries.length} 个主色按钮，iOS 规范每屏一个突出主行动，其余降为次按钮（浅底主色字）。`, targetId: primaries[1]?.id ?? null, fix: null });
  }
  const sizes = new Set(visible.filter((e) => e.type === "text").map((e) => Math.round(e.fontSize)));
  if (sizes.size > 6) {
    add({ severity: "low", title: "字号阶梯过多", detail: `用了 ${sizes.size} 种字号，建议收敛到 iOS 字阶的 4–5 级。`, targetId: null, fix: null });
  }

  /* ---- Anti-slop rubric （去 AI 味） ---- */
  const slop = (f: Omit<UiFinding, "id" | "category">) => add({ ...f, category: "slop" });
  // Emoji as icons/copy decoration.
  let emojiCount = 0;
  for (const e of visible) {
    if (emojiCount >= 6) break;
    if (hasEmoji(e.text) || e.items.some(hasEmoji)) {
      emojiCount += 1;
      slop({ severity: "medium", title: `「${e.name}」用了 emoji`, detail: "大厂界面用统一线宽的矢量图标（SF Symbols / Lucide），emoji 当图标是典型的 AI 味。修复会去掉 emoji，图标改用图标元素。", targetId: e.id, fix: "strip-emoji" });
    }
  }
  // Indigo/purple default palette.
  const purpleFills = visible.filter((e) => isIndigoPurple(e.fill) || isIndigoPurple(e.color));
  if (isIndigoPurple(theme.primary) || purpleFills.length > 0) {
    slop({
      severity: "low", title: "靛蓝/紫色主色（AI 默认配色）",
      detail: `主色 ${theme.primary} 落在靛蓝紫区间，是生成式 UI 的默认套路色。真实产品用品牌色或系统色；若这就是品牌色可忽略。修复换回 iOS 系统蓝并把紫色元素收回令牌。`,
      targetId: purpleFills[0]?.id ?? null, fix: "de-purple",
    });
  }
  // Cookie-cutter equal card row （三等分功能卡）.
  const cards = visible.filter((e) => e.type === "card");
  const rowGroups = new Map<number, UiElement[]>();
  for (const c of cards) {
    const key = Math.round(c.y / 8);
    rowGroups.set(key, [...(rowGroups.get(key) ?? []), c]);
  }
  for (const group of rowGroups.values()) {
    if (group.length < 3) continue;
    const first = group[0] as UiElement;
    const identical = group.every((c) => Math.abs(c.w - first.w) <= 4 && Math.abs(c.h - first.h) <= 4);
    if (!identical || first.w >= frame.w * 0.45) continue;
    const stackedH = group.length * 76 + (group.length - 1) * 12;
    const fits = first.y + stackedH <= frame.h - 16;
    slop({
      severity: "medium", title: `${group.length} 张等宽等高卡片一字排开`,
      detail: "三等分功能卡是模板味最重的布局。真实产品按内容定宽高、主次分明（如 Apple 健康的数据卡大小不一）。修复改成整宽列表行，逐行读。",
      targetId: first.id, fix: fits ? "break-card-grid" : null,
    });
    break;
  }
  // Vanity / placeholder copy.
  let copyCount = 0;
  for (const e of visible) {
    if (copyCount >= 6) break;
    const hit = slopCopyIn(e.text) ?? e.items.map(slopCopyIn).find(Boolean) ?? null;
    if (hit) {
      copyCount += 1;
      slop({ severity: "medium", title: `「${e.name}」有空话/占位文案`, detail: `「${hit}」是没有来源的填充话术，真实产品写具体数据和动作（如「今日步数 8,432 步」）。修复删掉这句空话，位置留给真实内容。`, targetId: e.id, fix: "strip-copy" });
    }
  }
  // Screaming eyebrow labels.
  for (const e of visible) {
    if (e.type === "text" && e.fontSize <= 13 && /^[A-Z][A-Z0-9 &·-]{2,}$/.test(e.text.trim())) {
      slop({ severity: "low", title: `「${e.name}」是全大写眉题`, detail: `「${e.text.trim()}」这种字距拉开的全大写小标签每个区块都来一个，是 AI 模板腔。修复改成句首大写。`, targetId: e.id, fix: "sentence-case" });
    }
  }
  // Badge clutter.
  const badges = visible.filter((e) => e.type === "badge");
  if (badges.length > 3) {
    slop({ severity: "low", title: `徽章太多（${badges.length} 个）`, detail: "满屏徽章/标签会稀释层级，真实产品只给真正的状态留徽章，其余用文字或状态点。修复只保留前 2 个。", targetId: null, fix: "trim-badges" });
  }
  // Duplicated metric (same number as the whole content, twice+).
  const metricOwners = new Map<string, UiElement[]>();
  for (const e of visible) {
    if (e.type !== "text" && e.type !== "card") continue;
    const m = e.text.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?%?|\d+\.\d+%?/);
    if (!m) continue;
    const value = m[0];
    if (e.text.trim().length > value.length + 6) continue;
    metricOwners.set(value, [...(metricOwners.get(value) ?? []), e]);
  }
  for (const [value, owners] of metricOwners) {
    if (owners.length < 2) continue;
    slop({ severity: "medium", title: `数字「${value}」重复出现 ${owners.length} 次`, detail: "同一指标在标题区和卡片里各说一遍是生成稿的常见冗余。真实产品一个指标只出现一次，其余位置放下钻信息。修复保留字号最大的一处。", targetId: owners[0]?.id ?? null, fix: "dedupe-metric" });
    break;
  }
  // Over-rounding.
  const roundEls = visible.filter((e) => e.radius >= 24 && e.radius < 999);
  if (theme.radius > 20 || roundEls.length >= 3) {
    slop({ severity: "low", title: "圆角过大", detail: `主题圆角 ${Math.round(theme.radius)}pt${roundEls.length ? `，另有 ${roundEls.length} 个元素圆角 ≥24pt` : ""}。大厂克制用圆角（iOS 卡片 12、按钮 14），全屏大圆角显廉价。修复收回 12/16。`, targetId: null, fix: "restrain-radius" });
  }
  // Raw hex sprawl instead of tokens.
  const rawHex = new Set<string>();
  for (const e of visible) {
    if (HEX.test(e.fill)) rawHex.add(e.fill.toLowerCase());
    if (HEX.test(e.color)) rawHex.add(e.color.toLowerCase());
  }
  if (rawHex.size > 4) {
    slop({ severity: "low", title: `用了 ${rawHex.size} 种写死颜色`, detail: "元素颜色应引用语义令牌（主色/表面/文字…），写死 hex 换主题就漏。修复把每个写死色收回最接近的令牌。", targetId: null, fix: "tokenize-colors" });
  }
  // Too many equal-weight buttons (1-to-3 rule).
  const buttons = visible.filter((e) => e.type === "button" && e.state === "default");
  if (buttons.length > 4) {
    slop({ severity: "low", title: `${buttons.length} 个按钮同等权重`, detail: "一屏一个主行动、最多三个次级（1-to-3 规则）。按钮全是实心主色，用户找不到该点哪个。修复保留主按钮和两个次按钮，其余降为浅底。", targetId: null, fix: "demote-buttons" });
  }
  // Everything centred.
  const bodyTexts = visible.filter((e) => e.type === "text" && e.fontSize >= 13 && e.text.trim());
  const centred = bodyTexts.filter((e) => e.align === "center");
  if (bodyTexts.length >= 5 && centred.length / bodyTexts.length > 0.8) {
    slop({ severity: "low", title: "文字几乎全居中", detail: "真实 App 以左对齐建立阅读轴（微信/支付宝/Apple 健康都是），全居中是落地页模板腔。修复把正文改回左对齐。", targetId: null, fix: "left-align" });
  }

  const order = { high: 0, medium: 1, low: 2 };
  // Slop first within a severity: HIG grid nits are numerous and
  // would otherwise bury the AI味 findings below the fold.
  return out
    .sort((a, b) => order[a.severity] - order[b.severity]
      || (a.category === b.category ? 0 : a.category === "slop" ? -1 : 1))
    .slice(0, 32);
}

/** Apply a finding's one-tap fix. Returns a new design. Global
 *  fixes (theme / whole-screen) need no target element. */
export function applyFindingFix(design: UiDesign, finding: UiFinding): UiDesign {
  if (!finding.fix) return design;
  const margin = design.frame.w >= 1000 ? 32 : IOS_LAYOUT.margin;
  switch (finding.fix) {
    case "de-purple": {
      const darkBg = uiContrast("#ffffff", design.theme.bg) > uiContrast("#000000", design.theme.bg);
      return {
        ...design,
        theme: isIndigoPurple(design.theme.primary)
          ? { ...design.theme, primary: darkBg ? "#0a84ff" : "#007aff" }
          : design.theme,
        elements: design.elements.map((e) => ({
          ...e,
          fill: isIndigoPurple(e.fill) ? "primary" : e.fill,
          color: isIndigoPurple(e.color) ? "primary" : e.color,
        })),
      };
    }
    case "break-card-grid": {
      const target = design.elements.find((e) => e.id === finding.targetId);
      if (!target) return design;
      const group = design.elements
        .filter((e) => e.type === "card" && !e.hidden && Math.abs(e.y - target.y) <= 8
          && Math.abs(e.w - target.w) <= 4 && Math.abs(e.h - target.h) <= 4)
        .sort((a, b) => a.x - b.x);
      if (group.length < 3) return design;
      const rowH = 76;
      const place = new Map(group.map((e, i) => [e.id, i]));
      return {
        ...design,
        elements: design.elements.map((e) => {
          const i = place.get(e.id);
          return i === undefined ? e : {
            ...e, x: margin, y: target.y + i * (rowH + 12),
            w: design.frame.w - margin * 2, h: rowH,
          };
        }),
      };
    }
    case "trim-badges": {
      let kept = 0;
      return {
        ...design,
        elements: design.elements.filter((e) => {
          if (e.type !== "badge" || e.hidden) return true;
          kept += 1;
          return kept <= 2;
        }),
      };
    }
    case "dedupe-metric": {
      const owners = new Map<string, UiElement[]>();
      for (const e of design.elements) {
        if (e.hidden || (e.type !== "text" && e.type !== "card")) continue;
        const m = e.text.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?%?|\d+\.\d+%?/);
        if (!m || e.text.trim().length > m[0].length + 6) continue;
        owners.set(m[0], [...(owners.get(m[0]) ?? []), e]);
      }
      const drop = new Set<string>();
      for (const group of owners.values()) {
        if (group.length < 2) continue;
        const keep = [...group].sort((a, b) => b.fontSize - a.fontSize)[0] as UiElement;
        for (const e of group) if (e.id !== keep.id) drop.add(e.id);
      }
      return { ...design, elements: design.elements.filter((e) => !drop.has(e.id)) };
    }
    case "restrain-radius":
      return {
        ...design,
        theme: { ...design.theme, radius: Math.min(design.theme.radius, 12) },
        elements: design.elements.map((e) => (
          e.radius >= 24 && e.radius < 999 ? { ...e, radius: 16 } : e
        )),
      };
    case "tokenize-colors": {
      const nearest = (hex: string): ThemeColorKey => {
        const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        let best: ThemeColorKey = "text";
        let bestDist = Infinity;
        for (const k of TOKEN_KEYS) {
          const t = design.theme[k];
          const dist = [1, 3, 5].reduce((sum, i, j) => {
            const d = parseInt(t.slice(i, i + 2), 16) - (rgb[j] ?? 0);
            return sum + d * d;
          }, 0);
          if (dist < bestDist) { bestDist = dist; best = k; }
        }
        return best;
      };
      return {
        ...design,
        elements: design.elements.map((e) => ({
          ...e,
          fill: HEX.test(e.fill) ? nearest(e.fill) : e.fill,
          color: HEX.test(e.color) ? nearest(e.color) : e.color,
        })),
      };
    }
    case "demote-buttons": {
      const buttons = design.elements.filter((e) => e.type === "button" && !e.hidden);
      const primary = buttons.find((e) => e.fill === "primary" || e.fill === design.theme.primary);
      const keep = new Set<string>();
      if (primary) keep.add(primary.id);
      for (const b of [...buttons].sort((a, b) => a.y - b.y || a.x - b.x)) {
        if (keep.size >= 3) break;
        keep.add(b.id);
      }
      return {
        ...design,
        elements: design.elements.map((e) => (
          e.type === "button" && !keep.has(e.id)
            ? { ...e, fill: "surface2", color: "text" }
            : e
        )),
      };
    }
    case "left-align":
      return {
        ...design,
        elements: design.elements.map((e) => (
          e.type === "text" && e.fontSize >= 13 && e.align === "center"
            ? { ...e, align: "left" as const }
            : e
        )),
      };
    default:
      break;
  }
  if (!finding.targetId) return design;
  const elements = design.elements.flatMap((e) => {
    if (e.id !== finding.targetId) return [e];
    switch (finding.fix) {
      case "clamp-inside":
        return [{ ...e, x: Math.min(Math.max(0, e.x), Math.max(0, design.frame.w - e.w)), y: Math.min(Math.max(0, e.y), Math.max(0, design.frame.h - e.h)) }];
      case "target-size":
        return [{ ...e, h: Math.max(IOS_LAYOUT.touchTarget, e.h), w: e.type === "button" ? Math.max(IOS_LAYOUT.touchTarget, e.w) : e.w }];
      case "font-size":
        return [{ ...e, fontSize: 13 }];
      case "type-scale": {
        const nearest = IOS_TYPE_SCALE.reduce((best, s) =>
          Math.abs(s.size - e.fontSize) < Math.abs(best.size - e.fontSize) ? s : best);
        return [{ ...e, fontSize: nearest.size, weight: e.weight >= 600 ? Math.max(e.weight, nearest.weight) : nearest.weight }];
      }
      case "safe-area":
        return [e.y < IOS_LAYOUT.safeTop
          ? { ...e, y: IOS_LAYOUT.safeTop + 8 }
          : { ...e, y: Math.max(0, design.frame.h - IOS_LAYOUT.safeBottom - e.h - 8) }];
      case "snap-grid":
        return [{
          ...e,
          x: Math.min(Math.round(e.x / 4) * 4, Math.max(0, design.frame.w - e.w)),
          y: Math.min(Math.round(e.y / 4) * 4, Math.max(0, design.frame.h - e.h)),
        }];
      case "contrast": {
        const bg = e.fill ? resolveColor(design.theme, e.fill, "surface") : design.theme.bg;
        const dark = uiContrast("#17171a", bg) >= uiContrast("#ffffff", bg);
        return [{ ...e, color: dark ? "#17171a" : "#ffffff" }];
      }
      case "strip-emoji":
        return [{
          ...e,
          text: stripEmojiText(e.text),
          items: e.items.map(stripEmojiText),
        }];
      case "strip-copy": {
        const text = stripSlopCopy(e.text);
        const items = e.items.map(stripSlopCopy).filter(Boolean);
        // Nothing real left: drop the element rather than leave a
        // blank box (undo in the editor brings it back).
        if (!text && items.length === 0 && e.type !== "table") return [];
        return [{ ...e, text, items: items.length ? items : e.items }];
      }
      case "sentence-case": {
        const t = e.text.trim();
        return [{ ...e, text: t.charAt(0) + t.slice(1).toLowerCase() }];
      }
      default:
        return [e];
    }
  });
  return { ...design, elements };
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
