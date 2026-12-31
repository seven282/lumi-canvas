// Customisable single-key shortcuts + canvas grid density
import type { LayerMode } from "./card-actions";
import type { AlignMode } from "./layout-smart";

export const SHORTCUT_ACTIONS = [
  { key: "select", label: "选择工具", fallback: "v" }, { key: "hand", label: "抓手工具（拖动画布）", fallback: "h" },
  { key: "text", label: "文字工具", fallback: "t" }, { key: "frame", label: "把选中卡框成一组", fallback: "f" },
  { key: "zoomIn", label: "放大画布", fallback: "+" }, { key: "zoomOut", label: "缩小画布", fallback: "-" },
  { key: "fit", label: "适应全部卡片", fallback: "0" },
] as const;

export type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number]["key"];
export type ShortcutBindings = Record<ShortcutAction, string>;

export const DEFAULT_SHORTCUTS: ShortcutBindings = { select: "v", hand: "h", text: "t", frame: "f", zoomIn: "+", zoomOut: "-", fit: "0" };

/** Keys that can never be bound (already mean something / not single printables). */
const RESERVED = new Set(["?", " ", "escape", "tab", "enter", "delete", "backspace"]);

/** Normalise a key to bindable form, or null ("=" counts as "+"). */
export function normalizeShortcutKey(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  if (key.length !== 1 || RESERVED.has(key)) return null;
  if (!/^[a-z0-9+\-_=.,;'/[\]]$/.test(key)) return null;
  return key === "=" ? "+" : key;
}

/** Parse persisted bindings; malformed/duplicate entries fall back per action. */
export function parseShortcuts(raw: string | null): ShortcutBindings {
  const out: ShortcutBindings = { ...DEFAULT_SHORTCUTS };
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed !== "object" || parsed == null) return out;
    const taken = new Set<string>();
    for (const { key } of SHORTCUT_ACTIONS) {
      const value = normalizeShortcutKey(String((parsed as Record<string, unknown>)[key] ?? ""),);
      if (value && !taken.has(value)) {
        out[key] = value;
        taken.add(value);
      }
    }
    return out; // claimed defaults stay; resolve order decides (first wins)
  } catch {
    return out;
  }
}

/** Which action a plain key press triggers, or null. */
export function shortcutActionOf(bindings: ShortcutBindings, rawKey: string): ShortcutAction | null {
  const key = normalizeShortcutKey(rawKey);
  if (!key) return null;
  for (const { key: action } of SHORTCUT_ACTIONS) {
    if (bindings[action] === key) return action;
  }
  return null;
}

type RebindResult = { ok: true; bindings: ShortcutBindings } | { ok: false; reason: string };

/** Rebind one action; conflicts refused with the holder's label. */
export function rebindShortcut(bindings: ShortcutBindings, action: ShortcutAction, rawKey: string): RebindResult {
  const key = normalizeShortcutKey(rawKey);
  if (!key) return { ok: false, reason: "只能绑单个字母、数字或 + - 等符号键" };
  const holder = SHORTCUT_ACTIONS.find((a) => a.key !== action && bindings[a.key] === key,);
  if (holder) {
    return { ok: false, reason: `「${key.toUpperCase()}」已被「${holder.label}」占用，先给它换一个键` };
  }
  return { ok: true, bindings: { ...bindings, [action]: key } };
}

export function isDefaultShortcuts(bindings: ShortcutBindings): boolean { return SHORTCUT_ACTIONS.every((a) => bindings[a.key] === DEFAULT_SHORTCUTS[a.key],); }

/* ---- Canvas grid density （画布网格密度） --- */

export const GRID_DENSITIES = [
  { key: "off", label: "关闭", spacing: 0 }, { key: "sparse", label: "稀疏", spacing: 52 },
  { key: "standard", label: "标准", spacing: 26 }, { key: "dense", label: "细密", spacing: 13 },
] as const;

export type GridDensity = (typeof GRID_DENSITIES)[number]["key"];

export function gridDensityOf(raw: string | null | undefined): GridDensity { return GRID_DENSITIES.some((g) => g.key === raw) ? (raw as GridDensity) : "standard"; }

/** Dot spacing in world px for a density (0 = no dots). */
export function gridSpacing(density: GridDensity): number { return GRID_DENSITIES.find((g) => g.key === density)?.spacing ?? 26; }

export function nextGridDensity(density: GridDensity): GridDensity {
  const order: GridDensity[] = ["standard", "dense", "sparse", "off"];
  const idx = order.indexOf(density);
  return order[(idx + 1) % order.length] ?? "standard";
}

type ComboKey = {
  altKey: boolean; ctrlKey: boolean; metaKey: boolean;
  shiftKey: boolean; code: string; isComposing?: boolean;
};

/* Alt+M minimap toggle: fixed combo, e.code-matched (macOS Option+M types µ); modifiers/composition disqualify. */
export function isMinimapToggleKey(e: ComboKey): boolean {
  return e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
    !e.isComposing && e.code === "KeyM";
}

/* Zoom trio (v1.7.27): Shift+1/2/0 fit/selection/actual; e.code-matched. */
export type ZoomShortcut = "fit" | "selection" | "actual";
/* Ctrl/Cmd combos below (layer v1.7.29, lock/hide v1.7.31, group v1.7.32): e.code-matched, shared guard. */
const modCombo = (e: ComboKey) => !e.altKey && !e.isComposing && (e.ctrlKey || e.metaKey);
export function layerShortcutOf(e: ComboKey): LayerMode | null {
  if (!modCombo(e)) return null;
  if (e.code === "BracketRight") return e.shiftKey ? "top" : "up";
  if (e.code === "BracketLeft") return e.shiftKey ? "bottom" : "down";
  return null;
}

export function zoomShortcutOf(e: ComboKey): ZoomShortcut | null {
  if (!e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.isComposing)
    return null;
  return e.code === "Digit1" ? "fit"
    : e.code === "Digit2" ? "selection"
    : e.code === "Digit0" ? "actual" : null;
}

/* Align (v1.7.30): Alt+A/D/W/S/H/V; one table feeds key check + menu hint. */
const ALIGN_KEYS: [string, AlignMode][] = [
  ["KeyA", "left"], ["KeyD", "right"], ["KeyW", "top"],
  ["KeyS", "bottom"], ["KeyH", "center-x"], ["KeyV", "middle-y"],
];
export function alignShortcutOf(e: ComboKey): AlignMode | null {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing)
    return null;
  return ALIGN_KEYS.find(([code]) => code === e.code)?.[1] ?? null;
}
export function alignHintOf(mode: AlignMode): string | null {
  const hit = ALIGN_KEYS.find(([, m]) => m === mode);
  return hit ? `Alt+${hit[0].slice(3)}` : null;
}
export type LockHideShortcut = "lock" | "hide";
export function lockHideShortcutOf(e: ComboKey): LockHideShortcut | null {
  if (!modCombo(e) || !e.shiftKey) return null;
  return e.code === "KeyL" ? "lock" : e.code === "KeyH" ? "hide" : null;
}
export type GroupShortcut = "group" | "ungroup";
export function groupShortcutOf(e: ComboKey): GroupShortcut | null {
  if (!modCombo(e)) return null;
  return e.code === "KeyG" ? (e.shiftKey ? "ungroup" : "group") : null;
}
