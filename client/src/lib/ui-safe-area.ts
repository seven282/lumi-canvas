// Safe-area preview + touch-target check （安全区预览 / 触控区
// 检查， v1.2.8). Zones follow iOS HIG constants already in
// IOS_LAYOUT (Dynamic Island 59pt top, home indicator 34pt
// bottom); only phone-width frames get zones. Touch check lists
// every interactive element under 44pt in either dimension —
// the walkthrough checklist counts them, this names them and
// the editor outlines them on the board.
import { IOS_LAYOUT, type UiDesign, type UiElement } from "./ui-design";

export interface SafeZone {
  key: "top" | "bottom";
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function isPhoneFrame(frame: { w: number }): boolean {
  return frame.w <= 500;
}

export function safeAreaZones(frame: { w: number; h: number }): SafeZone[] {
  if (!isPhoneFrame(frame)) return [];
  return [
    {
      key: "top",
      label: `顶部安全区 ${IOS_LAYOUT.safeTop}pt（灵动岛）`,
      x: 0,
      y: 0,
      w: frame.w,
      h: IOS_LAYOUT.safeTop,
    },
    {
      key: "bottom",
      label: `底部安全区 ${IOS_LAYOUT.safeBottom}pt（Home 指示条）`,
      x: 0,
      y: frame.h - IOS_LAYOUT.safeBottom,
      w: frame.w,
      h: IOS_LAYOUT.safeBottom,
    },
  ];
}

const INTERACTIVE = new Set([
  "button", "input", "toggle", "checkbox", "select", "tabs", "icon",
]);

export function isInteractiveElement(el: UiElement): boolean {
  return INTERACTIVE.has(el.type);
}

/** Interactive elements intruding into a safe zone (tab-bar
 *  residents at the very bottom are system-placed, not faults). */
export function safeAreaIntrusions(design: UiDesign): UiElement[] {
  const zones = safeAreaZones(design.frame);
  if (zones.length === 0) return [];
  return design.elements.filter((el) => {
    if (el.hidden || !isInteractiveElement(el)) return false;
    const inTop = el.y < IOS_LAYOUT.safeTop && el.y + el.h > 20;
    const inBottom =
      el.y + el.h > design.frame.h - IOS_LAYOUT.safeBottom &&
      el.y < design.frame.h - IOS_LAYOUT.tabBarTotalH;
    return inTop || inBottom;
  });
}

export interface TouchIssue {
  id: string;
  name: string;
  w: number;
  h: number;
  detail: string;
}

export function touchTargetIssues(design: UiDesign): TouchIssue[] {
  const min = IOS_LAYOUT.touchTarget;
  return design.elements
    .filter(
      (el) =>
        !el.hidden && isInteractiveElement(el) && (el.w < min || el.h < min),
    )
    .map((el) => ({
      id: el.id,
      name: el.name,
      w: Math.round(el.w),
      h: Math.round(el.h),
      detail: `${Math.round(el.w)}×${Math.round(el.h)}pt，小于 ${min}pt`,
    }));
}
