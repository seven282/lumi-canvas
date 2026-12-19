// UI font hierarchy + dark-mode preview （字体层级检查 / 暗色
// 模式预览， v1.2.3). Split from ui-critique.ts so the critique
// module stays under its size ratchet; critiqueDesign folds these
// findings in, the editor renders the preview.
import {
  THEME_PRESETS,
  type UiDesign,
  type UiElement,
} from "./ui-design";

/** One font-hierarchy problem （字体层级检查， v1.2.3): the screen
 *  has no title level, or two levels sit 1pt apart and read as a
 *  mistake rather than a hierarchy. `fixSize`/`fixWeight` are the
 *  one-tap repair. */
export interface FontHierarchyIssue {
  targetId: string;
  title: string;
  detail: string;
  fixSize: number;
  fixWeight?: number;
}

export function fontHierarchyIssues(
  design: UiDesign,
): FontHierarchyIssue[] {
  const texts = design.elements.filter(
    (e) => !e.hidden && e.type === "text" && e.text.trim().length > 0,
  );
  const issues: FontHierarchyIssue[] = [];
  if (texts.length < 3) return issues;
  const sorted = [...texts].sort((a, b) => b.fontSize - a.fontSize);
  const largest = sorted[0] as UiElement;
  // No title level: everything is body-sized, nothing leads.
  if (largest.fontSize < 20) {
    issues.push({
      targetId: largest.id,
      title: "没有标题层级",
      detail: `最大字号只有 ${Math.round(largest.fontSize)}pt，整屏都是正文大小，眼睛找不到入口；修复把「${largest.name}」升到标题2 22pt 粗体。`,
      fixSize: 22,
      fixWeight: Math.max(largest.weight, 700),
    });
  }
  // Muddy levels: distinct sizes 1pt apart.
  const bySize = new Map<number, UiElement>();
  for (const e of texts) {
    const size = Math.round(e.fontSize);
    if (!bySize.has(size)) bySize.set(size, e);
  }
  const sizes = [...bySize.keys()].sort((a, b) => b - a);
  for (let i = 1; i < sizes.length; i++) {
    const bigger = sizes[i - 1] as number;
    const smaller = sizes[i] as number;
    if (bigger - smaller === 1) {
      const el = bySize.get(smaller) as UiElement;
      issues.push({
        targetId: el.id,
        title: `字号层级太接近（${bigger} / ${smaller}pt）`,
        detail: `相邻层级只差 1pt，看起来像排版失误而不是层级；修复把 ${smaller}pt 并入 ${bigger}pt。`,
        fixSize: bigger,
      });
    }
  }
  return issues;
}

/** Dark-mode preview （暗色模式预览， v1.2.3): the same design
 *  rendered with the iOS dark token set, keeping the design's own
 *  radius / base size / spacing. Preview only — the saved design
 *  is untouched, so toggling back is lossless. Elements with
 *  hard-coded hex colours stay as-is, which is exactly what the
 *  preview is meant to expose. */
export function darkPreviewDesign(design: UiDesign): UiDesign {
  const dark = THEME_PRESETS.find((t) => t.key === "ios-dark");
  if (!dark) return design;
  return {
    ...design,
    theme: {
      ...dark.theme,
      radius: design.theme.radius,
      fontSize: design.theme.fontSize,
      space: design.theme.space,
    },
  };
}

/** True when the design already uses a dark background, so the
 *  preview toggle can label itself honestly. */
export function isDarkDesign(design: UiDesign): boolean {
  const hex = design.theme.bg;
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.35;
}
