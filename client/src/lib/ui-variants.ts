// UI component variant library + responsive breakpoints.
import type { UiDesign, UiElement, UiElementType } from "./ui-design";

export interface UiVariant {
  key: string;
  label: string;
  types: UiElementType[];
  patch: Partial<UiElement>;
}

export const UI_VARIANTS: UiVariant[] = ([["btn-primary","主按钮",["button"],{ fill: "primary", color: "onPrimary", weight: 600, radius: 999 }],["btn-secondary","次按钮",["button"],{ fill: "surface2", color: "text", weight: 600, radius: 999 }],["btn-ghost","幽灵按钮",["button"],{ fill: "", color: "primary", weight: 600, radius: 999 }],["btn-danger","危险按钮",["button"],{ fill: "danger", color: "onPrimary", weight: 600, radius: 999 }],["card-flat","平面卡片",["card", "box"],{ fill: "surface", radius: -1 }],["card-soft","柔和卡片",["card", "box"],{ fill: "surface2", radius: 20 }],["card-outline","描边卡片",["card", "box"],{ fill: "", radius: -1 }],["badge-solid","实心徽章",["badge"],{ fill: "primary", color: "onPrimary", weight: 600, radius: 999 }],["badge-soft","柔和徽章",["badge"],{ fill: "surface2", color: "muted", weight: 600, radius: 999 }],["input-filled","填充输入框",["input", "select"],{ fill: "surface2", color: "text", radius: 12 }],["input-plain","无底输入框",["input", "select"],{ fill: "", color: "text", radius: 12 }],["title-large","大标题",["text"],{ fontSize: 28, weight: 700, color: "text" }],["title-section","小节标题",["text"],{ fontSize: 17, weight: 600, color: "text" }],["text-body","正文",["text"],{ fontSize: 15, weight: 400, color: "text" }],["text-caption","说明文字",["text"],{ fontSize: 12, weight: 400, color: "muted" }]] as [string,string,UiElementType[],Partial<UiElement>][]).map(([key,label,types,patch])=>({key,label,types,patch}));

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

export const UI_BREAKPOINTS: UiBreakpoint[] = ([["frame","画板",null],["phone","手机 375",375],["tablet","平板 768",768],["desktop","桌面 1280",1280]] as [string,string,number|null][]).map(([key,label,width])=>({key,label,width}));

/** Elements that would overflow a breakpoint width (right edge past the preview, hidden ones excluded) — the honest
 *  check a responsive preview exists for. */
export function breakpointOverflow(
  elements: Pick<UiElement, "x" | "w" | "hidden">[],
  width: number,
): number {
  return elements.filter((e) => !e.hidden && e.x + e.w > width + 0.5).length;
}

/** Apply one variant to every element of the same type(s) at once （变体一键套用）: restyle all buttons/cards in a single
 *  tap instead of element by element. Locked elements are left alone. Returns the next elements plus how many
 *  actually changed. */
export function applyVariantToSameType(
  elements: UiElement[],
  variant: UiVariant,
): { elements: UiElement[]; changed: number } {
  let changed = 0;
  const next = elements.map((element) => {
    if (element.locked || !variant.types.includes(element.type)) {
      return element;
    }
    const differs = Object.entries(variant.patch).some(([key, value]) => element[key as keyof UiElement] !== value,);
    if (!differs) return element;
    changed += 1;
    return { ...element, ...variant.patch };
  });
  return { elements: next, changed };
}

/** A copy of the design fitted to a breakpoint width for export （断点导出）: geometry and type scale by
 *  width/frame-width so the exported HTML really is the phone/tablet/desktop layout, while the saved design keeps
 *  its own frame. Font sizes floor at 10pt so scaled-down text stays readable. */
export function designAtBreakpoint(design: UiDesign, width: number): UiDesign {
  if (!Number.isFinite(width) || width <= 0 || design.frame.w <= 0) {
    return design;
  }
  const scale = width / design.frame.w;
  return {
    ...design,
    frame: { ...design.frame, w: width, h: Math.round(design.frame.h * scale) },
    elements: design.elements.map((element) => ({
      ...element,
      x: Math.round(element.x * scale),
      y: Math.round(element.y * scale),
      w: Math.max(1, Math.round(element.w * scale)),
      h: Math.max(1, Math.round(element.h * scale)),
      fontSize: Math.max(10, Math.round(element.fontSize * scale)),
    })),
  };
}
