// Pure canvas core: text/CSV/ZIP helpers, card-internal layers,
// shape styles and the cutout pixel engine. No DOM, no React —
// everything here is unit-tested in tests/ (bun test). App.tsx
// keeps the DOM wrappers (canvas rasterisation, rendering).

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Colours enter from card data (incl. imported project JSON) and
 *  land in SVG attributes, canvas fillStyle and the exported
 *  read-only HTML style attribute. Only plain hex / transparent /
 *  empty (meaning "none") survive; anything else — e.g. a crafted
 *  `red;position:fixed;inset:0` — falls back. */
export function safeColor(raw: string, fallback: string): string {
  const v = raw.trim();
  if (v === "" || v === "transparent") return v;
  return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback;
}

/** Filename base for downloads / ZIP entries: no path separators,
 *  control chars, leading/trailing dots (hidden files, Windows
 *  trailing-dot stripping) or reserved Windows device names. */
export function sanitizeFileBase(name: string, fallback: string): string {
  const cleaned = name
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 60)
    .replace(/[.-]+$/g, "");
  if (!cleaned) return fallback;
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)
    ? `${cleaned}-`
    : cleaned;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** CSV cell: RFC-4180 quoting plus spreadsheet formula-injection
 *  guard (a title starting with = + - @ must not execute when the
 *  exported清单 is opened in Excel/Sheets). */
export function csvCell(value: string): string {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function parseTags(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[\s,，、]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function parseDurationSeconds(raw: string | undefined): number {
  const m = (raw ?? "").match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

/** A card's title lives only above the card （顶部标题）; the card body
 *  and every export show content alone. Older / AI-written cards
 *  often repeat the title as the body's first line (plain, a
 *  Markdown heading, bold, or with a trailing colon / role note) —
 *  strip that one line so the title never appears twice. Anything
 *  else is returned untouched, and stored data is never rewritten:
 *  this is display/export normalisation only. */
export function stripLeadingTitle(
  text: string | undefined,
  title: string | undefined,
): string {
  const body = text ?? "";
  const t = (title ?? "").trim();
  if (!t || !body.trim()) return body;
  const lines = body.split("\n");
  const firstIdx = lines.findIndex((l) => l.trim());
  if (firstIdx < 0) return body;
  const first = (lines[firstIdx] ?? "")
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:\*\*|__)(.+)(?:\*\*|__)$/, "$1")
    .trim()
    .replace(/[:：]$/, "")
    .trim();
  const isTitleLine =
    first === t ||
    (first.startsWith(t) && /^[（(].*[）)]$/.test(first.slice(t.length).trim()));
  if (!isTitleLine) return body;
  return lines
    .slice(firstIdx + 1)
    .join("\n")
    .replace(/^\n+/, "");
}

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

/** What the export menu's 代码 group acts on. The selection is the
 *  scope (Figma/Jimeng export-selected semantics): a selected UI
 *  frame exports its own code, a selected picture card exports that
 *  picture (PNG / image-page HTML) — never some other frame's code —
 *  and only an empty selection falls back to every UI frame. */
export interface ExportTargetNode {
  id: number;
  kind: string;
  title: string;
  imageUrl: string | null;
}
export type CodeExportTarget<T extends ExportTargetNode> =
  | { mode: "selected-ui"; frames: T[] }
  | { mode: "all-ui"; frames: T[] }
  | { mode: "selected-image"; node: T }
  | { mode: "selected-lottie"; node: T }
  | { mode: "blocked"; reason: string };

export function resolveCodeExportTarget<T extends ExportTargetNode>(
  selection: T[],
  allUiFrames: T[],
): CodeExportTarget<T> {
  if (selection.length === 0) return { mode: "all-ui", frames: allUiFrames };
  const frames = selection.filter((n) => n.kind === "ui");
  if (frames.length > 0) return { mode: "selected-ui", frames };
  const only = selection.length === 1 ? selection[0] : undefined;
  if (only && only.kind === "lottie" && only.imageUrl) {
    return { mode: "selected-lottie", node: only };
  }
  if (only && only.imageUrl && only.kind !== "audio" && only.kind !== "lottie") {
    return { mode: "selected-image", node: only };
  }
  return {
    mode: "blocked",
    reason:
      selection.length === 1
        ? `已选中「${only?.title || "未命名"}」，它不是 UI 画板，代码导出不会改导其它画板；取消选中可导出全部画板`
        : `已选中 ${selection.length} 张非 UI 卡，代码导出不会改导其它画板；取消选中可导出全部画板`,
  };
}

/** Single-file HTML page for one picture card （视觉稿）: the image is
 *  embedded as a data URL so the file is self-contained offline,
 *  title shown once above it, matching the canvas top label. Only
 *  raster data URLs are embedded; anything else renders no image
 *  rather than an attacker-controlled src. */
export function buildImagePageHtml(opts: {
  title: string;
  boardName: string;
  imageDataUrl: string;
}): string {
  const title = opts.title.trim() || "未命名";
  const safeSrc = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(
    opts.imageDataUrl,
  )
    ? opts.imageDataUrl
    : "";
  return `<!doctype html>
<!--
  ${escapeHtml(title).replace(/--+/g, "-")} — 由无限画布工作台导出（选中卡图片页，可直接编辑）
  这是图片卡的视觉稿，图片已内嵌在本文件里，离线打开也在；
  改标题改 h1 标签，换图替换 img 标签的 src。
-->
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: #f2f2f7; color: #17171a;
      font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
      display: grid; place-items: start center; padding: 24px 16px 48px; }
    main { width: min(430px, 100%); }
    h1 { font-size: 20px; letter-spacing: -0.01em; margin: 0 0 4px; }
    .sub { color: #6b6b76; font-size: 13px; margin: 0 0 16px; }
    figure { margin: 0; background: #fff; border-radius: 20px; overflow: hidden;
      box-shadow: 0 16px 44px rgba(0, 0, 0, 0.14); }
    figure img { display: block; width: 100%; height: auto; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p class="sub">${escapeHtml(opts.boardName)} · 视觉稿图片页</p>
    <figure>${safeSrc ? `<img src="${safeSrc}" alt="${escapeHtml(title)}">` : ""}</figure>
  </main>
</body>
</html>
`;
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
    fill: safeColor(data.fill ?? "#2f8fc4", "#2f8fc4"),
    stroke: safeColor(data.stroke ?? "#17171a", "#17171a"),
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
export const MAX_OVERLAY_LAYERS = 12;

export function overlayDefaults(type: "text" | "shape"): Omit<OverlayLayer, "id" | "type"> {
  return type === "text"
    ? {
        name: "文字",
        x: 0.5, y: 0.85, w: 0.86, h: 0.14,
        text: "输入文字", size: 0.09, color: "#ffffff", bold: true,
        align: "center", bg: "#000000", textStroke: true,
        shapeType: "rect", fill: "#f96302", strokeColor: "#17171a",
        strokeWidth: 2, opacity: 1, hidden: false, locked: false,
        blend: "normal", shadow: 0, shadowColor: "#000000",
        strokeTextColor: "", strokeTextWidth: 0, font: "sans", curve: 0,
      }
    : {
        name: "图形",
        x: 0.5, y: 0.5, w: 0.45, h: 0.3,
        text: "", size: 0.09, color: "#ffffff", bold: true,
        align: "center", bg: "", textStroke: false,
        shapeType: "rect", fill: "#f96302", strokeColor: "#17171a",
        strokeWidth: 2, opacity: 1, hidden: false, locked: false,
        blend: "normal", shadow: 0, shadowColor: "#000000",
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

export function parseOverlayLayers(data: Record<string, string>): OverlayLayer[] {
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
        shadowColor: safeColor(str(r.shadowColor, "#000000"), "#000000") || "#000000",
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

// ---- Multi-angle generation ----------------------------------------
export const ANGLE_DEFS = [
  { key: "front", label: "正面", slot: "slotFront", instruction: "front view, facing the camera straight on, full body, character turnaround sheet style, plain clean background" },
  { key: "side", label: "侧面", slot: "slotSide", instruction: "side profile view, facing left, full body, character turnaround sheet style, plain clean background" },
  { key: "back", label: "背面", slot: "slotBack", instruction: "back view, seen from behind, full body, character turnaround sheet style, plain clean background" },
  { key: "top", label: "俯视", slot: "", instruction: "top-down high angle view looking down at the character, full body, plain clean background" },
  { key: "expressions", label: "表情集", slot: "slotExpressions", instruction: "expression sheet, same character head in a 3x3 grid with nine different expressions, plain clean background" },
] as const;

// ---- Batch rename / tags -------------------------------------------
/** "前缀 01" style titles, or find/replace when find is given. */
export function batchRenameTitles(
  titles: string[],
  opts: { prefix: string; start: number; find: string; replace: string },
): string[] {
  const find = opts.find;
  return titles.map((title, i) => {
    if (find) return title.split(find).join(opts.replace).slice(0, 80) || title;
    const n = String(Math.max(0, Math.floor(opts.start)) + i).padStart(2, "0");
    return `${opts.prefix.trim()} ${n}`.trim().slice(0, 80) || title;
  });
}
export function batchTags(existing: string[], add: string[], remove: string[]): string[] {
  const drop = new Set(remove);
  const out: string[] = [];
  for (const t of [...existing, ...add]) {
    const tag = t.trim().slice(0, 24);
    if (tag && !drop.has(tag) && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 12);
}

// ---- Command palette filtering --------------------------------------
export function commandMatches(query: string, label: string, keywords: string): boolean {
  const q = query.trim().toLowerCase().replace(/^>/, "").trim();
  if (!q) return true;
  const hay = `${label} ${keywords}`.toLowerCase();
  return q.split(/\s+/).every((part) => hay.includes(part));
}

// ---- Contrast (WCAG relative luminance) -----------------------------
export function contrastRatio(fg: string, bg: string): number {
  const lum = (hex: string) => {
    const m = hex.replace("#", "");
    const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
    const chan = (i: number) => {
      const v = parseInt(full.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * chan(0) + 0.7152 * chan(2) + 0.0722 * chan(4);
  };
  const a = lum(fg); const b = lum(bg);
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

// Minimal store-only ZIP writer (no compression: card images are
// already PNG/JPEG/WebP, text entries are small). Keeps the export
// dependency-free and works in older WebViews.
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = (CRC_TABLE[(crc ^ (data[i] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function makeZipBlob(entries: ZipEntry[]): Blob {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime =
    (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate =
    ((Math.max(1980, now.getFullYear()) - 1980) << 9) |
    ((now.getMonth() + 1) << 5) |
    now.getDate();
  const chunks: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 filenames
    local.setUint16(8, 0, true); // store
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, entry.data.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, entry.data);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, 0, true);
    dir.setUint16(12, dosTime, true);
    dir.setUint16(14, dosDate, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, entry.data.length, true);
    dir.setUint32(24, entry.data.length, true);
    dir.setUint16(28, nameBytes.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), nameBytes);

    offset += 30 + nameBytes.length + entry.data.length;
  }
  const centralSize = central.reduce(
    (sum, part) => sum + (part as Uint8Array).length,
    0,
  );
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
    type: "application/zip",
  });
}

export interface CutoutOptions {
  /** Colour distance treated as backdrop; -1 = auto from border spread. */
  tolerance: number;
  /** Alpha blur in px, 0..3. */
  feather: number;
  /** Alpha erosion in px （收边去白圈）, 0..4. */
  shrink: number;
  /** Halo colour removal strength, 0..1. Also drives how pale /
   *  desaturated a pixel may be and still count as sticker outline. */
  decontaminate: number;
  /** Peel the white sticker outline （贴纸描边） and its grey shadow
   *  ring: bright low-saturation pixels connected to the background
   *  are removed with it, enclosed whites stay. */
  stripOutline: boolean;
}

export interface CutoutResult {
  width: number;
  height: number;
  /** Decontaminated RGBA; the alpha channel is ignored, use `alpha`. */
  rgba: Uint8ClampedArray;
  /** Final alpha per pixel, 0..1. */
  alpha: Float32Array;
  /** Estimated backdrop colour. */
  bg: [number, number, number];
  /** Source already carried a transparent background. */
  alreadyTransparent: boolean;
  /** Share of pixels that stay mostly opaque, 0..1. */
  coverage: number;
  suggestedTolerance: number;
  toleranceUsed: number;
}

export const CUTOUT_DEFAULTS: CutoutOptions = {
  tolerance: -1,
  feather: 1,
  shrink: 2,
  decontaminate: 1,
  stripOutline: true,
};

function medianOf(values: number[]): number {
  if (values.length === 0) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 255;
}

/** Perceptual-ish colour distance (redmean / 3, so a grey step of
 *  36 reads as ~36, matching the old tolerance slider's scale). */
function colorDistance(
  r: number,
  g: number,
  b: number,
  tr: number,
  tg: number,
  tb: number,
): number {
  const rm = (r + tr) / 2;
  const dr = r - tr;
  const dg = g - tg;
  const db = b - tb;
  return (
    Math.sqrt(
      (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db,
    ) / 3
  );
}

function erodeAlpha(
  alpha: Float32Array,
  w: number,
  h: number,
  radius: number,
): Float32Array {
  const tmp = new Float32Array(alpha.length);
  const out = new Float32Array(alpha.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let dx = -radius; dx <= radius; dx++) {
        const xx = clamp(x + dx, 0, w - 1);
        const v = alpha[row + xx] ?? 0;
        if (v < m) m = v;
      }
      tmp[row + x] = m;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = clamp(y + dy, 0, h - 1);
        const v = tmp[yy * w + x] ?? 0;
        if (v < m) m = v;
      }
      out[y * w + x] = m;
    }
  }
  return out;
}

function blurAlphaOnce(
  alpha: Float32Array,
  w: number,
  h: number,
): Float32Array {
  const tmp = new Float32Array(alpha.length);
  const out = new Float32Array(alpha.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const l = alpha[row + Math.max(0, x - 1)] ?? 0;
      const c = alpha[row + x] ?? 0;
      const r = alpha[row + Math.min(w - 1, x + 1)] ?? 0;
      tmp[row + x] = (l + 2 * c + r) / 4;
    }
  }
  for (let y = 0; y < h; y++) {
    const up = Math.max(0, y - 1) * w;
    const row = y * w;
    const down = Math.min(h - 1, y + 1) * w;
    for (let x = 0; x < w; x++) {
      out[row + x] =
        ((tmp[up + x] ?? 0) + 2 * (tmp[row + x] ?? 0) + (tmp[down + x] ?? 0)) /
        4;
    }
  }
  return out;
}

/** Shrink （收边） then feather （羽化） the alpha edge. Fractional
 *  values blend between integer steps so sliders move smoothly. */
function refineAlphaEdge(
  alpha: Float32Array,
  w: number,
  h: number,
  shrink: number,
  feather: number,
): Float32Array {
  let current = alpha;
  if (shrink > 0.01) {
    const whole = Math.floor(shrink);
    const frac = shrink - whole;
    const base = whole > 0 ? erodeAlpha(current, w, h, whole) : current;
    if (frac > 0.01) {
      const more = erodeAlpha(current, w, h, whole + 1);
      const blended = new Float32Array(current.length);
      for (let i = 0; i < blended.length; i++) {
        blended[i] = (base[i] ?? 0) * (1 - frac) + (more[i] ?? 0) * frac;
      }
      current = blended;
    } else {
      current = base;
    }
  }
  if (feather > 0.01) {
    const steps = feather * 2;
    const whole = Math.floor(steps);
    const frac = steps - whole;
    for (let i = 0; i < whole; i++) current = blurAlphaOnce(current, w, h);
    if (frac > 0.01) {
      const blurred = blurAlphaOnce(current, w, h);
      const blended = new Float32Array(current.length);
      for (let i = 0; i < blended.length; i++) {
        blended[i] = (current[i] ?? 0) * (1 - frac) + (blurred[i] ?? 0) * frac;
      }
      current = blended;
    }
  }
  return current;
}

/** Remove dust-sized opaque islands (background noise) while keeping
 *  the subject and any real detached parts (sparkles, props). */
function removeSpeckles(
  alpha: Float32Array,
  w: number,
  h: number,
): void {
  const n = w * h;
  const threshold = Math.max(24, Math.floor(n * 0.00004));
  const labels = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const stack = new Int32Array(n);
  for (let start = 0; start < n; start++) {
    if ((alpha[start] ?? 0) <= 0.5 || labels[start] !== -1) continue;
    const label = sizes.length;
    let size = 0;
    let sp = 0;
    stack[sp++] = start;
    labels[start] = label;
    while (sp > 0) {
      const idx = stack[--sp] ?? 0;
      size++;
      const x = idx % w;
      const y = Math.floor(idx / w);
      const neighbours = [
        x > 0 ? idx - 1 : -1,
        x < w - 1 ? idx + 1 : -1,
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1,
      ];
      for (const nb of neighbours) {
        if (nb < 0 || labels[nb] !== -1) continue;
        if ((alpha[nb] ?? 0) <= 0.5) continue;
        labels[nb] = label;
        stack[sp++] = nb;
      }
    }
    sizes.push(size);
  }
  if (sizes.length <= 1) return;
  let largest = 0;
  for (let i = 1; i < sizes.length; i++) {
    if ((sizes[i] ?? 0) > (sizes[largest] ?? 0)) largest = i;
  }
  for (let i = 0; i < n; i++) {
    const label = labels[i] ?? -1;
    if (label >= 0 && label !== largest && (sizes[label] ?? 0) < threshold) {
      alpha[i] = 0;
    }
  }
}

/** Peel the white sticker outline + grey shadow ring off the
 *  subject. Floods from every background pixel (alpha < 0.05)
 *  through bright, low-saturation pixels — white outline, pale
 *  anti-alias fringe, grey shadow — and zeroes them. Saturated
 *  subject colours stop the flood, and enclosed whites (eye
 *  whites, tears, cream dots) are never reached. Strength widens
 *  the brightness / saturation window. Safety net: if the peel
 *  would eat more than 35% of the opaque pixels the subject
 *  itself is probably white/grey, so the peel is reverted. */
function peelStickerOutline(
  alpha: Float32Array,
  src: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number,
): void {
  const n = w * h;
  const minBright = 235 - 85 * clamp(strength, 0, 1);
  const maxSat = 12 + 30 * clamp(strength, 0, 1);
  const outlineLike = (idx: number): boolean => {
    const p = idx * 4;
    const r = src[p] ?? 0;
    const g = src[p + 1] ?? 0;
    const b = src[p + 2] ?? 0;
    const mn = Math.min(r, g, b);
    return mn >= minBright && Math.max(r, g, b) - mn <= maxSat;
  };
  let opaque = 0;
  for (let i = 0; i < n; i++) if ((alpha[i] ?? 0) >= 0.05) opaque++;
  if (opaque === 0) return;
  const backup = new Float32Array(alpha);
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if ((alpha[i] ?? 0) < 0.05) {
      seen[i] = 1;
      queue[tail++] = i;
    }
  }
  let peeled = 0;
  while (head < tail) {
    const idx = queue[head++] ?? 0;
    const x = idx % w;
    const y = Math.floor(idx / w);
    const neighbours = [
      x > 0 ? idx - 1 : -1,
      x < w - 1 ? idx + 1 : -1,
      y > 0 ? idx - w : -1,
      y < h - 1 ? idx + w : -1,
    ];
    for (const nb of neighbours) {
      if (nb < 0 || seen[nb]) continue;
      if ((alpha[nb] ?? 0) < 0.05 || outlineLike(nb)) {
        seen[nb] = 1;
        queue[tail++] = nb;
        if ((alpha[nb] ?? 0) >= 0.05) {
          alpha[nb] = 0;
          peeled++;
        }
      }
    }
  }
  if (peeled > opaque * 0.35) alpha.set(backup);
}

export function cutoutFromPixels(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  opts: CutoutOptions,
): CutoutResult {
  const n = w * h;
  const rgba = new Uint8ClampedArray(n * 4);
  const alpha = new Float32Array(n).fill(1);
  rgba.set(src.subarray(0, n * 4));

  // Backdrop colour from the border (median, so a subject touching
  // one edge cannot skew it) plus its spread for the auto tolerance.
  const step = Math.max(1, Math.floor((w + h) / 500));
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];
  const sampleBorder = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if ((src[i + 3] ?? 255) < 200) return;
    borderR.push(src[i] ?? 255);
    borderG.push(src[i + 1] ?? 255);
    borderB.push(src[i + 2] ?? 255);
  };
  for (let x = 0; x < w; x += step) {
    sampleBorder(x, 0);
    sampleBorder(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    sampleBorder(0, y);
    sampleBorder(w - 1, y);
  }
  const bg: [number, number, number] = [
    medianOf(borderR),
    medianOf(borderG),
    medianOf(borderB),
  ];
  const borderDist: number[] = [];
  for (let i = 0; i < borderR.length; i++) {
    borderDist.push(
      colorDistance(borderR[i] ?? 255, borderG[i] ?? 255, borderB[i] ?? 255, bg[0], bg[1], bg[2]),
    );
  }
  borderDist.sort((a, b) => a - b);
  const spread =
    borderDist[Math.floor(borderDist.length * 0.9)] ?? 0;
  const suggestedTolerance = clamp(Math.round(16 + spread * 1.6), 18, 70);
  const toleranceUsed =
    opts.tolerance > 0 ? opts.tolerance : suggestedTolerance;

  let transparentCount = 0;
  for (let i = 3; i < src.length; i += 16) {
    if ((src[i] ?? 255) < 250) transparentCount++;
  }
  const alreadyTransparent = transparentCount / Math.max(1, n / 4) > 0.02;

  if (alreadyTransparent) {
    for (let i = 0; i < n; i++) alpha[i] = (src[i * 4 + 3] ?? 255) / 255;
  } else {
    const dist = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      dist[i] = colorDistance(
        src[p] ?? 0,
        src[p + 1] ?? 0,
        src[p + 2] ?? 0,
        bg[0],
        bg[1],
        bg[2],
      );
    }
    const tolLo = toleranceUsed * 0.45;
    const tolHi = toleranceUsed * 1.6;
    // 0 = solid subject, 1 = uncertain band, 2 = backdrop.
    const state = new Uint8Array(n);
    const visited = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0;
    let tail = 0;
    const enqueue = (idx: number) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    };
    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + w - 1);
    }
    while (head < tail) {
      const idx = queue[head++] ?? 0;
      const d = dist[idx] ?? 0;
      if (d >= tolHi) continue; // solid subject: flood stops here
      state[idx] = d <= tolLo ? 2 : 1;
      const x = idx % w;
      const y = Math.floor(idx / w);
      if (x > 0) enqueue(idx - 1);
      if (x < w - 1) enqueue(idx + 1);
      if (y > 0) enqueue(idx - w);
      if (y < h - 1) enqueue(idx + w);
    }
    // Propagate nearest solid-subject colour (F) and nearest
    // backdrop colour (B) into the uncertain band, breadth-first.
    const propagate = (fromState: number): Uint8ClampedArray => {
      const colors = new Uint8ClampedArray(n * 3);
      const seen = new Uint8Array(n);
      let qHead = 0;
      let qTail = 0;
      const q = new Int32Array(n);
      const seed = (idx: number, source: number) => {
        if (seen[idx]) return;
        seen[idx] = 1;
        colors[idx * 3] = src[source * 4] ?? 0;
        colors[idx * 3 + 1] = src[source * 4 + 1] ?? 0;
        colors[idx * 3 + 2] = src[source * 4 + 2] ?? 0;
        q[qTail++] = idx;
      };
      for (let idx = 0; idx < n; idx++) {
        if (state[idx] !== 1) continue;
        const x = idx % w;
        const y = Math.floor(idx / w);
        const neighbours = [
          x > 0 ? idx - 1 : -1,
          x < w - 1 ? idx + 1 : -1,
          y > 0 ? idx - w : -1,
          y < h - 1 ? idx + w : -1,
        ];
        for (const nb of neighbours) {
          if (nb >= 0 && state[nb] === fromState) {
            seed(idx, nb);
            break;
          }
        }
      }
      while (qHead < qTail) {
        const idx = q[qHead++] ?? 0;
        const x = idx % w;
        const y = Math.floor(idx / w);
        const neighbours = [
          x > 0 ? idx - 1 : -1,
          x < w - 1 ? idx + 1 : -1,
          y > 0 ? idx - w : -1,
          y < h - 1 ? idx + w : -1,
        ];
        for (const nb of neighbours) {
          if (nb >= 0 && state[nb] === 1 && !seen[nb]) seed(nb, idx);
        }
      }
      return colors;
    };
    const fgColors = propagate(0);
    const bgColors = propagate(2);
    for (let idx = 0; idx < n; idx++) {
      const s = state[idx] ?? 0;
      if (s === 2) {
        alpha[idx] = 0;
      } else if (s === 0) {
        alpha[idx] = 1;
      } else {
        const p = idx * 4;
        const c3 = idx * 3;
        const br = bgColors[c3] ?? bg[0];
        const bgc = bgColors[c3 + 1] ?? bg[1];
        const bb = bgColors[c3 + 2] ?? bg[2];
        const fr = (fgColors[c3] ?? 0) - br;
        const fg = (fgColors[c3 + 1] ?? 0) - bgc;
        const fb = (fgColors[c3 + 2] ?? 0) - bb;
        const denom = fr * fr + fg * fg + fb * fb;
        if (denom < 100) {
          // Subject colour nearly equals backdrop: fall back to a
          // distance ramp across the band.
          alpha[idx] = clamp(
            ((dist[idx] ?? 0) - tolLo) / Math.max(1, tolHi - tolLo),
            0,
            1,
          );
        } else {
          const dot =
            ((src[p] ?? 0) - br) * fr +
            ((src[p + 1] ?? 0) - bgc) * fg +
            ((src[p + 2] ?? 0) - bb) * fb;
          alpha[idx] = clamp(dot / denom, 0, 1);
        }
      }
    }
  }

  if (opts.stripOutline) {
    peelStickerOutline(alpha, src, w, h, opts.decontaminate);
  }
  removeSpeckles(alpha, w, h);
  const refined = refineAlphaEdge(alpha, w, h, opts.shrink, opts.feather);
  alpha.set(refined);

  // Colour decontamination: un-blend the backdrop out of
  // semi-transparent edge pixels so no white halo remains.
  if (opts.decontaminate > 0.01) {
    const strength = clamp(opts.decontaminate, 0, 1);
    for (let idx = 0; idx < n; idx++) {
      const a = alpha[idx] ?? 0;
      const p = idx * 4;
      if (a <= 0.001) {
        rgba[p] = 0;
        rgba[p + 1] = 0;
        rgba[p + 2] = 0;
      } else if (a < 0.999) {
        const blend = strength * clamp(a * 3, 0, 1);
        for (let c = 0; c < 3; c++) {
          const observed = src[p + c] ?? 0;
          const unblended = (observed - (1 - a) * (bg[c] ?? 255)) / a;
          rgba[p + c] = clamp(
            Math.round(observed * (1 - blend) + unblended * blend),
            0,
            255,
          );
        }
      }
    }
  }

  let opaque = 0;
  for (let i = 0; i < n; i++) if ((alpha[i] ?? 0) > 0.5) opaque++;
  return {
    width: w,
    height: h,
    rgba,
    alpha,
    bg,
    alreadyTransparent,
    coverage: opaque / n,
    suggestedTolerance,
    toleranceUsed,
  };
}

/* ---- Shipwright round: reliability / search index / observability ----
   Pure logic for offline queueing, retry policy, crash-draft expiry,
   an in-memory search index and the local error/slow-op log. App.tsx
   owns storage + network; everything decision-shaped lives here so
   tests/reliability.test.ts can pin it down. */

/** Actions safe to replay after a network drop: idempotent-ish edits
 *  of existing cards/edges. Creates/generation/uploads are excluded —
 *  they return new ids or carry megabytes and need a live round-trip. */
export const OFFLINE_REPLAYABLE = [
  "updateNode",
  "batchUpdateNodes",
  "deleteNode",
  "deleteNodes",
  "createEdge",
  "deleteEdge",
  "updateEdgeLabel",
] as const;
export type OfflineAction = (typeof OFFLINE_REPLAYABLE)[number];

export interface OfflineQueueEntry {
  id: string;
  action: OfflineAction;
  args: Record<string, unknown>;
  queuedAt: number;
  label: string;
}

export const OFFLINE_QUEUE_CAP = 200;

/** Enqueue with coalescing: repeated edits of the same card collapse
 *  into the newest payload (position drags / typing bursts offline
 *  must not replay hundreds of stale writes), deletes dedupe. */
export function enqueueOffline(
  queue: OfflineQueueEntry[],
  entry: OfflineQueueEntry,
): OfflineQueueEntry[] {
  let next = queue;
  if (entry.action === "updateNode") {
    const id = entry.args.id;
    const prev = next.find(
      (e) => e.action === "updateNode" && e.args.id === id,
    );
    next = next.filter(
      (e) => !(e.action === "updateNode" && e.args.id === id),
    );
    if (prev) {
      // Merge, don't replace: a drag (x/y only) after a text edit
      // (data/title) must keep both halves of the offline work.
      entry = {
        ...entry,
        args: { ...prev.args, ...entry.args },
        queuedAt: prev.queuedAt,
      };
    }
  } else if (entry.action === "batchUpdateNodes") {
    // A newer batch supersedes older batches touching the same cards.
    const ids = new Set(
      ((entry.args.updates as { id?: number }[] | undefined) ?? []).map(
        (u) => u.id,
      ),
    );
    const keptUpdates: Record<string, unknown>[] = [];
    next = next.filter((e) => {
      if (e.action !== "batchUpdateNodes") return true;
      const old = ((e.args.updates as Record<string, unknown>[] | undefined) ?? []);
      for (const u of old) {
        if (!ids.has(u.id as number)) keptUpdates.push(u);
      }
      return false;
    });
    if (keptUpdates.length > 0) {
      entry = {
        ...entry,
        args: {
          ...entry.args,
          updates: [
            ...keptUpdates,
            ...((entry.args.updates as Record<string, unknown>[] | undefined) ?? []),
          ],
        },
      };
    }
  } else if (entry.action === "deleteNode" || entry.action === "deleteEdge") {
    next = next.filter(
      (e) => !(e.action === entry.action && e.args.id === entry.args.id),
    );
  } else if (entry.action === "updateEdgeLabel") {
    next = next.filter(
      (e) => !(e.action === "updateEdgeLabel" && e.args.id === entry.args.id),
    );
  }
  next = [...next, entry];
  // Cap: drop oldest first — the newest edits matter most, and a
  // runaway queue must not blow the localStorage quota.
  return next.length > OFFLINE_QUEUE_CAP
    ? next.slice(next.length - OFFLINE_QUEUE_CAP)
    : next;
}

/** Parse a persisted queue; anything malformed is dropped, never
 *  replayed blind (a crafted localStorage entry must not become a
 *  server call with arbitrary action/args). */
export function parseOfflineQueue(raw: string | null): OfflineQueueEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: OfflineQueueEntry[] = [];
    for (const item of parsed.slice(0, OFFLINE_QUEUE_CAP)) {
      if (!item || typeof item !== "object") continue;
      const e = item as Partial<OfflineQueueEntry>;
      if (
        typeof e.id !== "string" ||
        typeof e.action !== "string" ||
        !(OFFLINE_REPLAYABLE as readonly string[]).includes(e.action) ||
        !e.args ||
        typeof e.args !== "object" ||
        Array.isArray(e.args)
      ) {
        continue;
      }
      out.push({
        id: e.id.slice(0, 64),
        action: e.action as OfflineAction,
        args: e.args as Record<string, unknown>,
        queuedAt: typeof e.queuedAt === "number" ? e.queuedAt : 0,
        label: typeof e.label === "string" ? e.label.slice(0, 60) : "离线编辑",
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Exponential backoff with a ceiling: 0.6s, 1.5s, 3.5s, then stop. */
export function retryDelayMs(attempt: number): number {
  return [600, 1500, 3500][attempt] ?? 3500;
}
export const MAX_AUTO_RETRIES = 2;

/** Only transient failures auto-retry. Validation / lock / rate-limit
 *  / conflict errors would fail identically on retry — surface them. */
export function isRetryableFailure(message: string, online: boolean): boolean {
  if (!online) return false;
  const m = message.toLowerCase();
  if (
    /锁定|太频繁|上限|冲突|已在其他|不存在|不合法|太大了|格式|先在|请等/.test(
      message,
    )
  ) {
    return false;
  }
  return /network|fetch|timeout|timed out|连接|网络|超时|503|502|504|econn|socket|aborted/.test(
    m,
  ) || m === "";
}

/** Crash-recovery draft: unsaved inspector text persisted locally.
 *  Fresh for 7 days; older drafts are stale enough to discard. */
export function isDraftFresh(savedAt: number, now: number): boolean {
  return savedAt > 0 && now - savedAt < 7 * 24 * 3600_000 && savedAt <= now + 60_000;
}

/* Search index: normalised per-card text built once per board change
   (useMemo), so each keystroke is a scan over pre-lowercased strings
   instead of re-joining every field of every card. Ranking keeps the
   old order: title prefix > title > tags > kind > fields. */
export interface SearchIndexEntry {
  id: number;
  title: string;
  tags: string;
  kindLabel: string;
  fields: string;
  snippetSource: string;
}
export function buildSearchIndex(
  items: {
    id: number;
    title: string;
    tags: string;
    kindLabel: string;
    fieldValues: string[];
  }[],
): SearchIndexEntry[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title.toLowerCase(),
    tags: item.tags.toLowerCase(),
    kindLabel: item.kindLabel.toLowerCase(),
    fields: item.fieldValues.join("\n").toLowerCase(),
    snippetSource: item.fieldValues.find((v) => v.trim()) ?? "",
  }));
}
/** Space-separated search terms, lowercased and capped so a pasted
 *  paragraph can't turn one keystroke into hundreds of scans. */
export function splitSearchTerms(rawQuery: string): string[] {
  return rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
}
/** Search syntax on top of space-separated AND terms:
 *  `#定稿` matches only the tags field, `-森林` excludes any card
 *  containing the term, and `"小鹿 lumi"` is one exact phrase (spaces
 *  inside the quotes do not split; `-"小鹿 lumi"` excludes the whole
 *  phrase, Chinese curly quotes “…” work too). Lone `#` / `-` tokens
 *  and empty quotes are ignored; an unclosed quote degrades to plain
 *  terms with the quote dropped, so search never breaks mid-typing.
 *  This is the one parser shared by global search (Ctrl+K) and the
 *  asset-list search. */
export interface ParsedSearchQuery {
  include: string[];
  tags: string[];
  exclude: string[];
}
export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const parsed: ParsedSearchQuery = { include: [], tags: [], exclude: [] };
  const s = rawQuery.toLowerCase();
  const push = (prefix: string, term: string) => {
    const clean = term.replace(/\s+/g, " ").trim();
    if (!clean) return;
    if (prefix === "#") parsed.tags.push(clean);
    else if (prefix === "-") parsed.exclude.push(clean);
    else parsed.include.push(clean);
  };
  let i = 0;
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i] ?? "")) i++;
    if (i >= s.length) break;
    let prefix = "";
    if ((s[i] === "#" || s[i] === "-") && i + 1 < s.length && !/\s/.test(s[i + 1] ?? "")) {
      prefix = s[i] ?? "";
      i++;
    }
    const open = s[i] ?? "";
    if (open === '"' || open === "“") {
      const close = open === '"' ? '"' : "”";
      const end = s.indexOf(close, i + 1);
      if (end >= 0) {
        push(prefix, s.slice(i + 1, end));
        i = end + 1;
        continue;
      }
      // Unclosed quote: drop it and read the rest as plain terms
      // (the prefix, if any, applies to the first of them).
      const rest = s.slice(i + 1).replace(/["“”]/g, " ");
      const terms = rest.split(/\s+/).filter(Boolean);
      terms.forEach((term, idx) => push(idx === 0 ? prefix : "", term));
      break;
    }
    let j = i;
    while (j < s.length && !/\s/.test(s[j] ?? "")) j++;
    // Stray quote characters inside a plain token are dropped; a lone
    // `#` / `-` (no term attached) is ignored, as before.
    const token = s.slice(i, j).replace(/["“”]/g, "");
    if (token !== "#" && token !== "-") push(prefix, token);
    i = j;
  }
  // Cap total terms so a pasted paragraph can't turn one keystroke
  // into hundreds of scans (same cap as splitSearchTerms).
  let budget = 8;
  for (const bucket of [parsed.include, parsed.tags, parsed.exclude]) {
    bucket.splice(Math.max(0, budget));
    budget -= bucket.length;
  }
  return parsed;
}

/** Multi-keyword AND match: every include term must appear in the
 *  haystack, no excluded term may, and `#tag` terms must appear in
 *  `tagsText` (the item's tags field) when the caller provides it —
 *  pass "" for items with no tags (projects) so `#tag` never matches
 *  them. Without `tagsText`, `#tag` falls back to the haystack.
 *  An empty query matches everything (callers gate on that). */
export function matchesAllTerms(
  haystack: string,
  rawQuery: string,
  tagsText?: string,
): boolean {
  const { include, tags, exclude } = parseSearchQuery(rawQuery);
  if (include.length + tags.length + exclude.length === 0) return true;
  const text = haystack.toLowerCase();
  const tagText = (tagsText ?? haystack).toLowerCase();
  return (
    include.every((term) => text.includes(term)) &&
    tags.every((term) => tagText.includes(term)) &&
    exclude.every((term) => !text.includes(term))
  );
}
export function searchIndexQuery(
  index: SearchIndexEntry[],
  rawQuery: string,
  limit = 12,
): { id: number; score: number; snippet: string }[] {
  const { include: terms, tags, exclude } = parseSearchQuery(rawQuery);
  if (terms.length + tags.length + exclude.length === 0) return [];
  const hits: { id: number; score: number; snippet: string }[] = [];
  for (const entry of index) {
    // `#tag` terms must hit the tags field itself, not just any text;
    // `-term` drops the card if the term appears anywhere on it.
    if (!tags.every((term) => entry.tags.includes(term))) continue;
    if (
      exclude.some(
        (term) =>
          entry.title.includes(term) ||
          entry.tags.includes(term) ||
          entry.kindLabel.includes(term) ||
          entry.fields.includes(term),
      )
    )
      continue;
    // Every term must hit somewhere; score sums each term's best tier
    // (title prefix 0 < title 1 < tags 2 < kind 3 < fields 4), so a
    // card matching all terms in its title still ranks first.
    let score = tags.length * 2;
    let matched = true;
    let fieldHit = false;
    for (const term of terms) {
      if (entry.title.includes(term))
        score += entry.title.startsWith(term) ? 0 : 1;
      else if (entry.tags.includes(term)) score += 2;
      else if (entry.kindLabel.includes(term)) score += 3;
      else if (entry.fields.includes(term)) {
        score += 4;
        fieldHit = true;
      } else {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    const snippet = fieldHit
      ? entry.snippetSource.replace(/\s+/g, " ").slice(0, 60)
      : "";
    hits.push({ id: entry.id, score, snippet });
  }
  return hits.sort((a, b) => a.score - b.score).slice(0, limit);
}

/* Local observability: bounded error / slow-operation log kept on
   device and shown in the 数据与安全 panel. No PII, no card content —
   action name, short message, duration, time. */
export interface OpsLogEntry {
  kind: "error" | "slow" | "offline" | "conflict";
  action: string;
  message: string;
  durationMs: number;
  at: number;
}
export const OPS_LOG_CAP = 100;
export const SLOW_OP_MS = 4000;
/** Log desensitization: ops/activity logs keep action + short
 *  message only. Emails, bearer/token-like strings, data URLs and
 *  long opaque ids are masked before anything is stored or sent.
 *  Mirrored in server/src/core.ts (separate bundles, same rules,
 *  both unit-tested). */
export function redactLogText(text: string): string {
  return text
    .replace(/data:[^\s"']+/gi, "data:[已脱敏]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[邮箱已脱敏]")
    .replace(/\b(bearer|token|api[_-]?key|secret|password)\b\s*[:=]?\s*\S+/gi, "$1 [已脱敏]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[长串已脱敏]")
    .replace(/\s+/g, " ")
    .trim();
}
export function appendOpsLog(
  log: OpsLogEntry[],
  entry: OpsLogEntry,
): OpsLogEntry[] {
  const clean: OpsLogEntry = {
    kind: entry.kind,
    action: entry.action.slice(0, 40),
    message: redactLogText(entry.message).slice(0, 160),
    durationMs: Math.max(0, Math.round(entry.durationMs)),
    at: entry.at,
  };
  const next = [...log, clean];
  return next.length > OPS_LOG_CAP ? next.slice(next.length - OPS_LOG_CAP) : next;
}
export function parseOpsLog(raw: string | null): OpsLogEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is OpsLogEntry =>
          !!e &&
          typeof e === "object" &&
          typeof (e as OpsLogEntry).action === "string" &&
          typeof (e as OpsLogEntry).at === "number",
      )
      .slice(-OPS_LOG_CAP);
  } catch {
    return [];
  }
}
export function summarizeOps(log: OpsLogEntry[]): {
  errors: number;
  slow: number;
  offline: number;
  conflicts: number;
  slowestMs: number;
} {
  return {
    errors: log.filter((e) => e.kind === "error").length,
    slow: log.filter((e) => e.kind === "slow").length,
    offline: log.filter((e) => e.kind === "offline").length,
    conflicts: log.filter((e) => e.kind === "conflict").length,
    slowestMs: log.reduce((m, e) => Math.max(m, e.durationMs), 0),
  };
}

/* ---- Big-factory round: align / distribute / snap / queue / diff /
   duplicate merge / performance (pure logic, unit-tested) ---- */

export type AlignMode =
  | "left" | "center-x" | "right"
  | "top" | "middle-y" | "bottom"
  | "distribute-x" | "distribute-y"
  | "row-gap" | "column-gap";

export interface AlignCard { id: number; x: number; y: number; w: number; h: number }

/** Figma-style alignment for a multi-selection. Distribute keeps the
 *  outer span and equalises gaps (needs 3+); row/column-gap packs the
 *  cards in reading order with a fixed gap and aligns the cross axis. */
export function alignCards(
  cards: AlignCard[],
  mode: AlignMode,
  gap = 24,
): { id: number; x: number; y: number }[] {
  if (cards.length < 2) return cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
  const minX = Math.min(...cards.map((c) => c.x));
  const maxX = Math.max(...cards.map((c) => c.x + c.w));
  const minY = Math.min(...cards.map((c) => c.y));
  const maxY = Math.max(...cards.map((c) => c.y + c.h));
  const round = (n: number) => Math.round(n);
  switch (mode) {
    case "left": return cards.map((c) => ({ id: c.id, x: round(minX), y: round(c.y) }));
    case "right": return cards.map((c) => ({ id: c.id, x: round(maxX - c.w), y: round(c.y) }));
    case "center-x": return cards.map((c) => ({ id: c.id, x: round((minX + maxX) / 2 - c.w / 2), y: round(c.y) }));
    case "top": return cards.map((c) => ({ id: c.id, x: round(c.x), y: round(minY) }));
    case "bottom": return cards.map((c) => ({ id: c.id, x: round(c.x), y: round(maxY - c.h) }));
    case "middle-y": return cards.map((c) => ({ id: c.id, x: round(c.x), y: round((minY + maxY) / 2 - c.h / 2) }));
    case "distribute-x": {
      if (cards.length < 3) return cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
      const sorted = [...cards].sort((a, b) => a.x - b.x || a.y - b.y);
      const totalW = sorted.reduce((s, c) => s + c.w, 0);
      const g = (maxX - minX - totalW) / (sorted.length - 1);
      let x = minX;
      return sorted.map((c) => { const u = { id: c.id, x: round(x), y: round(c.y) }; x += c.w + g; return u; });
    }
    case "distribute-y": {
      if (cards.length < 3) return cards.map((c) => ({ id: c.id, x: c.x, y: c.y }));
      const sorted = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
      const totalH = sorted.reduce((s, c) => s + c.h, 0);
      const g = (maxY - minY - totalH) / (sorted.length - 1);
      let y = minY;
      return sorted.map((c) => { const u = { id: c.id, x: round(c.x), y: round(y) }; y += c.h + g; return u; });
    }
    case "row-gap": {
      const sorted = [...cards].sort((a, b) => a.x - b.x || a.y - b.y);
      let x = minX;
      return sorted.map((c) => { const u = { id: c.id, x: round(x), y: round(minY) }; x += c.w + gap; return u; });
    }
    case "column-gap": {
      const sorted = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
      let y = minY;
      return sorted.map((c) => { const u = { id: c.id, x: round(minX), y: round(y) }; y += c.h + gap; return u; });
    }
  }
}

/** Edge auto-scroll speed (px/frame at 60fps): quadratic ease-in as the
 *  pointer pushes deeper into the margin, so entering the edge zone
 *  starts gentle instead of lurching (Figma/Jimeng behaviour). */
export function edgeScrollSpeed(intoMargin: number, margin: number, maxSpeed = 16): number {
  if (intoMargin <= 0 || margin <= 0) return 0;
  const t = Math.min(1, intoMargin / margin);
  return maxSpeed * t * t;
}

/** Frame-rate independent velocity smoothing for edge auto-scroll:
 *  current velocity lerps toward the target with a ~90ms time constant,
 *  so acceleration and stopping both glide. */
export function smoothVelocity(current: number, target: number, dtMs: number): number {
  const t = 1 - Math.exp(-Math.max(0, dtMs) / 90);
  return current + (target - current) * t;
}

/** Common spacing values a drag snaps to (8pt grid family). */
export const SNAP_GAPS = [8, 16, 24, 32, 40, 48, 64] as const;

/** Stable content hash of a card's data record (sorted keys, FNV-1a).
 *  The server computes the same hash for snapshot previews so the
 *  client can diff a version against the live board without shipping
 *  every card's full data. */
export function stableDataHash(data: Record<string, string>): string {
  const keys = Object.keys(data).sort();
  let hash = 0x811c9dc5;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  for (const k of keys) { mix(k); mix("\u0000"); mix(data[k] ?? ""); mix("\u0001"); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export interface BoardDiffNode {
  id: number; title: string; kind: string;
  x: number; y: number; w: number; h: number;
  hash: string; imageBlobKey: string | null;
}
export interface BoardDiff {
  added: BoardDiffNode[];    // in b, not in a
  removed: BoardDiffNode[];  // in a, not in b
  changed: { before: BoardDiffNode; after: BoardDiffNode }[];
  moved: { before: BoardDiffNode; after: BoardDiffNode }[];
  unchanged: number;
}

/** Diff two board states (version A → version B / version → current). */
export function diffBoardStates(a: BoardDiffNode[], b: BoardDiffNode[]): BoardDiff {
  const byIdA = new Map(a.map((n) => [n.id, n]));
  const byIdB = new Map(b.map((n) => [n.id, n]));
  const diff: BoardDiff = { added: [], removed: [], changed: [], moved: [], unchanged: 0 };
  for (const n of b) if (!byIdA.has(n.id)) diff.added.push(n);
  for (const n of a) {
    const m = byIdB.get(n.id);
    if (!m) { diff.removed.push(n); continue; }
    const contentChanged =
      n.title !== m.title || n.kind !== m.kind || n.hash !== m.hash ||
      n.imageBlobKey !== m.imageBlobKey;
    const geometryChanged =
      Math.abs(n.x - m.x) > 0.5 || Math.abs(n.y - m.y) > 0.5 ||
      Math.abs(n.w - m.w) > 0.5 || Math.abs(n.h - m.h) > 0.5;
    if (contentChanged) diff.changed.push({ before: n, after: m });
    else if (geometryChanged) diff.moved.push({ before: n, after: m });
    else diff.unchanged += 1;
  }
  return diff;
}

/** Merge duplicate cards into the keeper: tags union, blank fields
 *  filled from the extras (first non-blank wins), favourite/lock kept
 *  if any copy had them. The keeper's own non-blank values always win. */
export function mergeDuplicateData(
  keeper: Record<string, string>,
  extras: Record<string, string>[],
): Record<string, string> {
  const out: Record<string, string> = { ...keeper };
  const tags = new Set(parseTags(out.tags));
  for (const extra of extras) {
    for (const t of parseTags(extra.tags)) tags.add(t);
    for (const [k, v] of Object.entries(extra)) {
      if (k === "tags") continue;
      if (!(out[k] ?? "").trim() && v.trim()) out[k] = v;
    }
    if (extra.favorite === "1") out.favorite = "1";
    if (extra.locked === "1" && !(out.locked ?? "").trim()) out.locked = "1";
    if (extra.pinned === "1") out.pinned = "1";
  }
  if (tags.size > 0) out.tags = [...tags].slice(0, 12).join(" ");
  return out;
}

/** Which duplicate to keep by default: the copy carrying the most
 *  information (title, filled fields, tags, favourite, edges). */
export function duplicateKeeperScore(node: {
  title: string; data: Record<string, string>; edgeCount?: number;
}): number {
  const filled = Object.values(node.data).filter((v) => v.trim()).length;
  return filled * 2 + parseTags(node.data.tags).length * 3 +
    (node.title.trim() && node.title.trim() !== "参考图" ? 2 : 0) +
    (node.data.favorite === "1" ? 5 : 0) + (node.edgeCount ?? 0) * 2;
}

/** Generation-queue ETA from the average finished item; null until
 *  at least one item finished (no invented numbers). */
export function queueEtaMs(done: number, total: number, elapsedMs: number): number | null {
  if (done <= 0 || total <= done || elapsedMs <= 0) return null;
  return Math.round((elapsedMs / done) * (total - done));
}

export function formatDurationMs(ms: number): string {
  if (ms < 1000) return "不到 1 秒";
  const s = Math.round(ms / 1000);
  if (s < 60) return `约 ${s} 秒`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest > 0 ? `约 ${m} 分 ${rest} 秒` : `约 ${m} 分钟`;
}

export interface PerfInput {
  nodeCount: number;
  imageCount: number;
  visibleCount: number;
  heapUsedMb: number | null;
  heapLimitMb: number | null;
  deviceMemoryGb: number | null;
}
export interface PerfAssessment {
  level: "ok" | "warn" | "high";
  reasons: string[];
  suggestions: string[];
}

/** Honest performance read-out: only signals the browser actually
 *  exposes (card/image counts are exact; JS heap only where
 *  performance.memory exists; deviceMemory is a coarse bucket). */
export function perfAssessment(input: PerfInput): PerfAssessment {
  const reasons: string[] = [];
  const suggestions: string[] = [];
  let score = 0;
  if (input.nodeCount > 240) { score += 2; reasons.push(`卡片 ${input.nodeCount} 张，数量很多`); }
  else if (input.nodeCount > 120) { score += 1; reasons.push(`卡片 ${input.nodeCount} 张，偏多`); }
  if (input.imageCount > 120) { score += 2; reasons.push(`图片卡 ${input.imageCount} 张，解码和内存压力大`); }
  else if (input.imageCount > 60) { score += 1; reasons.push(`图片卡 ${input.imageCount} 张，偏多`); }
  if (input.heapUsedMb != null && input.heapLimitMb != null && input.heapLimitMb > 0) {
    const ratio = input.heapUsedMb / input.heapLimitMb;
    if (ratio > 0.75) { score += 2; reasons.push(`页面内存已用 ${Math.round(input.heapUsedMb)}MB，接近浏览器上限`); }
    else if (ratio > 0.5) { score += 1; reasons.push(`页面内存已用 ${Math.round(input.heapUsedMb)}MB，偏高`); }
  }
  if (input.deviceMemoryGb != null && input.deviceMemoryGb <= 2 && input.nodeCount > 80) {
    score += 1;
    reasons.push("这台设备内存较小，大画布容易卡");
  }
  if (score >= 3) {
    suggestions.push("开启流畅模式：画布外的卡更早卸载、图片只加载缩略图");
    suggestions.push("检测重复图片并合并，能少加载很多大图");
    suggestions.push("把做完的资产导出资产包后归档到新项目");
  } else if (score >= 1) {
    suggestions.push("开启流畅模式会更跟手");
    suggestions.push("重复图片合并后加载更快");
  }
  return { level: score >= 3 ? "high" : score >= 1 ? "warn" : "ok", reasons, suggestions };
}

/* ---- Round: engineering + batch import + generation retry ---- */

/** App version, kept in sync with package.json / VERSION / CHANGELOG
 *  (the lumi-canvas repo mirrors these files on every release). */
export const APP_VERSION = "1.1.0";

/** One-line summary of this release, shown by 关于 / command palette.
 *  Kept beside APP_VERSION so a version bump updates both together. */
export const APP_RELEASE_NOTE =
  "组件工程化完整计划完成：App.tsx 9672→508 行只剩组合层，框架组件/hooks/卡片按 kind/属性按字段组/服务端按域全部拆分，功能不变";

export type ImportFileKind = "image" | "audio" | "lottie";

/** Classify a dropped / picked file for batch import. MIME first,
 *  extension fallback (Android pickers often report no MIME). */
export function classifyImportFile(name: string, mime: string): ImportFileKind | null {
  const m = (mime || "").toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("audio/")) return "audio";
  if (m === "application/json") return "lottie";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  if (["mp3", "wav", "m4a", "ogg", "aac", "flac", "webm"].includes(ext)) return "audio";
  if (ext === "json") return "lottie";
  return null;
}

/** One batch import is capped so a whole photo library dropped by
 *  accident cannot flood the board / upload queue. */
export const IMPORT_BATCH_CAP = 60;

export interface ImportPlan<T> {
  accepted: { file: T; kind: ImportFileKind }[];
  skipped: number;
  overflow: number;
}

export function planImportBatch<T extends { name: string; type: string }>(
  files: T[],
  cap: number = IMPORT_BATCH_CAP,
): ImportPlan<T> {
  const accepted: { file: T; kind: ImportFileKind }[] = [];
  let skipped = 0;
  let overflow = 0;
  for (const file of files) {
    const kind = classifyImportFile(file.name, file.type);
    if (!kind) { skipped += 1; continue; }
    if (accepted.length >= cap) { overflow += 1; continue; }
    accepted.push({ file, kind });
  }
  return { accepted, skipped, overflow };
}

/** Grid spot for the i-th card of a batch import, centred on the
 *  drop point / viewport centre so the whole batch lands in view. */
export function importGridSpot(
  index: number,
  total: number,
  origin: { x: number; y: number },
  cellW: number,
  cellH: number,
  gap = 28,
): { x: number; y: number } {
  const cols = Math.max(1, Math.ceil(Math.sqrt(Math.max(1, total))));
  const rows = Math.max(1, Math.ceil(total / cols));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: origin.x + (col - (cols - 1) / 2) * (cellW + gap),
    y: origin.y + (row - (rows - 1) / 2) * (cellH + gap),
  };
}

/** Honest generation-cost hint: counts generations, never invents a
 *  money price (the platform does not expose one). */
export function generationCostHint(count: number): string {
  if (count <= 1) return "将生成 1 张图（消耗 1 次生成）";
  return `将依次生成 ${count} 张图（消耗 ${count} 次生成），失败会自动重试 1 次`;
}

/** Generation auto-retry: one extra attempt for transient failures
 *  (network / timeout / busy / 5xx). Validation, rate-limit and
 *  content errors would fail identically — surface them instead. */
export function shouldAutoRetryGeneration(message: string, attempt: number): boolean {
  if (attempt >= 1) return false;
  if (/太频繁|上限|不合法|格式|不存在|锁定|冲突|内容|审核|不支持|太大了/.test(message)) return false;
  const m = message.toLowerCase();
  return m === "" || /network|fetch|timeout|timed out|连接|网络|超时|繁忙|稍后|503|502|504|429|econn|socket|aborted|overloaded|try again/.test(m);
}

/** Recent searches for the global search palette: newest first,
 *  de-duplicated case-insensitively, capped. Command queries
 *  (leading ">") and blanks are never recorded. */
export const RECENT_SEARCH_CAP = 8;

export function pushRecentSearch(list: string[], rawQuery: string): string[] {
  const query = rawQuery.trim().replace(/\s+/g, " ");
  if (!query || query.startsWith(">")) return list;
  const rest = list.filter((q) => q.toLowerCase() !== query.toLowerCase());
  return [query, ...rest].slice(0, RECENT_SEARCH_CAP);
}

/** Parse the persisted recent-search list; anything malformed
 *  (non-JSON, non-array, non-string / blank / command entries,
 *  duplicates) is dropped instead of breaking the palette. */
export function parseRecentSearches(raw: string | null): string[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: string[] = [];
  for (const entry of parsed) {
    if (typeof entry !== "string") continue;
    const query = entry.trim().replace(/\s+/g, " ");
    if (!query || query.startsWith(">")) continue;
    if (out.some((q) => q.toLowerCase() === query.toLowerCase())) continue;
    out.push(query);
    if (out.length >= RECENT_SEARCH_CAP) break;
  }
  return out;
}

/* Search-result navigation for the asset list's card search
   （搜索卡片）: hits are walked in canvas reading order
   (top-to-bottom, then left-to-right) so 上一个 / 下一个 moves
   predictably across the board instead of jumping around by
   relevance score. Pure logic — the UI only renders and focuses. */
export interface SearchHitSpot {
  id: number;
  x: number;
  y: number;
}

/** Order search hits for navigation: reading order on the canvas
 *  (y, then x), id as the stable tiebreak. Input is not mutated. */
export function orderSearchHits<T extends SearchHitSpot>(
  hits: readonly T[],
): T[] {
  return [...hits].sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
}

/** Index after stepping through hits, wrapping at both ends.
 *  `current < 0` means "not jumped yet": 下一个 lands on the first
 *  hit, 上一个 on the last. Returns -1 when there are no hits, so
 *  callers can show the empty state instead of jumping nowhere. */
export function stepSearchHitIndex(
  current: number,
  total: number,
  delta: number,
): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return delta < 0 ? total - 1 : 0;
  return (((current + delta) % total) + total) % total;
}

/** Id of the hit to jump to next, given ordered hit ids and the
 *  current hit id (null before the first jump, or an id that has
 *  left the hit list after the query / filters changed — both
 *  restart from the nearest end). Null when there are no hits. */
export function nextSearchHitId(
  hitIds: readonly number[],
  currentId: number | null,
  delta: number,
): number | null {
  if (hitIds.length === 0) return null;
  const current = currentId == null ? -1 : hitIds.indexOf(currentId);
  const idx = stepSearchHitIndex(current, hitIds.length, delta);
  return idx >= 0 ? (hitIds[idx] ?? null) : null;
}

/** "3/12" hit counter: 0 before the first jump, "0/0" with no hits. */
export function searchHitCountLabel(currentIndex: number, total: number): string {
  if (total <= 0) return "0/0";
  const shown =
    currentIndex >= 0 && currentIndex < total ? currentIndex + 1 : 0;
  return `${shown}/${total}`;
}

/* ---- Card lock （卡片锁定，防误拖定稿资产） -------------------------
 * The lock flag lives in the card's existing JSON data
 * (data.layerLocked === "1"); old cards without the field are
 * unlocked. Distinct from data.locked, which locks a character /
 * subject card's reference image + consistency prompt. */

export function isCardLocked(data: Record<string, string>): boolean {
  return data.layerLocked === "1";
}

/** Target state for a batch lock toggle: any unlocked card in the
 *  set (mixed or all-unlocked) locks everything first; only an
 *  all-locked set unlocks. Null for an empty set (no-op). */
export function cardLockBatchTarget(
  datas: readonly Record<string, string>[],
): boolean | null {
  if (datas.length === 0) return null;
  return datas.some((d) => !isCardLocked(d));
}

/** Copy of card data without the lock flag: a duplicated / pasted /
 *  template-applied card starts unlocked so it can be placed
 *  freely; the original keeps its lock. Other fields untouched. */
export function withoutCardLock(
  data: Record<string, string>,
): Record<string, string> {
  if (!("layerLocked" in data)) return data;
  const next = { ...data };
  delete next.layerLocked;
  return next;
}
