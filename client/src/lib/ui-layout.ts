// iOS layout constants + tab-bar element partials (extracted
// from ui-design.ts to break the ui-design <-> ui-components
// value-import cycle: both now depend one-way on this leaf
// module, which imports nothing). ui-design.ts re-exports
// IOS_LAYOUT and wraps iosTabBarElements with makeElement so
// existing imports keep working.

/* iOS design spec (apple-design skill / Apple HIG): layout
   constants. Components and AI generation follow the same spec
   so a generated screen reads as native iOS. */
export const IOS_LAYOUT = {
  margin: 16, // layout margin (16/20)
  safeTop: 59, // Dynamic Island safe area
  safeBottom: 34, // home indicator safe area
  navBarH: 44,
  tabBarH: 49,
  tabBarTotalH: 83, // 49 + 34 safe area
  touchTarget: 44, // default control size
  rowH: 44, // grouped list row
  searchH: 44,
  buttonH: 50,
  radiusCard: 12,
  radiusButton: 14,
  radiusSearch: 10,
} as const;

/** Structural partial of a UI element (ui-design's UiElement
 *  adds defaults via makeElement). Kept local so this module
 *  stays a leaf with no imports. */
export interface UiElementPartial {
  type:
    | "box"
    | "text"
    | "button"
    | "input"
    | "image"
    | "icon"
    | "divider"
    | "badge"
    | "avatar"
    | "toggle"
    | "checkbox"
    | "select"
    | "tabs"
    | "table"
    | "chart"
    | "card"
    | "lottie";
  name?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  text?: string;
  fill?: string;
  color?: string;
  fontSize?: number;
  weight?: number;
  radius?: number;
  opacity?: number;
  align?: "left" | "center" | "right";
  icon?: string;
}

/** iOS tab bar element group at a given y (49pt bar + 34pt safe
    area, hairline on top, filled-style icon + 11pt label, home
    indicator), as partials for makeElement / component builds. */
export function iosTabBarElements(W: number, y0: number): UiElementPartial[] {
  const tabs = [
    { icon: "home", label: "首页" },
    { icon: "grid", label: "发现" },
    { icon: "message", label: "消息" },
    { icon: "user", label: "我的" },
  ];
  const slot = W / tabs.length;
  const els: UiElementPartial[] = [
    { type: "box", name: "标签栏底", x: 0, y: y0, w: W, h: IOS_LAYOUT.tabBarTotalH, fill: "surface", radius: 0 },
    { type: "divider", name: "标签栏分割线", x: 0, y: y0, w: W, h: 1, fill: "border", radius: 0 },
  ];
  tabs.forEach((tab, i) => {
    const cx = slot * i + slot / 2;
    const selected = i === 0;
    els.push({
      type: "icon", name: `标签图标·${tab.label}`, x: cx - 14, y: y0 + 6, w: 28, h: 28,
      icon: tab.icon, color: selected ? "primary" : "muted",
    });
    els.push({
      type: "text", name: `标签文字·${tab.label}`, x: slot * i, y: y0 + 36, w: slot, h: 14,
      text: tab.label, fontSize: 11, weight: selected ? 600 : 400,
      color: selected ? "primary" : "muted", align: "center",
    });
  });
  els.push({
    type: "box", name: "Home 指示条", x: W / 2 - 67, y: y0 + IOS_LAYOUT.tabBarTotalH - 8, w: 134, h: 5,
    fill: "text", radius: 999, opacity: 0.85,
  });
  return els;
}
