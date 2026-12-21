// UI element leaf types (#396): extracted from ui-design.ts so
// ui-components can import UiElement without cycling back into
// ui-design (which imports the component library). ui-design
// re-exports these names for existing callers.
export const UI_ELEMENT_TYPES = [
  "box", "text", "button", "input", "image", "icon", "divider", "badge",
  "avatar", "toggle", "checkbox", "select", "tabs", "table", "chart", "card",
  "lottie",
] as const;
export type UiElementType = (typeof UI_ELEMENT_TYPES)[number];

export interface UiElement {
  id: string;
  type: UiElementType;
  name: string;
  x: number; y: number; w: number; h: number;
  text: string;
  fill: string;   // token name or #hex or ""
  color: string;  // token name or #hex or ""
  fontSize: number;
  weight: number;
  radius: number; // -1 = follow theme radius
  opacity: number;
  hidden: boolean;
  locked: boolean;
  align: "left" | "center" | "right";
  items: string[];      // tabs / table columns
  rows: string[][];     // table rows
  data: number[];       // chart data
  chartKind: "bar" | "line" | "donut";
  checked: boolean;
  icon: string;
  /** Component variant state (Figma variants): default / pressed / disabled. */
  state: UiElementState;
  /** Prototype jump target node id; 0 = no jump. */
  linkNodeId: number;
  /** Component note （组件注释）: intent / handoff remark, exported
   *  as a code comment and design.json props.note. */
  note: string;
}
export const UI_ELEMENT_STATES = ["default", "pressed", "disabled"] as const;
export type UiElementState = (typeof UI_ELEMENT_STATES)[number];
export const UI_STATE_LABELS: Record<UiElementState, string> = {
  default: "默认", pressed: "按下", disabled: "禁用",
};
