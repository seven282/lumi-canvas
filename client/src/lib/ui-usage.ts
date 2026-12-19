// Component usage stats （组件使用统计， v1.3.0): what this screen is
// actually made of — counts and share per element type, the types
// never used, and hygiene counts (hidden / locked / unnamed) so a
// walkthrough can spot bloat at a glance.
import {
  UI_ELEMENT_TYPES,
  type UiDesign,
  type UiElementType,
} from "./ui-design";

export const UI_ELEMENT_LABELS: Record<UiElementType, string> = {
  box: "容器", text: "文字", button: "按钮", input: "输入框", image: "图片",
  icon: "图标", divider: "分割线", badge: "徽章", avatar: "头像", toggle: "开关",
  checkbox: "复选框", select: "下拉框", tabs: "标签页", table: "表格", chart: "图表",
  card: "卡片", lottie: "Lottie 动画",
};

export interface UiUsageRow {
  type: UiElementType;
  label: string;
  count: number;
  /** 0..100 share of all elements, one decimal. */
  share: number;
}

export interface UiUsageStats {
  total: number;
  rows: UiUsageRow[];
  /** Types with zero elements, in library order. */
  unusedLabels: string[];
  hiddenCount: number;
  lockedCount: number;
  unnamedCount: number;
  /** Most-used type label; null on an empty board. */
  topLabel: string | null;
  summary: string;
}

export function uiUsageStats(design: UiDesign): UiUsageStats {
  const total = design.elements.length;
  const counts = new Map<UiElementType, number>();
  for (const el of design.elements) {
    counts.set(el.type, (counts.get(el.type) ?? 0) + 1);
  }
  const rows = UI_ELEMENT_TYPES.filter((t) => (counts.get(t) ?? 0) > 0)
    .map((type) => ({
      type,
      label: UI_ELEMENT_LABELS[type],
      count: counts.get(type) ?? 0,
      share: total === 0 ? 0 : Math.round(((counts.get(type) ?? 0) / total) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "zh-CN"));
  const unusedLabels = UI_ELEMENT_TYPES.filter(
    (t) => (counts.get(t) ?? 0) === 0,
  ).map((t) => UI_ELEMENT_LABELS[t]);
  const hiddenCount = design.elements.filter((e) => e.hidden).length;
  const lockedCount = design.elements.filter((e) => e.locked).length;
  const unnamedCount = design.elements.filter((e) => !e.name.trim()).length;
  const top = rows[0] ?? null;
  const summary =
    total === 0
      ? "画板上还没有元素"
      : `共 ${total} 个元素 · 用了 ${rows.length}/${UI_ELEMENT_TYPES.length} 种组件` +
        (top ? ` · 最多的是${top.label}（${top.count}）` : "") +
        (hiddenCount > 0 ? ` · 隐藏 ${hiddenCount}` : "") +
        (unnamedCount > 0 ? ` · 未命名 ${unnamedCount}` : "");
  return {
    total,
    rows,
    unusedLabels,
    hiddenCount,
    lockedCount,
    unnamedCount,
    topLabel: top?.label ?? null,
    summary,
  };
}
