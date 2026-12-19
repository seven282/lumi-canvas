// UI component variant library + responsive breakpoints (v1.2.0).
// Variants are named style presets applied to the selected element
// (button / card / badge / input); breakpoints drive the editor's
// preview width so a design can be checked at phone / tablet /
// desktop widths without changing the saved frame.
import type { UiElement, UiElementType } from "./ui-design";

export interface UiVariant {
  key: string;
  label: string;
  types: UiElementType[];
  patch: Partial<UiElement>;
}

export const UI_VARIANTS: UiVariant[] = [
  { key: "btn-primary", label: "主按钮", types: ["button"], patch: { fill: "primary", color: "onPrimary", weight: 600, radius: 999 } },
  { key: "btn-secondary", label: "次按钮", types: ["button"], patch: { fill: "surface2", color: "text", weight: 600, radius: 999 } },
  { key: "btn-ghost", label: "幽灵按钮", types: ["button"], patch: { fill: "", color: "primary", weight: 600, radius: 999 } },
  { key: "btn-danger", label: "危险按钮", types: ["button"], patch: { fill: "danger", color: "onPrimary", weight: 600, radius: 999 } },
  { key: "card-flat", label: "平面卡片", types: ["card", "box"], patch: { fill: "surface", radius: -1 } },
  { key: "card-soft", label: "柔和卡片", types: ["card", "box"], patch: { fill: "surface2", radius: 20 } },
  { key: "card-outline", label: "描边卡片", types: ["card", "box"], patch: { fill: "", radius: -1 } },
  { key: "badge-solid", label: "实心徽章", types: ["badge"], patch: { fill: "primary", color: "onPrimary", weight: 600, radius: 999 } },
  { key: "badge-soft", label: "柔和徽章", types: ["badge"], patch: { fill: "surface2", color: "muted", weight: 600, radius: 999 } },
  { key: "input-filled", label: "填充输入框", types: ["input", "select"], patch: { fill: "surface2", color: "text", radius: 12 } },
  { key: "input-plain", label: "无底输入框", types: ["input", "select"], patch: { fill: "", color: "text", radius: 12 } },
  { key: "title-large", label: "大标题", types: ["text"], patch: { fontSize: 28, weight: 700, color: "text" } },
  { key: "title-section", label: "小节标题", types: ["text"], patch: { fontSize: 17, weight: 600, color: "text" } },
  { key: "text-body", label: "正文", types: ["text"], patch: { fontSize: 15, weight: 400, color: "text" } },
  { key: "text-caption", label: "说明文字", types: ["text"], patch: { fontSize: 12, weight: 400, color: "muted" } },
];

export function variantsForType(type: UiElementType): UiVariant[] {
  return UI_VARIANTS.filter((v) => v.types.includes(type));
}

/** Which variant (if any) the element currently matches exactly. */
export function activeVariantKey(element: UiElement): string | null {
  for (const variant of variantsForType(element.type)) {
    const matches = Object.entries(variant.patch).every(
      ([key, value]) => element[key as keyof UiElement] === value,
    );
    if (matches) return variant.key;
  }
  return null;
}

export interface UiBreakpoint {
  key: string;
  label: string;
  /** Preview width in pt; null = the saved frame width. */
  width: number | null;
}

export const UI_BREAKPOINTS: UiBreakpoint[] = [
  { key: "frame", label: "画板", width: null },
  { key: "phone", label: "手机 375", width: 375 },
  { key: "tablet", label: "平板 768", width: 768 },
  { key: "desktop", label: "桌面 1280", width: 1280 },
];

/** Elements that would overflow a breakpoint width (right edge past
 *  the preview, hidden ones excluded) — the honest check a
 *  responsive preview exists for. */
export function breakpointOverflow(
  elements: Pick<UiElement, "x" | "w" | "hidden">[],
  width: number,
): number {
  return elements.filter((e) => !e.hidden && e.x + e.w > width + 0.5).length;
}
