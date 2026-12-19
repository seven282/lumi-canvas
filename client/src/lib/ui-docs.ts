// Component documentation export （组件文档导出， v1.2.7):
// a Markdown handoff doc generated from the design itself —
// frame, theme tokens, spacing/type scales, and every element
// grouped by type with size, state, text and its component note.
// Pure string building over UiDesign; the editor downloads it
// from the export tab beside HTML/React/tokens/design.json.
import {
IOS_TYPE_SCALE,
UI_STATE_LABELS,
type UiDesign,
type UiElement,
type UiElementType,
} from "./ui-design";

export const UI_TYPE_LABELS: Record<UiElementType, string> = {
  box: "容器", text: "文本", button: "按钮", input: "输入框",
  image: "图片", icon: "图标", divider: "分割线", badge: "徽标",
  avatar: "头像", toggle: "开关", checkbox: "复选框", select: "下拉框",
  tabs: "标签页", table: "表格", chart: "图表", card: "卡片",
  lottie: "Lottie 动画",
};

function cell(text: string): string {
  return text.replace(/\|/g, "｜").replace(/\s+/g, " ").trim();
}

function elementRow(el: UiElement): string {
  const size = `${Math.round(el.w)}×${Math.round(el.h)}`;
  const pos = `${Math.round(el.x)},${Math.round(el.y)}`;
  const state = UI_STATE_LABELS[el.state] ?? el.state;
  const flags = [el.hidden ? "隐藏" : "", el.locked ? "锁定" : ""]
    .filter(Boolean)
    .join(" ");
  return `| ${cell(el.name) || UI_TYPE_LABELS[el.type]} | ${pos} | ${size} | ${state}${flags ? ` · ${flags}` : ""} | ${cell(el.text)} | ${cell(el.note)} |`;
}

export function buildComponentDocs(design: UiDesign): string {
  const t = design.theme;
  const lines: string[] = [
    `# ${design.name || "UI 设计"} · 组件文档`,
    "",
    `- 画板：${design.frame.w}×${design.frame.h}（${design.frame.preset}）`,
    `- 元素：${design.elements.length} 个`,
    "",
    "## 主题令牌",
    "",
    "| 令牌 | 值 |",
    "| --- | --- |",
    `| 主色 primary | ${t.primary} |`,
    `| 主色上文字 onPrimary | ${t.onPrimary} |`,
    `| 背景 bg | ${t.bg} |`,
    `| 表面 surface | ${t.surface} |`,
    `| 次表面 surface2 | ${t.surface2} |`,
    `| 文字 text | ${t.text} |`,
    `| 次要文字 muted | ${t.muted} |`,
    `| 边框 border | ${t.border} |`,
    `| 成功 / 警告 / 危险 | ${t.success} / ${t.warning} / ${t.danger} |`,
    `| 圆角 radius | ${t.radius}pt |`,
    `| 基础字号 | ${t.fontSize}pt |`,
    `| 间距基准 space | ${t.space}pt（阶梯 ${[0.5, 1, 1.5, 2, 3, 4, 6].map((m) => Math.round(t.space * m)).join(" / ")}） |`,
    "",
    "## 字阶（iOS）",
    "",
    IOS_TYPE_SCALE.map((s) => `${s.label} ${s.size}/${s.leading}`).join(" · "),
    "",
    "## 组件清单",
    "",
  ];
  const byType = new Map<UiElementType, UiElement[]>();
  for (const el of design.elements) {
    const list = byType.get(el.type) ?? [];
    list.push(el);
    byType.set(el.type, list);
  }
  if (byType.size === 0) {
    lines.push("（画板还是空的，没有组件。）", "");
  }
  for (const [type, els] of byType) {
    lines.push(
      `### ${UI_TYPE_LABELS[type]}（${els.length}）`,
      "",
      "| 名称 | 位置 x,y | 尺寸 | 状态 | 文字 | 注释 |",
      "| --- | --- | --- | --- | --- | --- |",
      ...els.map(elementRow),
      "",
    );
  }
  const noted = design.elements.filter((el) => el.note.trim()).length;
  lines.push(
    "## 交接说明",
    "",
    `- 带注释的组件 ${noted}/${design.elements.length} 个，注释在上表「注释」列，导出代码里同步为注释。`,
    "- 颜色优先引用令牌名，改令牌全局换主题；写死色值的元素不会跟随暗色预览。",
    "",
  );
  return lines.join("\n");
}
