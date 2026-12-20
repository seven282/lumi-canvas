// Card-internal layers + shape/text styles (v1.2.2 split from
// lib/core.ts): shape style, overlay/builtin layers, blend modes,
// font presets and curved-text layout. Pure logic, unit-tested;
// core.ts re-exports everything here so existing imports hold.
import { MAX_OVERLAY_LAYERS } from "./constants";
import { clamp, safeColor } from "./primitives";
import { CONTENT_BLACK, CONTENT_BRAND, CONTENT_INK, CONTENT_PAPER, CONTENT_SHAPE_FILL } from "./tokens";
export { MAX_OVERLAY_LAYERS };

/** Structural minimum the layer logic needs from a card. */
export interface LayerNodeInput {
  kind: string;
  data: Record<string, string>;
  imageUrl: string | null;
}

/** imageUrl doubles as the audio / Lottie blob URL on audio and
 *  Lottie cards; only other cards may render it as a picture. */
export function hasCardImage(node: LayerNodeInput): boolean {
  return !!node.imageUrl && node.kind !== "audio" && node.kind !== "lottie";
}

export const SHAPE_TYPES = [
  { key: "rect", label: "矩形" },
  { key: "ellipse", label: "圆形" },
  { key: "triangle", label: "三角" },
  { key: "diamond", label: "菱形" },
  { key: "line", label: "线条" },
  { key: "arrow", label: "箭头" },
] as const;

export interface ShapeStyle {
  shapeType: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  radius: number;
  opacity: number;
  rotation: number;
}
export function shapeStyleOf(data: Record<string, string>): ShapeStyle {
  const num = (raw: string | undefined, fallback: number, lo: number, hi: number) => {
    const v = Number(raw);
    return Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
  };
  return {
    shapeType: SHAPE_TYPES.some((t) => t.key === data.shapeType) ? (data.shapeType as string) : "rect",
    fill: safeColor(data.fill ?? CONTENT_SHAPE_FILL, CONTENT_SHAPE_FILL),
    stroke: safeColor(data.stroke ?? CONTENT_INK, CONTENT_INK),
    strokeWidth: num(data.strokeWidth, 2, 0, 24),
    radius: num(data.radius, 16, 0, 120),
    opacity: num(data.opacity, 1, 0.05, 1),
    rotation: num(data.rotation, 0, -360, 360),
  };
}
export function shapeStyleData(style: ShapeStyle): Record<string, string> {
  return {
    shapeType: style.shapeType,
    fill: style.fill,
    stroke: style.stroke,
    strokeWidth: String(style.strokeWidth),
    radius: String(style.radius),
    opacity: String(style.opacity),
    rotation: String(style.rotation),
  };
}

// ---- Card-internal layers （卡内图层） --------------------------------
// Like Figma / Jimeng, 图层 belongs to ONE selected card: its own
// background colour, image, text, shapes and stroke stack inside the
// card. The canvas-wide stacking of cards is the separate 卡片列表.
// Built-in layers derive from the card kind; their hide / lock /
// opacity / colour state lives in data.layerState (JSON). Extra
// text / shape layers the user adds on top of a card (sticker
// captions, badges) are independent overlays in data.layers (JSON) —
// movable, deletable, never burned into the image; export merges
// them. Stacking order (bottom-first ids) lives in data.layerOrder.

export type CardLayerType = "background" | "image" | "text" | "shape" | "stroke";

export interface OverlayLayer {
  id: string;
  type: "text" | "shape";
  name: string;
  /** Centre position as fractions of the card box. */
  x: number;
  y: number;
  /** Shape size / text max-width, as fractions of the card box. */
  w: number;
  h: number;
  text: string;
  /** Font size as a fraction of card width (text layers). */
  size: number;
  color: string;
  bold: boolean;
  align: "left" | "center" | "right";
  bg: string;
  textStroke: boolean;
  shapeType: string;
  fill: string;
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
  hidden: boolean;
  locked: boolean;
  /** Blend mode key (BLEND_MODES), normal = source-over. */
  blend: string;
  /** Drop shadow blur in px at card scale, 0 = off. */
  shadow: number;
  shadowColor: string;
  /** Text outline colour/width (text layers; width 0 = use legacy stroke). */
  strokeTextColor: string;
  strokeTextWidth: number;
  /** Font preset key (FONT_PRESETS, text layers). */
  font: string;
  /** Curved text bend -100..100, 0 = straight (text layers). */
  curve: number;
}

export interface BuiltinLayerState {
  hidden?: boolean;
  locked?: boolean;
  opacity?: number;
  color?: string;
  width?: number;
  blend?: string;
  shadow?: number;
}

export interface CardLayer {
  id: string;
  type: CardLayerType;
  name: string;
  builtin: boolean;
  overlay: OverlayLayer | null;
  hidden: boolean;
  locked: boolean;
  opacity: number;
  blend: string;
  shadow: number;
}

/** data values cap at 4000 chars server-side; overlays stay compact. */

export function overlayDefaults(type: "text" | "shape"): Omit<OverlayLayer, "id" | "type"> {
  return type === "text"
    ? {
        name: "文字",
        x: 0.5, y: 0.85, w: 0.86, h: 0.14,
        text: "输入文字", size: 0.09, color: CONTENT_PAPER, bold: true,
        align: "center", bg: CONTENT_BLACK, textStroke: true,
        shapeType: "rect", fill: CONTENT_BRAND, strokeColor: CONTENT_INK,
        strokeWidth: 2, opacity: 1, hidden: false, locked: false,
        blend: "normal", shadow: 0, shadowColor: CONTENT_BLACK,
        strokeTextColor: "", strokeTextWidth: 0, font: "sans", curve: 0,
      }
    : {
        name: "图形",
        x: 0.5, y: 0.5, w: 0.45, h: 0.3,
        text: "", size: 0.09, color: CONTENT_PAPER, bold: true,
        align: "center", bg: "", textStroke: false,
        shapeType: "rect", fill: CONTENT_BRAND, strokeColor: CONTENT_INK,
        strokeWidth: 2, opacity: 1, hidden: false, locked: false,
        blend: "normal", shadow: 0, shadowColor: CONTENT_BLACK,
        strokeTextColor: "", strokeTextWidth: 0, font: "sans", curve: 0,
      };
}

export function newOverlayLayer(type: "text" | "shape", count: number): OverlayLayer {
  return {
    ...overlayDefaults(type),
    id: `ov-${Date.now().toString(36)}-${count}`,
    type,
    name: type === "text" ? `文字 ${count + 1}` : `图形 ${count + 1}`,
    // Cascade new layers slightly so they don't stack invisibly.
    x: clamp(0.5 + (count % 3) * 0.04, 0.1, 0.9),
    y: type === "text" ? clamp(0.85 - (count % 3) * 0.05, 0.1, 0.95) : clamp(0.5 + (count % 3) * 0.04, 0.1, 0.9),
  };
}


/** Parse caches (v1.5.4): cardLayersOf runs for every visible card
 *  on every render (drag frames included) and used to JSON.parse
 *  layers/layerState/layerOrder each time. Keyed by the raw stored
 *  strings, bounded, cleared wholesale when full. Returned arrays /
 *  objects are shared — callers must not mutate them. */
const parseCache = new Map<string, unknown>();
function cachedParse<T>(key: string, compute: () => T): T {
  const hit = parseCache.get(key);
  if (hit !== undefined) return hit as T;
  const value = compute();
  if (parseCache.size >= 512) parseCache.clear();
  parseCache.set(key, value);
  return value;
}

export function parseOverlayLayers(data: Record<string, string>): OverlayLayer[] {
  return cachedParse(`ov:${data.layers ?? ""}`, () => parseOverlayLayersRaw(data));
}

function parseOverlayLayersRaw(data: Record<string, string>): OverlayLayer[] {
  try {
    const parsed: unknown = JSON.parse(data.layers ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((raw) => {
      if (!raw || typeof raw !== "object") return [];
      const r = raw as Record<string, unknown>;
      const type = r.type === "shape" ? "shape" : "text";
      const d = overlayDefaults(type);
      const num = (v: unknown, fallback: number, lo: number, hi: number) =>
        typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
      const str = (v: unknown, fallback: string) =>
        typeof v === "string" ? v : fallback;
      return [{
        ...d,
        id: str(r.id, `ov-${Math.random().toString(36).slice(2, 8)}`),
        type,
        name: str(r.name, d.name).slice(0, 24),
        x: num(r.x, d.x, -0.2, 1.2),
        y: num(r.y, d.y, -0.2, 1.2),
        w: num(r.w, d.w, 0.05, 1.2),
        h: num(r.h, d.h, 0.03, 1.2),
        text: str(r.text, d.text).slice(0, 200),
        size: num(r.size, d.size, 0.02, 0.3),
        color: safeColor(str(r.color, d.color), d.color),
        bold: typeof r.bold === "boolean" ? r.bold : d.bold,
        align: r.align === "left" || r.align === "right" ? r.align : "center",
        bg: safeColor(str(r.bg, d.bg), d.bg),
        textStroke: typeof r.textStroke === "boolean" ? r.textStroke : d.textStroke,
        shapeType: SHAPE_TYPES.some((t) => t.key === r.shapeType) ? (r.shapeType as string) : d.shapeType,
        fill: safeColor(str(r.fill, d.fill), d.fill),
        strokeColor: safeColor(str(r.strokeColor, d.strokeColor), d.strokeColor),
        strokeWidth: num(r.strokeWidth, d.strokeWidth, 0, 24),
        opacity: num(r.opacity, 1, 0.05, 1),
        hidden: r.hidden === true,
        locked: r.locked === true,
        blend: blendModeOf(typeof r.blend === "string" ? r.blend : undefined),
        shadow: num(r.shadow, 0, 0, 40),
        shadowColor: safeColor(str(r.shadowColor, CONTENT_BLACK), CONTENT_BLACK) || CONTENT_BLACK,
        strokeTextColor: safeColor(str(r.strokeTextColor, ""), ""),
        strokeTextWidth: num(r.strokeTextWidth, 0, 0, 24),
        font: fontPresetOf(typeof r.font === "string" ? r.font : undefined).key,
        curve: num(r.curve, 0, -100, 100),
      } satisfies OverlayLayer];
    }).slice(0, MAX_OVERLAY_LAYERS);
  } catch {
    return [];
  }
}

/** Compact JSON: defaults omitted so 12 layers fit the data cap. */
export function serializeOverlayLayers(layers: OverlayLayer[]): string {
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return JSON.stringify(
    layers.slice(0, MAX_OVERLAY_LAYERS).map((l) => {
      const d = overlayDefaults(l.type);
      const out: Record<string, unknown> = {
        id: l.id, type: l.type, name: l.name,
        x: round(l.x), y: round(l.y), w: round(l.w), h: round(l.h),
      };
      if (l.type === "text") {
        out.text = l.text.slice(0, 200);
        out.size = round(l.size);
        out.color = l.color;
        if (l.bold !== d.bold) out.bold = l.bold;
        if (l.align !== d.align) out.align = l.align;
        if (l.bg !== d.bg) out.bg = l.bg;
        if (l.textStroke !== d.textStroke) out.textStroke = l.textStroke;
      } else {
        if (l.shapeType !== d.shapeType) out.shapeType = l.shapeType;
        if (l.fill !== d.fill) out.fill = l.fill;
        if (l.strokeColor !== d.strokeColor) out.strokeColor = l.strokeColor;
        if (l.strokeWidth !== d.strokeWidth) out.strokeWidth = l.strokeWidth;
      }
      if (l.blend && l.blend !== "normal") out.blend = l.blend;
      if (l.shadow > 0) { out.shadow = round(l.shadow); out.shadowColor = l.shadowColor; }
      if (l.type === "text") {
        if (l.font && l.font !== "sans") out.font = l.font;
        if (l.curve) out.curve = round(l.curve);
        if (l.strokeTextColor) out.strokeTextColor = l.strokeTextColor;
        if (l.strokeTextWidth > 0) out.strokeTextWidth = round(l.strokeTextWidth);
      }
      if (l.opacity !== 1) out.opacity = round(l.opacity);
      if (l.hidden) out.hidden = true;
      if (l.locked) out.locked = true;
      return out;
    }),
  );
}

export function parseLayerState(data: Record<string, string>): Record<string, BuiltinLayerState> {
  return cachedParse(`ls:${data.layerState ?? ""}`, () => parseLayerStateRaw(data));
}

function parseLayerStateRaw(data: Record<string, string>): Record<string, BuiltinLayerState> {
  try {
    const parsed: unknown = JSON.parse(data.layerState ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, BuiltinLayerState> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const r = value as Record<string, unknown>;
      out[key] = {
        hidden: r.hidden === true,
        locked: r.locked === true,
        opacity: typeof r.opacity === "number" && Number.isFinite(r.opacity) ? clamp(r.opacity, 0.05, 1) : 1,
        color: typeof r.color === "string" ? safeColor(r.color, "") : "",
        width: typeof r.width === "number" && Number.isFinite(r.width) ? clamp(r.width, 0, 12) : undefined,
        blend: blendModeOf(typeof r.blend === "string" ? r.blend : undefined),
        shadow: typeof r.shadow === "number" && Number.isFinite(r.shadow) ? clamp(r.shadow, 0, 40) : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

const IMAGE_LAYER_KINDS: string[] = ["character", "subject", "image", "ipadapter", "instantid"];

/** Built-in layers of a card, bottom-first, before user reordering. */
export function builtinLayersOf(node: LayerNodeInput): { id: string; type: CardLayerType; name: string }[] {
  const bg = { id: "background", type: "background" as const, name: "背景" };
  const text = { id: "text", type: "text" as const, name: "文字" };
  const stroke = { id: "stroke", type: "stroke" as const, name: "描边" };
  switch (node.kind) {
    case "shape":
      return [bg, { id: "shape", type: "shape", name: "图形" }, text, stroke];
    case "text":
      return [bg, text];
    case "audio":
      return [bg, { id: "waveform", type: "shape", name: "波形" }, text, stroke];
    case "lottie":
      return [bg, { id: "lottie", type: "shape", name: "动画" }, text, stroke];
    case "frame":
      return [bg, text, stroke];
    default:
      return IMAGE_LAYER_KINDS.includes(node.kind) || hasCardImage(node)
        ? [bg, { id: "image", type: "image", name: "图片" }, text, stroke]
        : [bg, text, stroke];
  }
}

/** All layers of one card, bottom-first, in the user's stacking order. */
export function cardLayersOf(node: LayerNodeInput): CardLayer[] {
  const key = `cl:${node.kind}:${hasCardImage(node) ? 1 : 0}:${node.data.layers ?? ""}\u0000${node.data.layerState ?? ""}\u0000${node.data.layerOrder ?? ""}`;
  return cachedParse(key, () => cardLayersOfRaw(node));
}

function cardLayersOfRaw(node: LayerNodeInput): CardLayer[] {
  const state = parseLayerState(node.data);
  const overlays = parseOverlayLayers(node.data);
  const builtins = builtinLayersOf(node);
  const byId = new Map<string, CardLayer>();
  for (const b of builtins) {
    const st = state[b.id] ?? {};
    byId.set(b.id, {
      id: b.id, type: b.type, name: b.name, builtin: true, overlay: null,
      hidden: st.hidden === true, locked: st.locked === true,
      opacity: st.opacity ?? 1,
      blend: blendModeOf(st.blend), shadow: st.shadow ?? 0,
    });
  }
  for (const ov of overlays) {
    byId.set(ov.id, {
      id: ov.id, type: ov.type, name: ov.name || (ov.type === "text" ? "文字" : "图形"),
      builtin: false, overlay: ov,
      hidden: ov.hidden, locked: ov.locked, opacity: ov.opacity,
      blend: blendModeOf(ov.blend), shadow: ov.shadow ?? 0,
    });
  }
  // Default stack: built-ins in kind order, overlays above the card
  // content but under the stroke frame.
  const defaults = [
    ...builtins.filter((b) => b.id !== "stroke").map((b) => b.id),
    ...overlays.map((o) => o.id),
    ...builtins.filter((b) => b.id === "stroke").map((b) => b.id),
  ];
  let order = defaults;
  try {
    const saved: unknown = JSON.parse(node.data.layerOrder ?? "[]");
    if (Array.isArray(saved)) {
      const known = saved.filter((id): id is string => typeof id === "string" && byId.has(id));
      const missing = defaults.filter((id) => !known.includes(id));
      if (known.length > 0) order = [...known, ...missing];
    }
  } catch {
    /* keep defaults */
  }
  return order.flatMap((id) => {
    const layer = byId.get(id);
    return layer ? [layer] : [];
  });
}

export function cardLayerOf(node: LayerNodeInput, id: string): CardLayer | null {
  return cardLayersOf(node).find((l) => l.id === id) ?? null;
}

/** z-index of a layer inside its card (1 = bottom). */
export function layerZOf(node: LayerNodeInput, id: string): number {
  const idx = cardLayersOf(node).findIndex((l) => l.id === id);
  return idx >= 0 ? idx + 1 : 1;
}

export function builtinStateOf(node: LayerNodeInput, id: string): BuiltinLayerState {
  return parseLayerState(node.data)[id] ?? {};
}


// ---- Blend modes, fonts, curved text (layer effects) ---------------
export const BLEND_MODES = [
  { key: "normal", label: "正常", css: "normal", canvas: "source-over" },
  { key: "multiply", label: "正片叠底", css: "multiply", canvas: "multiply" },
  { key: "screen", label: "滤色", css: "screen", canvas: "screen" },
  { key: "overlay", label: "叠加", css: "overlay", canvas: "overlay" },
  { key: "darken", label: "变暗", css: "darken", canvas: "darken" },
  { key: "lighten", label: "变亮", css: "lighten", canvas: "lighten" },
  { key: "soft-light", label: "柔光", css: "soft-light", canvas: "soft-light" },
  { key: "difference", label: "差值", css: "difference", canvas: "difference" },
] as const;
export function blendModeOf(raw: string | undefined): string {
  return BLEND_MODES.some((m) => m.key === raw) ? (raw as string) : "normal";
}
export function blendCss(raw: string | undefined): string {
  return BLEND_MODES.find((m) => m.key === blendModeOf(raw))?.css ?? "normal";
}
export function blendCanvas(raw: string | undefined): GlobalCompositeOperation {
  return (BLEND_MODES.find((m) => m.key === blendModeOf(raw))?.canvas ??
    "source-over") as GlobalCompositeOperation;
}

export const FONT_PRESETS = [
  { key: "sans", label: "默认黑体", family: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif' },
  { key: "serif", label: "宋体", family: '"Songti SC", "STSong", "SimSun", "Noto Serif SC", serif' },
  { key: "kai", label: "楷体", family: '"Kaiti SC", "STKaiti", "KaiTi", "Noto Serif SC", serif' },
  { key: "round", label: "圆体", family: '"Yuanti SC", "YouYuan", "PingFang SC", sans-serif' },
  { key: "mono", label: "等宽", family: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' },
] as const;
export function fontPresetOf(raw: string | undefined) {
  return FONT_PRESETS.find((f) => f.key === raw) ?? FONT_PRESETS[0];
}

/** Per-character placement along an arc for curved text export.
 *  curve -100..100 bends up (positive) or down; returns centre-relative
 *  offsets + rotation per character, widths supplied by the caller. */
export function curvedTextLayout(
  widths: number[],
  curve: number,
): { x: number; y: number; angle: number }[] {
  const total = widths.reduce((a, b) => a + b, 0);
  if (total <= 0) return widths.map(() => ({ x: 0, y: 0, angle: 0 }));
  const bend = clamp(curve, -100, 100) / 100;
  let acc = -total / 2;
  const centres = widths.map((w) => { const cx = acc + w / 2; acc += w; return cx; });
  if (Math.abs(bend) < 0.01) return centres.map((x) => ({ x, y: 0, angle: 0 }));
  const radius = total / (2 * Math.sin(Math.min(1.2, Math.abs(bend) * 1.2)));
  const sign = bend > 0 ? 1 : -1;
  return centres.map((cx) => {
    const theta = cx / radius;
    return {
      x: Math.sin(theta) * radius,
      // Positive bend arcs up (∩): ends drop below the centre.
      y: sign * (radius - Math.cos(theta) * radius),
      angle: sign * theta,
    };
  });
}
