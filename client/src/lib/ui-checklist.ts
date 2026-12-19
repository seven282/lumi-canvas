// Design walkthrough checklist + component notes （设计走查清单 /
// 组件注释， v1.2.5). Auto items are derived from the design itself
// (touch targets, contrast, empty text, hidden layers, note
// coverage); manual items are the human pass a rule engine cannot
// judge, ticked by hand and persisted inside the design JSON.
import { contrastReport } from "./ui-critique";
import type { UiDesign } from "./ui-design";

export interface ChecklistItem {
  key: string;
  label: string;
  detail: string;
  /** Auto items resolve from the design; manual ones need a tick. */
  auto: boolean;
  pass: boolean;
}

const INTERACTIVE = new Set(["button", "input", "toggle", "checkbox", "select", "tabs"]);

export function designChecklist(
  design: UiDesign,
  manual: Record<string, boolean>,
): ChecklistItem[] {
  const visible = design.elements.filter((e) => !e.hidden);
  const smallTargets = visible.filter(
    (e) => INTERACTIVE.has(e.type) && (e.h < 44 || e.w < 44),
  );
  const emptyText = visible.filter(
    (e) =>
      ["text", "button", "input", "badge"].includes(e.type) && !e.text.trim(),
  );
  const contrast = contrastReport(design);
  const contrastFail = contrast.filter((c) => !c.pass);
  const noted = design.elements.filter((e) => e.note.trim()).length;
  const overflow = visible.filter(
    (e) => e.x < 0 || e.y < 0 || e.x + e.w > design.frame.w || e.y + e.h > design.frame.h,
  );
  const auto: ChecklistItem[] = [
    {
      key: "touch-target",
      label: "触控目标 ≥44pt",
      detail: smallTargets.length
        ? `${smallTargets.length} 个可点元素太小：${smallTargets.slice(0, 3).map((e) => e.name).join("、")}`
        : "可点元素都够大",
      auto: true,
      pass: smallTargets.length === 0,
    },
    {
      key: "contrast",
      label: "文字对比度达标",
      detail: contrastFail.length
        ? `${contrastFail.map((c) => c.label).join("、")} 低于 WCAG AA`
        : "令牌对比度全部达标",
      auto: true,
      pass: contrastFail.length === 0,
    },
    {
      key: "empty-text",
      label: "没有空文字元素",
      detail: emptyText.length
        ? `${emptyText.length} 个元素文字为空：${emptyText.slice(0, 3).map((e) => e.name).join("、")}`
        : "文字都填了",
      auto: true,
      pass: emptyText.length === 0,
    },
    {
      key: "in-frame",
      label: "元素都在画板内",
      detail: overflow.length
        ? `${overflow.length} 个元素超出画板：${overflow.slice(0, 3).map((e) => e.name).join("、")}`
        : "没有溢出",
      auto: true,
      pass: overflow.length === 0,
    },
    {
      key: "notes",
      label: "关键组件有注释",
      detail:
        design.elements.length === 0
          ? "还没有元素"
          : `${noted}/${design.elements.length} 个元素写了组件注释`,
      auto: true,
      pass: design.elements.length > 0 && noted > 0,
    },
  ];
  const manualItems: [string, string, string][] = [
    ["hierarchy", "视觉层级一扫能懂", "主标题、主按钮第一眼能找到"],
    ["spacing", "间距走阶梯", "用间距标尺看过，未对齐的已吸附"],
    ["states", "状态齐全", "按下/禁用/空态/加载有交代（变体或多画板）"],
    ["dark", "暗色预览看过", "开暗色预览检查写死颜色"],
    ["breakpoint", "断点预览看过", "窄屏/宽屏下没有溢出和挤压"],
    ["copy", "文案无占位", "没有「示例」「Lorem」等占位文案残留"],
  ];
  return [
    ...auto,
    ...manualItems.map(([key, label, detail]) => ({
      key,
      label,
      detail,
      auto: false,
      pass: manual[key] === true,
    })),
  ];
}

export function checklistProgress(items: ChecklistItem[]): {
  done: number;
  total: number;
  percent: number;
} {
  const done = items.filter((i) => i.pass).length;
  return {
    done,
    total: items.length,
    percent: items.length ? Math.round((done / items.length) * 100) : 0,
  };
}

/** Toggle one manual item, returning the next persisted record. */
export function toggleChecklistItem(
  manual: Record<string, boolean>,
  key: string,
): Record<string, boolean> {
  const next = { ...manual };
  if (next[key]) delete next[key];
  else next[key] = true;
  return next;
}
