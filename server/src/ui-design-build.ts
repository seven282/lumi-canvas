// UI design mode builders: frame/theme tables, the bounded element-plan
// schema the model fills, prompt assembly and design.json construction.
// Pure logic (no ctx/db) split out of actions.ts (v0.9.0); the
// generateUiDesign / reviseUiDesign actions stay in actions.ts.
import { z } from "@hatch/space-sdk";

/* ---- UI design mode (ui-designer model): AI generate / revise ----
   The model returns a bounded element plan; the server assembles the
   design.json the client stores in node.data.uiDesign. Client-side
   parseDesign re-sanitises everything before rendering. */
export type UiFrame = { preset: string; w: number; h: number };
export const UI_FRAMES: Record<string, UiFrame> = {
  phone: { preset: "phone", w: 390, h: 844 },
  "phone-sm": { preset: "phone-sm", w: 360, h: 740 },
  tablet: { preset: "tablet", w: 768, h: 1024 },
  desktop: { preset: "desktop", w: 1440, h: 900 },
  "desktop-sm": { preset: "desktop-sm", w: 1280, h: 800 },
  square: { preset: "square", w: 800, h: 800 },
};
const UI_THEMES: Record<string, Record<string, string | number>> = {
  // iOS semantic colours (apple-design / HIG), light + dark variants.
  "ios-light": { primary: "#007aff", onPrimary: "#ffffff", bg: "#f2f2f7", surface: "#ffffff", surface2: "#e5e5ea", text: "#000000", muted: "#6e6e73", border: "#c6c6c8", success: "#34c759", warning: "#ff9500", danger: "#ff3b30", radius: 12, fontSize: 17, space: 8 },
  "ios-dark": { primary: "#0a84ff", onPrimary: "#ffffff", bg: "#000000", surface: "#1c1c1e", surface2: "#2c2c2e", text: "#ffffff", muted: "#98989f", border: "#38383a", success: "#30d158", warning: "#ff9f0a", danger: "#ff453a", radius: 12, fontSize: 17, space: 8 },
  dark: { primary: "#cc4e02", onPrimary: "#ffffff", bg: "#101012", surface: "#1e1e23", surface2: "#2a2a31", text: "#f4f4f6", muted: "#a6a6b0", border: "#33333b", success: "#34d399", warning: "#fbbf24", danger: "#f87171", radius: 14, fontSize: 15, space: 8 },
  light: { primary: "#cc4e02", onPrimary: "#ffffff", bg: "#f6f6f8", surface: "#ffffff", surface2: "#efeff2", text: "#17171a", muted: "#5f5f69", border: "#e2e2e8", success: "#059669", warning: "#b45309", danger: "#dc2626", radius: 14, fontSize: 15, space: 8 },
  indigo: { primary: "#4f46e5", onPrimary: "#ffffff", bg: "#0b0f17", surface: "#111827", surface2: "#1b2436", text: "#e5e7eb", muted: "#94a3b8", border: "#263244", success: "#22c55e", warning: "#f59e0b", danger: "#ef4444", radius: 12, fontSize: 15, space: 8 },
  mint: { primary: "#0f766e", onPrimary: "#ffffff", bg: "#f2f7f5", surface: "#ffffff", surface2: "#e6f0ec", text: "#12211d", muted: "#5c726b", border: "#d7e5df", success: "#059669", warning: "#d97706", danger: "#dc2626", radius: 16, fontSize: 15, space: 8 },
};
const uiElementPlanSchema = z.object({
  type: z.enum(["box", "text", "button", "input", "image", "icon", "divider", "badge", "avatar", "toggle", "checkbox", "select", "tabs", "table", "chart", "card", "lottie"]),
  name: z.string().max(40),
  x: z.number(), y: z.number(), w: z.number(), h: z.number(),
  text: z.string().max(500).default(""),
  fill: z.string().max(32).default(""),
  color: z.string().max(32).default(""),
  fontSize: z.number().default(15),
  weight: z.number().default(400),
  align: z.enum(["left", "center", "right"]).default("left"),
  items: z.array(z.string().max(40)).max(8).default([]),
  rows: z.array(z.array(z.string().max(60)).max(6)).max(12).default([]),
  data: z.array(z.number()).max(24).default([]),
  chartKind: z.enum(["bar", "line", "donut"]).default("bar"),
  checked: z.boolean().default(false),
  icon: z.string().max(24).default(""),
});
export const uiPlanSchema = z.object({
  name: z.string().min(1).max(60),
  primary: z.string().max(16).default(""),
  elements: z.array(uiElementPlanSchema).min(3).max(80),
});
type UiPlan = z.infer<typeof uiPlanSchema>;

export function uiDesignPrompt(
  instruction: string,
  frame: { preset: string; w: number; h: number },
  currentJson: string | null,
): string {
  const margin = frame.w >= 1000 ? 32 : 16;
  const phone = frame.w <= 430;
  return [
    `你是资深 iOS UI 设计师，严格按 Apple 人机界面规范（HIG）在 ${frame.w}×${frame.h} 画板上${currentJson ? "修改" : "设计"}一个界面，输出元素列表（坐标为画板内像素，左上为原点）。精美、简洁、像原生 iOS App。除非用户明确要求其他风格，一律 iOS 风格。`,
    "构图规则（必须遵守）：",
    `- 边距 ${margin}，内容宽 ${frame.w - margin * 2}；8pt 间距网格，元素 x/y/w/h 取 4 的倍数，组内 gap 一致（8/12/16/24），区块间距 24-32。`,
    phone
      ? "- 安全区：顶部灵动岛区 59pt 内不放可点内容，页面内容从 y≥64 开始；底部 Home 指示条区 34pt。需要底部导航时放 iOS 标签栏：surface 底高 83 贴画板底（y=画板高-83）、顶部 1px border 分割线、3-5 个标签（icon 28 + 11pt 文字，选中 primary、未选中 muted），内容区不要侵入标签栏。"
      : "- 桌面/平板：可用侧边栏或顶部导航栏，内容边距 32，区块间距 24-32，仍用 iOS 字阶与语义色。",
    "- 颜色只用语义令牌名：primary（tint）/onPrimary/bg（分组背景）/surface（卡片表面）/surface2（填充）/text（label）/muted（secondaryLabel）/border（separator）/success/warning/danger，不要写 hex。primary 只用于主行动、选中态与可点文字，不大面积铺色；状态色只表状态且配文字/图标，不只靠颜色。",
    "- 元素类型：box/text/button/input/image/icon/divider/badge/avatar/toggle/checkbox/select/tabs/table/chart/card。tabs 用 items，table 用 items(列名)+rows，chart 用 data+chartKind+items（轴标签），icon 用 icon 名（search/bell/user/settings/home/plus/check/star/heart/chart/calendar/folder/message/shield/zap/grid/moon/activity/clock/inbox）。",
    "- iOS 字阶（只用这些字号）：大标题 34 粗（顶层页标题）、标题1 28 粗、标题2 22 粗、标题3 20 半粗、头条 17 半粗、正文 17、标注 16、副标题 15、脚注 13、说明 12/11。辅助文字 muted；最小 11。",
    "- 组件规范：大标题导航（34 标题 + 右侧 44 圆形图标/头像）；搜索栏高 44、圆角 10、surface2 底；分组列表 surface 卡圆角 12、行高至少 44（带图标 52）、行间 1px border 分割线左缩进对齐文字、右侧值 muted + › 箭头；开关 toggle 51×31；分段控件 surface2 底圆角 10、选中段 surface 底；主按钮高 50、圆角 14、17 半粗，全屏只有一个主色 CTA，次按钮 surface 底 primary 字。",
    "- 点击区域至少 44×44；所有元素完整落在画板内，不重叠遮挡文字；卡片先放 box/card 容器（surface 底、圆角 12-16）再放内容，内边距 16；图表 data 要有起伏、配轴标签，不要一整块实心色块。",
    "- 文案具体真实（贴合需求场景的中文），不要 Lorem ipsum，不要占位词「示例」堆砌。",
    "去 AI 味规则（anti-slop，必须遵守）：",
    "- 禁紫蓝/靛蓝渐变和靛蓝默认配色，禁发光阴影、毛玻璃堆砌；底色用纯色语义令牌 + 1px 分割线，主色只给主行动和选中态。",
    "- 禁 emoji 当图标/装饰，图标一律 icon 元素（统一线宽的矢量图标）；禁全大写字距拉开的眉题标签（如 FEATURES），标题句首大写即可。",
    "- 禁三等分等宽等高功能卡一字排开；按内容定大小、主次分明，参考真实大厂：Apple 健康（数据卡大小不一、数字最大）、微信/支付宝（列表行 + 分割线、信息密度高）、Linear/Stripe（克制留白、细边框、表格对齐）。",
    "- 禁虚荣指标和空话：99.9%、10x、50k+ 用户、行业领先、赋能、一站式、极致体验一律不要；数字必须带单位和上下文（如「今日步数 8,432 步，目标 10,000」），同一指标只出现一次。",
    "- 1-to-3 规则：每屏一个主行动、最多三个次级动作；徽章/标签只给真实状态，不满屏贴；文字左对齐建阅读轴，不全居中；圆角克制（卡片 12、按钮 14），不全屏大圆角。",
    "- name 是图层名（中文简短）；primary 给一个贴合品牌的主色 hex（如 #34c759 健康绿），不要给靛蓝紫（#4f46e5/#6366f1/#8b5cf6 这类 AI 默认色），用户没提品牌色就留空用系统蓝。",
    currentJson
      ? `- 这是现有设计稿 JSON，按用户要求修改，未提及的部分保持原样（坐标/文案/层级尽量不动）：\n${currentJson}`
      : "",
    "",
    `用户要求：${instruction}`,
  ].filter(Boolean).join("\n");
}

/* Anti-slop enforcement on AI output (anti-slop-design skill):
   whatever the model returns, emoji decoration, vanity/placeholder
   copy and the indigo-purple default primary never reach the card.
   Mirrors the client critique rubric in lib/ui-design.ts. */
const UI_EMOJI_RE = /[\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}\u{2600}-\u{2604}\u{2614}\u{2615}\u{2693}\u{26A1}\u{2708}\u{2712}\u{2764}\u{2B50}\u{FE0F}]/gu;
const UI_SLOP_COPY = [
  "99.99%", "99.9%", "10x", "100x", "50k+", "行业领先", "业界领先",
  "极致体验", "赋能", "一站式", "全方位", "颠覆式", "重新定义",
  "Lorem ipsum", "lorem ipsum", "示例一", "示例二", "示例三", "占位文字", "占位图",
];
function deSlopText(s: string): string {
  let out = s.replace(UI_EMOJI_RE, "");
  for (const p of UI_SLOP_COPY) out = out.split(p).join("");
  return out.replace(/[ \t]{2,}/g, " ").trim();
}
function isIndigoPurpleHex(hex: string): boolean {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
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

export function buildUiDesign(
  plan: UiPlan,
  frame: { preset: string; w: number; h: number },
  themeKey: string,
  keepTheme?: Record<string, string | number> | null,
): { version: 1; name: string; frame: typeof frame; theme: Record<string, string | number>; elements: Record<string, unknown>[] } {
  const theme = { ...(UI_THEMES[themeKey] ?? UI_THEMES.dark), ...(keepTheme ?? {}) };
  // A model-picked indigo/purple primary is the AI default palette,
  // not a brand colour: keep the theme's own primary instead. (A
  // user-chosen indigo theme preset still applies via themeKey.)
  if (/^#[0-9a-fA-F]{6}$/.test(plan.primary.trim()) && !isIndigoPurpleHex(plan.primary.trim())) {
    theme.primary = plan.primary.trim().toLowerCase();
  }
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
  // HIG enforcement: snap font sizes onto the iOS type scale, give
  // controls their system corner radius and 44pt minimum height,
  // whatever the model returned.
  const IOS_SIZES = [34, 28, 22, 20, 17, 16, 15, 13, 12, 11];
  const snapFont = (v: number) => IOS_SIZES.reduce((best, n) => (Math.abs(n - v) < Math.abs(best - v) ? n : best), 17);
  const radiusOf = (type: string) =>
    type === "button" ? 14 : type === "input" || type === "select" ? 10
    : type === "badge" || type === "avatar" || type === "toggle" ? 999 : -1;
  const elements = plan.elements.map((e, i) => {
    const w = clamp(e.w, 4, frame.w);
    const minH = ["button", "input", "select", "checkbox", "tabs"].includes(e.type) ? 44 : 2;
    const h = clamp(Math.max(e.h, minH), 2, frame.h);
    return {
      id: `el-ai-${i + 1}`,
      type: e.type,
      name: deSlopText(e.name) || e.type,
      x: Math.round(clamp(e.x, 0, Math.max(0, frame.w - w))),
      y: Math.round(clamp(e.y, 0, Math.max(0, frame.h - h))),
      w: Math.round(w),
      h: Math.round(h),
      text: deSlopText(e.text),
      fill: isIndigoPurpleHex(e.fill) ? "primary" : e.fill,
      color: isIndigoPurpleHex(e.color) ? "primary" : e.color,
      fontSize: e.type === "icon" || e.type === "image" || e.type === "box" || e.type === "divider"
        ? clamp(e.fontSize, 8, 96)
        : snapFont(clamp(e.fontSize, 11, 40)),
      weight: [400, 500, 600, 700, 800].includes(e.weight) ? e.weight : 400,
      radius: radiusOf(e.type),
      opacity: 1,
      hidden: false,
      locked: false,
      align: e.align,
      items: e.items.map(deSlopText),
      rows: e.rows.map((row) => row.map(deSlopText)),
      data: e.data,
      chartKind: e.chartKind,
      checked: e.checked,
      icon: e.icon,
    };
  });
  return { version: 1, name: plan.name.slice(0, 60), frame, theme, elements };
}

export function uiFrameOf(designJson: string): { preset: string; w: number; h: number } {
  try {
    const v = JSON.parse(designJson) as { frame?: { preset?: string; w?: number; h?: number } };
    // Preset whitelist + finite numbers (review 165): an unknown
    // preset fell back to phone SIZE but kept its bogus name, and
    // 1e999 (Infinity) passed straight through the clamp.
    const rawPreset = typeof v.frame?.preset === "string" ? v.frame.preset : "phone";
    const preset = Object.hasOwn(UI_FRAMES, rawPreset) ? rawPreset : "phone";
    const base: UiFrame = UI_FRAMES[preset] ?? { preset: "phone", w: 390, h: 844 };
    const dim = (n: unknown, fallback: number) =>
      typeof n === "number" && Number.isFinite(n)
        ? Math.min(3000, Math.max(200, n)) : fallback;
    return { preset, w: dim(v.frame?.w, base.w), h: dim(v.frame?.h, base.h) };
  } catch {
    return { preset: "phone", w: 390, h: 844 };
  }
}
export function uiThemeOf(designJson: string): Record<string, string | number> | null {
  try {
    const v = JSON.parse(designJson) as { theme?: Record<string, unknown> };
    if (!v.theme || typeof v.theme !== "object") return null;
    const out: Record<string, string | number> = {};
    for (const [k, val] of Object.entries(v.theme)) {
      if (typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val)) out[k] = val;
      if ((k === "radius" || k === "fontSize" || k === "space") && typeof val === "number" && Number.isFinite(val)) {
        const bounds = k === "radius" ? [0, 64] : k === "fontSize" ? [8, 40] : [0, 64];
        out[k] = Math.min(bounds[1] ?? 64, Math.max(bounds[0] ?? 0, val));
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}
export function uiThemeKeyOf(designJson: string): string {
  try {
    const v = JSON.parse(designJson) as { theme?: { bg?: string } };
    const bg = v.theme?.bg ?? "";
    if (bg === "#f2f2f7") return "ios-light";
    if (bg === "#000000") return "ios-dark";
    if (bg === "#0b0f17") return "indigo";
    if (bg === "#f2f7f5") return "mint";
    if (bg === "#f6f6f8") return "light";
    return "dark";
  } catch {
    return "dark";
  }
}
