// Component state matrix + export preflight （组件状态矩阵 /
// 导出预检增强， v1.2.9). The matrix shows, per element type, which
// interaction states exist on the board and which are missing;
// preflight is the last check before export — out-of-frame,
// unnamed, empty-text, duplicate names, safe-area intrusions and
// small touch targets, split into errors and warnings.
import {
  UI_ELEMENT_STATES,
  UI_STATE_LABELS,
  type UiDesign,
  type UiElementState,
  type UiElementType,
} from "./ui-design";
import { safeAreaIntrusions, touchTargetIssues } from "./ui-safe-area";

const TYPE_LABELS: Partial<Record<UiElementType, string>> = {
  button: "按钮", input: "输入框", toggle: "开关", checkbox: "复选框",
  select: "选择器", tabs: "标签栏", icon: "图标", badge: "徽标",
  avatar: "头像", card: "卡片", text: "文字", image: "图片",
  box: "容器", divider: "分割线", table: "表格", chart: "图表", lottie: "动效",
};

/** Types that need pressed/disabled variants to ship. */
const STATEFUL: UiElementType[] = ["button", "input", "toggle", "checkbox", "select", "tabs"];

export interface StateMatrixRow {
  type: UiElementType;
  label: string;
  total: number;
  counts: Record<UiElementState, number>;
  missing: UiElementState[];
}

export function stateMatrix(design: UiDesign): StateMatrixRow[] {
  const rows = new Map<UiElementType, StateMatrixRow>();
  for (const el of design.elements) {
    if (el.hidden) continue;
    let row = rows.get(el.type);
    if (!row) {
      row = {
        type: el.type,
        label: TYPE_LABELS[el.type] ?? el.type,
        total: 0,
        counts: { default: 0, pressed: 0, disabled: 0 },
        missing: [],
      };
      rows.set(el.type, row);
    }
    row.total += 1;
    row.counts[el.state] += 1;
  }
  for (const row of rows.values()) {
    row.missing = STATEFUL.includes(row.type)
      ? UI_ELEMENT_STATES.filter((s) => row.counts[s] === 0)
      : [];
  }
  return [...rows.values()].sort((a, b) => b.total - a.total);
}

export function stateMatrixSummary(design: UiDesign): string {
  const rows = stateMatrix(design);
  const gaps = rows.filter((r) => r.missing.length > 0);
  if (rows.length === 0) return "画板还是空的，先加几个组件。";
  if (gaps.length === 0) return "可交互组件的默认/按下/禁用状态都齐了。";
  return gaps
    .map(
      (r) =>
        `${r.label}缺${r.missing.map((s) => UI_STATE_LABELS[s]).join("、")}态`,
    )
    .join("；");
}

export interface PreflightIssue {
  key: string;
  severity: "error" | "warn";
  label: string;
  detail: string;
}

export function exportPreflight(design: UiDesign): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const visible = design.elements.filter((e) => !e.hidden);
  if (visible.length === 0) {
    issues.push({ key: "empty", severity: "error", label: "画板为空", detail: "没有可导出的元素" });
    return issues;
  }
  const out = visible.filter(
    (e) => e.x < 0 || e.y < 0 || e.x + e.w > design.frame.w || e.y + e.h > design.frame.h,
  );
  if (out.length > 0) {
    issues.push({
      key: "out-of-frame", severity: "error", label: "元素超出画板",
      detail: out.map((e) => e.name || e.type).join("、"),
    });
  }
  const unnamed = visible.filter((e) => !e.name.trim());
  if (unnamed.length > 0) {
    issues.push({
      key: "unnamed", severity: "warn", label: "元素没命名",
      detail: `${unnamed.length} 个，导出代码里会是默认名`,
    });
  }
  const emptyText = visible.filter(
    (e) => (e.type === "text" || e.type === "button") && !e.text.trim(),
  );
  if (emptyText.length > 0) {
    issues.push({
      key: "empty-text", severity: "warn", label: "文字为空",
      detail: emptyText.map((e) => e.name || e.type).join("、"),
    });
  }
  const names = new Map<string, number>();
  for (const e of visible) {
    const name = e.name.trim();
    if (name) names.set(name, (names.get(name) ?? 0) + 1);
  }
  const dupes = [...names.entries()].filter(([, c]) => c > 1).map(([n]) => n);
  if (dupes.length > 0) {
    issues.push({
      key: "duplicate-name", severity: "warn", label: "命名重复",
      detail: dupes.join("、"),
    });
  }
  const intrusions = safeAreaIntrusions(design);
  if (intrusions.length > 0) {
    issues.push({
      key: "safe-area", severity: "warn", label: "侵入安全区",
      detail: intrusions.map((e) => e.name || e.type).join("、"),
    });
  }
  const touch = touchTargetIssues(design);
  if (touch.length > 0) {
    issues.push({
      key: "touch-target", severity: "warn", label: "触控区小于 44pt",
      detail: touch.map((t) => t.name).join("、"),
    });
  }
  const gaps = stateMatrix(design).filter((r) => r.missing.length > 0);
  if (gaps.length > 0) {
    issues.push({
      key: "state-gaps", severity: "warn", label: "组件状态不全",
      detail: stateMatrixSummary(design),
    });
  }
  return issues;
}

export function preflightVerdict(issues: PreflightIssue[]): string {
  const errors = issues.filter((i) => i.severity === "error").length;
  const warns = issues.length - errors;
  if (errors > 0) return `预检：${errors} 处必须修，${warns} 处建议看`;
  if (warns > 0) return `预检通过，${warns} 处建议优化`;
  return "预检全部通过，可以导出";
}
