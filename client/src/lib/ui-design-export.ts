// UI design code export (v1.2.1): editable HTML / React+Tailwind /
// tokens, split out of lib/ui-design.ts (the design model stays
// there; this module only turns a design into code).
import { IOS_LAYOUT, IOS_TYPE_SCALE, safeHex, TOKEN_KEYS, type ThemeColorKey, type UiDesign, type UiElement, type UiTheme } from "./ui-design";
import { toSkillDesignJson } from "./ui-design-io";
import { LOTTIE_PLAYER_CDN, placeholderLottie } from "./lottie";

/* ---- Export: editable HTML / React+Tailwind / tokens ----
   Exported code is meant to be opened and edited, not just previewed:
   semantic tags (h1/button/input/nav…), design tokens as CSS
   variables in :root (change one variable, the whole screen follows),
   one named CSS class per element with a comment, and a header that
   explains how to edit. */
export function escapeHtmlText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
/** Names interpolated into exported comments (HTML/CSS/JSX/JS headers)
 *  must not break out of the comment: strip angle brackets, newlines
 *  and comment terminators. */
export function commentSafeText(s: string): string {
  return s.replace(/[<>\r\n]/g, " ").replace(/--+/g, "-").replace(/\*\//g, "* /").trim();
}
const TOKEN_VAR: Record<ThemeColorKey, string> = {
  primary: "--color-primary", onPrimary: "--color-on-primary", bg: "--color-bg",
  surface: "--color-surface", surface2: "--color-surface-2", text: "--color-text",
  muted: "--color-muted", border: "--color-border", success: "--color-success",
  warning: "--color-warning", danger: "--color-danger",
};
/** Colour value for exported code: token colours stay var(--…) so the
 *  exported file is rethemeable from :root; raw hex stays literal. */
export function cssColorValue(theme: UiTheme, value: string, fallbackKey: ThemeColorKey): string {
  if (!value) return `var(${TOKEN_VAR[fallbackKey]})`;
  if ((TOKEN_KEYS as readonly string[]).includes(value)) return `var(${TOKEN_VAR[value as ThemeColorKey]})`;
  const hex = safeHex(value, "");
  if (hex) {
    const match = TOKEN_KEYS.find((k) => theme[k].toLowerCase() === hex);
    return match ? `var(${TOKEN_VAR[match]})` : hex;
  }
  return `var(${TOKEN_VAR[fallbackKey]})`;
}
function elementStyle(design: UiDesign, e: UiElement): Record<string, string> {
  const t = design.theme;
  const radius = e.radius >= 0 ? e.radius : t.radius;
  const style: Record<string, string> = {
    position: "absolute",
    left: `${Math.round(e.x)}px`, top: `${Math.round(e.y)}px`,
    width: `${Math.round(e.w)}px`, height: `${Math.round(e.h)}px`,
    opacity: String(e.opacity),
    fontSize: `${e.fontSize}px`, fontWeight: String(e.weight),
    color: cssColorValue(t, e.color, e.type === "button" || e.type === "badge" ? "onPrimary" : "text"),
    borderRadius: `${radius}px`,
    boxSizing: "border-box",
    overflow: "hidden",
  };
  // A chart's fill is its series colour (bars / line / donut), not a
  // container background — painting the box with it hides the bars
  // behind a solid block of the same colour.
  if (e.fill && e.type !== "chart") style.background = cssColorValue(t, e.fill, "surface");
  if (["input", "select", "card", "table"].includes(e.type)) style.border = `1px solid var(--color-border)`;
  if (e.type === "button" || e.type === "badge" || e.type === "avatar") {
    style.display = "flex"; style.alignItems = "center"; style.justifyContent = "center"; style.textAlign = "center";
  }
  if (e.type === "card") style.padding = "18px";
  if (e.type === "input" || e.type === "select") { style.padding = "0 14px"; }
  if (e.align === "center") style.textAlign = "center";
  if (e.align === "right") style.textAlign = "right";
  if (e.state === "disabled") {
    style.opacity = String(Math.min(e.opacity, 0.4));
    style.filter = "grayscale(0.6)";
  } else if (e.state === "pressed") {
    style.filter = "brightness(0.88)";
    style.transform = "scale(0.98)";
  }
  style.whiteSpace = "pre-wrap";
  style.lineHeight = "1.45";
  style.margin = "0";
  return style;
}
/** Semantic tag per element type so exported markup reads like real code. */
export function semanticTag(e: UiElement): string {
  switch (e.type) {
    case "button": case "toggle": return "button";
    case "input": return "input";
    case "select": return "select";
    case "checkbox": return "label";
    case "tabs": return "nav";
    case "card": case "box": return "section";
    case "image": return "figure";
    case "divider": return "hr";
    case "badge": case "avatar": case "icon": return "span";
    case "text":
      if (e.fontSize >= 28) return "h1";
      if (e.fontSize >= 20) return "h2";
      if (e.fontSize >= 17 && e.weight >= 600) return "h3";
      return "p";
    default: return "div";
  }
}
/* Inline SVG icons for exported code (the big-product way: Figma /
   Jimeng exports carry real vector paths, no icon font, no external
   request — the single file stays self-contained offline). Paths are
   the Lucide set the canvas itself renders (lucide-react, ISC), same
   24 viewBox, round caps/joins and 1.9 stroke as UiDesign.tsx, and
   stroke="currentColor" so the icon follows the element colour token
   (retheme via :root --color-* and icons follow). One node table
   renders both the HTML and the React export. */
type IconNode = readonly [string, Readonly<Record<string, string>>];
export const UI_ICON_NODES: Record<string, readonly IconNode[]> = {
  search: [["circle", { cx: "11", cy: "11", r: "8" }], ["path", { d: "m21 21-4.3-4.3" }]],
  bell: [
    ["path", { d: "M10.268 21a2 2 0 0 0 3.464 0" }],
    ["path", { d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" }],
  ],
  user: [["path", { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" }], ["circle", { cx: "12", cy: "7", r: "4" }]],
  settings: [
    ["path", { d: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" }],
    ["circle", { cx: "12", cy: "12", r: "3" }],
  ],
  home: [
    ["path", { d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" }],
    ["path", { d: "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" }],
  ],
  plus: [["path", { d: "M5 12h14" }], ["path", { d: "M12 5v14" }]],
  check: [["path", { d: "M20 6 9 17l-5-5" }]],
  star: [["path", { d: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" }]],
  heart: [["path", { d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" }]],
  chart: [["polyline", { points: "22 7 13.5 15.5 8.5 10.5 2 17" }], ["polyline", { points: "16 7 22 7 22 13" }]],
  calendar: [
    ["path", { d: "M8 2v4" }], ["path", { d: "M16 2v4" }],
    ["rect", { width: "18", height: "18", x: "3", y: "4", rx: "2" }],
    ["path", { d: "M3 10h18" }],
  ],
  folder: [["path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" }]],
  message: [["path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" }]],
  shield: [["path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" }]],
  zap: [["path", { d: "M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" }]],
  grid: [
    ["path", { d: "M12 3v18" }], ["path", { d: "M3 12h18" }],
    ["rect", { x: "3", y: "3", width: "18", height: "18", rx: "2" }],
  ],
  inbox: [
    ["polyline", { points: "22 12 16 12 14 15 10 15 8 12 2 12" }],
    ["path", { d: "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" }],
  ],
  layout: [
    ["rect", { width: "7", height: "9", x: "3", y: "3", rx: "1" }],
    ["rect", { width: "7", height: "5", x: "14", y: "3", rx: "1" }],
    ["rect", { width: "7", height: "9", x: "14", y: "12", rx: "1" }],
    ["rect", { width: "7", height: "5", x: "3", y: "16", rx: "1" }],
  ],
  moon: [["path", { d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" }]],
  activity: [["path", { d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" }]],
  clock: [["circle", { cx: "12", cy: "12", r: "10" }], ["polyline", { points: "12 6 12 12 16 14" }]],
  chevron: [["path", { d: "m9 18 6-6-6-6" }]],
};
/** Lucide names / synonyms an AI or a hand-edited design may carry. */
const UI_ICON_ALIASES: Record<string, string> = {
  house: "home", "trending-up": "chart", "message-square": "message",
  "grid-2x2": "grid", "layout-dashboard": "layout", "chevron-right": "chevron",
};
/** Canonical icon name for export; unknown names fall back to star,
 *  exactly like the canvas preview (ICONS[e.icon] ?? Star). */
export function uiIconName(name: string): string {
  const key = name.trim().toLowerCase();
  if (UI_ICON_NODES[key]) return key;
  return UI_ICON_ALIASES[key] ?? "star";
}
function iconSize(e: UiElement): number {
  // Same sizing as the canvas preview: 62% of the smaller side, min 14.
  return Math.max(14, Math.round(Math.min(e.w, e.h) * 0.62));
}
function iconSvgHtml(e: UiElement): string {
  const name = uiIconName(e.icon);
  const size = iconSize(e);
  const inner = (UI_ICON_NODES[name] ?? [])
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`)
    .join("");
  return `<span data-icon="${name}" style="display:flex;height:100%;align-items:center;justify-content:center"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg></span>`;
}
function iconSvgJsx(e: UiElement): string {
  const name = uiIconName(e.icon);
  const size = iconSize(e);
  const inner = (UI_ICON_NODES[name] ?? [])
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(" ")} />`)
    .join("");
  return `<span data-icon="${name}" style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}><svg width={${size}} height={${size}} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">${inner}</svg></span>`;
}
function elementInnerHtml(design: UiDesign, e: UiElement): string {
  switch (e.type) {
    case "tabs":
      return e.items.map((s, i) =>
        `<a href="#"${i === 0 ? ' aria-current="page"' : ""} style="font-weight:${i === 0 ? 700 : 400};color:var(${i === 0 ? "--color-primary" : "--color-muted"});text-decoration:none">${escapeHtmlText(s)}</a>`,
      ).join("\n        ");
    case "table":
      return `<table style="width:100%;border-collapse:collapse;font-size:14px">\n          <thead><tr>${e.items.map((s) => `<th style="text-align:left;padding:10px 12px;color:var(--color-muted)">${escapeHtmlText(s)}</th>`).join("")}</tr></thead>\n          <tbody>${e.rows.map((r) => `<tr>${r.map((c) => `<td style="padding:10px 12px;border-top:1px solid var(--color-border)">${escapeHtmlText(c)}</td>`).join("")}</tr>`).join("")}</tbody>\n        </table>`;
    case "chart": {
      const max = Math.max(...e.data, 1);
      // Series colour: the element's fill, same as the canvas bars.
      const series = cssColorValue(design.theme, e.fill, "primary");
      if (e.chartKind === "donut") {
        const total = e.data.reduce((a, b) => a + b, 0) || 1;
        const pct = Math.round(((e.data[0] ?? 0) / total) * 100);
        return `<div style="display:flex;height:100%;align-items:center;justify-content:center"><div style="width:120px;height:120px;border-radius:50%;background:conic-gradient(${series} ${pct}%, var(--color-surface-2) 0);display:flex;align-items:center;justify-content:center"><div style="width:76px;height:76px;border-radius:50%;background:var(--color-surface);display:flex;align-items:center;justify-content:center;font-weight:700">${pct}%</div></div></div>`;
      }
      if (e.chartKind === "line") {
        const pts = e.data.map((v, i) => `${(i / Math.max(1, e.data.length - 1)) * 100},${100 - (v / max) * 92}`).join(" ");
        return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="width:100%;height:100%" role="img" aria-label="${escapeHtmlText(e.name)}"><polyline points="${pts}" fill="none" stroke="${series}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
      }
      // Same rendering as the canvas: baseline, last bar full strength
      // and the rest at 55%, axis labels from items underneath — a row
      // of solid full-height bars reads as one block, not a chart.
      const bars = e.data.map((v, i) =>
        `<div style="flex:1;background:${series};border-radius:4px 4px 0 0;height:${Math.max(4, (v / max) * 96)}%;opacity:${i === e.data.length - 1 ? 1 : 0.55}"></div>`,
      ).join("");
      const labels = e.items.length
        ? `<div style="display:flex;gap:10px;padding:6px 4px 2px">${e.data.map((_, i) => `<span style="flex:1;text-align:center;font-size:11px;color:var(--color-muted)">${escapeHtmlText(e.items[i] ?? "")}</span>`).join("")}</div>`
        : "";
      return `<div style="display:flex;flex-direction:column;height:100%;padding:8px 4px 0;box-sizing:border-box" role="img" aria-label="${escapeHtmlText(e.name)}"><div style="display:flex;align-items:flex-end;gap:10px;flex:1;border-bottom:1px solid var(--color-border);padding:0 4px">${bars}</div>${labels}</div>`;
    }
    case "toggle":
      return `<span style="display:block;width:51px;height:31px;border-radius:999px;background:var(${e.checked ? "--color-success" : "--color-surface-2"});position:relative"><span style="position:absolute;top:2px;${e.checked ? "right:2px" : "left:2px"};width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25)"></span></span>`;
    case "checkbox":
      return `<input type="checkbox"${e.checked ? " checked" : ""} style="width:22px;height:22px;accent-color:var(--color-primary)"> ${escapeHtmlText(e.text)}`;
    case "image":
      return `<figcaption style="display:flex;height:100%;align-items:center;justify-content:center;color:var(--color-muted);font-size:14px">${escapeHtmlText(e.text || "图片")}</figcaption>`;
    case "lottie":
      // Fallback label until the player script below replaces it
      // with the animation (or stays if the JSON is missing).
      return `<span style="display:flex;height:100%;align-items:center;justify-content:center;color:var(--color-muted);font-size:14px">Lottie · ${escapeHtmlText(e.text || "animation.json")}</span>`;
    case "icon":
      return iconSvgHtml(e);
    case "select":
      return `<option>${escapeHtmlText(e.text)}</option>`;
    case "divider":
      return "";
    default:
      return escapeHtmlText(e.text);
  }
}
function elementHtml(design: UiDesign, e: UiElement, cls: string): string {
  const tag = semanticTag(e);
  const stateAttrs = `${e.state !== "default" ? ` data-state="${e.state}"` : ""}${e.linkNodeId > 0 ? ` data-prototype-target="${e.linkNodeId}"` : ""}`;
  const lottieAttr = e.type === "lottie"
    ? ` data-lottie-src="${escapeHtmlText(e.text || "animation.json")}"`
    : "";
  const attrs = `class="el ${cls}" data-name="${escapeHtmlText(e.name)}" data-type="${e.type}"${stateAttrs}${lottieAttr}`;
  if (tag === "input") return `    <input ${attrs} type="text" placeholder="${escapeHtmlText(e.text)}" aria-label="${escapeHtmlText(e.name)}"${e.state === "disabled" ? " disabled" : ""}>`;
  if (tag === "hr") return `    <hr ${attrs}>`;
  const extra = (e.type === "button" ? ' type="button"'
    : e.type === "toggle" ? ` type="button" role="switch" aria-checked="${e.checked}" aria-label="${escapeHtmlText(e.name)}"`
    : e.type === "tabs" ? ` aria-label="${escapeHtmlText(e.name)}"` : "")
    + (e.state === "disabled" && (e.type === "button" || e.type === "toggle" || e.type === "select") ? " disabled" : "")
    + (e.state === "pressed" ? ' aria-pressed="true"' : "");
  const inner = elementInnerHtml(design, e);
  const flexInner = e.type === "tabs"
    ? `\n        ${inner}\n      `
    : inner;
  return `    <${tag} ${attrs}${extra}>${flexInner}</${tag}>`;
}
export function exportHtml(design: UiDesign): string {
  const visible = design.elements.filter((e) => !e.hidden);
  const cssRules = visible.map((e, i) => {
    const decls = Object.entries(elementStyle(design, e))
      .map(([k, v]) => `      ${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${v};`)
      .join("\n");
    const extra = e.type === "tabs" ? "\n      display: flex; align-items: center; gap: 20px;"
      : e.type === "checkbox" ? "\n      display: flex; align-items: center; gap: 8px; cursor: pointer;"
      : "";
    return `    /* ${e.type} · ${commentSafeText(e.name)}${e.note ? ` — ${commentSafeText(e.note)}` : ""} */\n    .el-${i + 1} {\n${decls}${extra}\n    }`;
  }).join("\n");
  const els = visible.map((e, i) => elementHtml(design, e, `el-${i + 1}`)).join("\n");
  const hasLottie = visible.some((e) => e.type === "lottie");
  // Lottie elements play via the official lottie-web player: the
  // script is referenced (not inlined), each element loads the
  // JSON named in its data-lottie-src beside this file.
  const lottieScripts = hasLottie
    ? `
  <script src="${LOTTIE_PLAYER_CDN}"></script>
  <script>
    document.querySelectorAll("[data-lottie-src]").forEach(function (el) {
      var src = el.getAttribute("data-lottie-src") || "animation.json";
      fetch(src).then(function (r) { return r.json(); }).then(function (data) {
        el.textContent = "";
        lottie.loadAnimation({ container: el, renderer: "svg", loop: true, autoplay: true, animationData: data });
      }).catch(function () { /* keep the fallback label */ });
    });
  </script>`
    : "";
  return `<!doctype html>
<!--
  ${commentSafeText(design.name)} — 由无限画布工作台 UI 设计导出，可直接编辑
  画板 ${design.frame.w}×${design.frame.h} · ${visible.length} 个元素
  怎么改：
  · 换主题色：改下面 :root 里的 --color-* 变量，全屏跟着变
  · 改位置/大小/字号：改对应 .el-N 类（注释里写了元素名）
  · 改文字：直接改标签里的文字；输入框改 placeholder
  · 图标：内联 SVG（Lucide 路径，data-icon 写了图标名），不依赖字体和外链，
    离线打开也在；颜色跟随元素 color，改 --color-* 令牌图标一起变
${hasLottie ? "  · Lottie 动画：data-lottie-src 指向同目录的动画 JSON，页面引用\n    lottie-web 播放器自动播放；换动画把自己的 .json 改成同名替换\n" : ""}  双击本文件即可在浏览器预览，手机尺寸居中显示。
-->
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtmlText(design.name)}</title>
  <style>
${exportTokens(design).split("\n").map((l) => (l ? `    ${l}` : l)).join("\n")}
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: start center;
      padding: 24px 0;
      background: var(--color-surface-2);
      font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    .frame {
      position: relative;
      width: ${design.frame.w}px;
      max-width: 100vw;
      height: ${design.frame.h}px;
      background: var(--color-bg);
      color: var(--color-text);
      overflow: hidden;
      box-shadow: 0 16px 44px rgba(0, 0, 0, 0.18);
    }
    button { border: 0; cursor: pointer; font: inherit; background: none; }
    input, select { font: inherit; }
${cssRules}
  </style>
</head>
<body>
  <main class="frame" aria-label="${escapeHtmlText(design.name)}">
${els}
  </main>${lottieScripts}
</body>
</html>
`;
}
export function exportTokens(design: UiDesign): string {
  const t = design.theme;
  const typeScale = IOS_TYPE_SCALE.map(
    (s) => `  --font-${s.key}: ${s.size}px; /* ${s.label} ${s.weight}/${s.leading} */`,
  ).join("\n");
  return `/* iOS 规范令牌（语义色 + 字阶 + 布局），浅/深色各一份主题切换 */
:root {
  --color-tint: ${t.primary};
  --color-on-tint: ${t.onPrimary};
  --color-system-grouped-background: ${t.bg};
  --color-secondary-system-grouped-background: ${t.surface};
  --color-tertiary-system-fill: ${t.surface2};
  --color-label: ${t.text};
  --color-secondary-label: ${t.muted};
  --color-separator: ${t.border};
  --color-system-green: ${t.success};
  --color-system-orange: ${t.warning};
  --color-system-red: ${t.danger};
  --color-primary: ${t.primary};
  --color-on-primary: ${t.onPrimary};
  --color-bg: ${t.bg};
  --color-surface: ${t.surface};
  --color-surface-2: ${t.surface2};
  --color-text: ${t.text};
  --color-muted: ${t.muted};
  --color-border: ${t.border};
  --color-success: ${t.success};
  --color-warning: ${t.warning};
  --color-danger: ${t.danger};
  --radius-card: ${IOS_LAYOUT.radiusCard}px;
  --radius-button: ${IOS_LAYOUT.radiusButton}px;
  --radius-search: ${IOS_LAYOUT.radiusSearch}px;
  --radius-md: ${t.radius}px;
  --radius-lg: ${t.radius + 6}px;
  --font-size-md: ${t.fontSize}px;
${typeScale}
  --space-unit: ${t.space}px;
  --space-xs: ${t.space / 2}px;
  --space-sm: ${t.space}px;
  --space-md: ${t.space * 2}px;
  --space-lg: ${t.space * 3}px;
  --space-xl: ${t.space * 4}px;
  --space-2xl: ${t.space * 6}px;
  --layout-margin: ${IOS_LAYOUT.margin}px;
  --touch-target: ${IOS_LAYOUT.touchTarget}px;
  --safe-area-top: ${IOS_LAYOUT.safeTop}px;
  --safe-area-bottom: ${IOS_LAYOUT.safeBottom}px;
  --nav-bar-height: ${IOS_LAYOUT.navBarH}px;
  --tab-bar-height: ${IOS_LAYOUT.tabBarTotalH}px;
}
`;
}
function jsxText(s: string): string {
  return escapeHtmlText(s).replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");
}
function elementInnerJsx(design: UiDesign, e: UiElement): string {
  switch (e.type) {
    case "tabs":
      return e.items.map((s, i) =>
        `<a key={${JSON.stringify(s)}} href="#"${i === 0 ? ' aria-current="page"' : ""} style={{ fontWeight: ${i === 0 ? 700 : 400}, color: "var(${i === 0 ? "--color-primary" : "--color-muted"})", textDecoration: "none" }}>${jsxText(s)}</a>`,
      ).join("\n        ");
    case "table":
      return `<table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}><thead><tr>${e.items.map((s) => `<th style={{ textAlign: "left", padding: "10px 12px", color: "var(--color-muted)" }}>${jsxText(s)}</th>`).join("")}</tr></thead><tbody>${e.rows.map((r) => `<tr>${r.map((c) => `<td style={{ padding: "10px 12px", borderTop: "1px solid var(--color-border)" }}>${jsxText(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    case "checkbox":
      return `<input type="checkbox" defaultChecked={${e.checked}} style={{ width: 22, height: 22, accentColor: "var(--color-primary)" }} /> ${jsxText(e.text)}`;
    case "toggle":
      return `<span style={{ display: "block", width: 51, height: 31, borderRadius: 999, background: "var(${e.checked ? "--color-success" : "--color-surface-2"})", position: "relative" }}><span style={{ position: "absolute", top: 2, ${e.checked ? "right: 2" : "left: 2"}, width: 27, height: 27, borderRadius: "50%", background: "#fff", boxShadow: "0 2px 6px rgba(0,0,0,.25)" }} /></span>`;
    case "select":
      return `<option>${jsxText(e.text)}</option>`;
    case "image":
      return `<figcaption style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "var(--color-muted)", fontSize: 14 }}>${jsxText(e.text || "图片")}</figcaption>`;
    case "lottie":
      return `<LottiePlayer src=${JSON.stringify(e.text || "animation.json")} />`;
    case "icon":
      return iconSvgJsx(e);
    case "chart": {
      const max = Math.max(...e.data, 1);
      // Series colour: the element's fill, same as the canvas bars.
      const series = cssColorValue(design.theme, e.fill, "primary");
      if (e.chartKind === "donut") {
        const total = e.data.reduce((a, b) => a + b, 0) || 1;
        const pct = Math.round(((e.data[0] ?? 0) / total) * 100);
        return `<div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}><div style={{ width: 120, height: 120, borderRadius: "50%", background: "conic-gradient(${series} ${pct}%, var(--color-surface-2) 0)", display: "flex", alignItems: "center", justifyContent: "center" }}><div style={{ width: 76, height: 76, borderRadius: "50%", background: "var(--color-surface)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>${pct}%</div></div></div>`;
      }
      if (e.chartKind === "line") {
        const pts = e.data.map((v, i) => `${(i / Math.max(1, e.data.length - 1)) * 100},${100 - (v / max) * 92}`).join(" ");
        return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }} role="img" aria-label=${JSON.stringify(e.name)}><polyline points="${pts}" fill="none" stroke="${series}" strokeWidth={2.5} vectorEffect="non-scaling-stroke" /></svg>`;
      }
      // Bars + baseline + axis labels, matching the canvas rendering.
      const labels = e.items.length
        ? `<div style={{ display: "flex", gap: 10, padding: "6px 4px 2px" }}>{${JSON.stringify(e.data.map((_, i) => e.items[i] ?? ""))}.map((s, i) => (<span key={i} style={{ flex: 1, textAlign: "center", fontSize: 11, color: "var(--color-muted)" }}>{s}</span>))}</div>`
        : "";
      return `<div style={{ display: "flex", flexDirection: "column", height: "100%", padding: "8px 4px 0", boxSizing: "border-box" }} role="img" aria-label=${JSON.stringify(e.name)}><div style={{ display: "flex", alignItems: "flex-end", gap: 10, flex: 1, borderBottom: "1px solid var(--color-border)", padding: "0 4px" }}>{[${e.data.join(", ")}].map((v, i, arr) => (<div key={i} style={{ flex: 1, background: ${JSON.stringify(series)}, borderRadius: "4px 4px 0 0", height: \`\${Math.max(4, (v / ${max}) * 96)}%\`, opacity: i === arr.length - 1 ? 1 : 0.55 }} />))}</div>${labels}</div>`;
    }
    case "divider":
      return "";
    default:
      return jsxText(e.text);
  }
}
/** PascalCase component name from the frame name; Chinese-only names
 *  fall back to Screen, short ones get a Screen suffix (UI -> UiScreen). */
export function componentName(design: UiDesign): string {
  const raw = design.name.replace(/[^a-zA-Z0-9]/g, "");
  if (!raw) return "Screen";
  const pascal = raw.replace(/^./, (c) => c.toUpperCase()).replace(/([A-Z]+)(?=[A-Z][a-z]|$)/g, (m) => m.charAt(0) + m.slice(1).toLowerCase());
  return pascal.length < 4 ? `${pascal}Screen` : pascal;
}
export function exportReact(design: UiDesign): string {
  const name = componentName(design);
  const visible = design.elements.filter((e) => !e.hidden);
  const hasLottie = visible.some((e) => e.type === "lottie");
  // Lottie placeholder component: loads the animation JSON named
  // by src and plays it with lottie-web (npm i lottie-web). The
  // code package ships a placeholder animation.json beside it.
  const lottiePlayer = hasLottie
    ? `import { useEffect, useRef } from "react";
import lottie from "lottie-web";

function LottiePlayer({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let anim: ReturnType<typeof lottie.loadAnimation> | null = null;
    let cancelled = false;
    fetch(src)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !ref.current) return;
        ref.current.textContent = "";
        anim = lottie.loadAnimation({
          container: ref.current,
          renderer: "svg",
          loop: true,
          autoplay: true,
          animationData: data,
        });
      })
      .catch(() => undefined); // generated code: placeholder label stays visible
    return () => {
      cancelled = true;
      anim?.destroy();
    };
  }, [src]);
  return (
    <div ref={ref} style={{ width: "100%", height: "100%" }} role="img" aria-label="Lottie 动画">
      <span style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "var(--color-muted)", fontSize: 14 }}>
        Lottie · {src}
      </span>
    </div>
  );
}

`
    : "";
  const els = visible.map((e) => {
    const style = elementStyle(design, e);
    if (e.type === "tabs") { style.display = "flex"; style.alignItems = "center"; style.gap = "20px"; }
    if (e.type === "checkbox") { style.display = "flex"; style.alignItems = "center"; style.gap = "8px"; }
    const styleJs = Object.entries(style).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ");
    const tag = semanticTag(e);
    const comment = `      {/* ${e.type} · ${commentSafeText(e.name)}${e.note ? ` — ${commentSafeText(e.note)}` : ""} */}`;
    const stateJsx = `${e.state !== "default" ? ` data-state="${e.state}"` : ""}${e.linkNodeId > 0 ? ` data-prototype-target={${e.linkNodeId}}` : ""}`;
    if (tag === "input") {
      return `${comment}\n      <input className="absolute" style={{ ${styleJs} }} type="text" placeholder=${JSON.stringify(e.text)} aria-label=${JSON.stringify(e.name)}${stateJsx}${e.state === "disabled" ? " disabled" : ""} />`;
    }
    if (tag === "hr") return `${comment}\n      <hr className="absolute" style={{ ${styleJs} }} />`;
    const extra = (e.type === "button" ? ' type="button"'
      : e.type === "toggle" ? ` type="button" role="switch" aria-checked={${e.checked}} aria-label=${JSON.stringify(e.name)}`
      : "")
      + stateJsx
      + (e.state === "disabled" && (e.type === "button" || e.type === "toggle" || e.type === "select") ? " disabled" : "")
      + (e.state === "pressed" ? " aria-pressed={true}" : "");
    return `${comment}\n      <${tag} className="absolute" style={{ ${styleJs} }}${extra}>${elementInnerJsx(design, e)}</${tag}>`;
  }).join("\n");
  return `// ${commentSafeText(design.name)} — 由无限画布工作台 UI 设计导出（React + Tailwind，可直接编辑）
// 画板 ${design.frame.w}×${design.frame.h} · ${visible.length} 个元素，语义化标签 + 绝对定位。
// 颜色走 CSS 变量：先把同包的 tokens.css 引入全局样式，改 --color-* 即可换主题；
// 改位置/字号改对应元素的 style，改文字直接改标签内容。图标是内联 SVG
// （Lucide 路径，data-icon 写了图标名，stroke=currentColor 跟随令牌色），
// 不用装图标包也能跑；接入项目后可换成 lucide-react 同名组件。按需拆组件、接真实数据。
${hasLottie ? "// Lottie 元素用文件顶部的 LottiePlayer 组件播放（需 npm i lottie-web），\n// src 指向同目录的动画 JSON，换动画替换该文件即可。\n" : ""}${lottiePlayer}export default function ${name}() {
  return (
    <main
      className="relative mx-auto overflow-hidden"
      style={{ width: ${design.frame.w}, height: ${design.frame.h}, background: "var(--color-bg)", color: "var(--color-text)" }}
    >
${els}
    </main>
  );
}
`;
}

/** One frame's editable code package: file name + content pairs.
 *  `base` is the sanitised frame name used for index/component files. */
export interface CodeExportFile { name: string; content: string }
export function codeExportFiles(design: UiDesign, base: string): CodeExportFile[] {
  const safeBase = base.replace(/[\\/:*?"<>|]/g, "-").trim() || "screen";
  const comp = componentName(design);
  const lottieEl = design.elements.find((e) => e.type === "lottie" && !e.hidden);
  const lottieFile = lottieEl
    ? (lottieEl.text || "animation.json").replace(/[\\/:*?"<>|]/g, "-")
    : null;
  return [
    { name: "index.html", content: exportHtml(design) },
    { name: `${comp}.tsx`, content: exportReact(design) },
    { name: "tokens.css", content: exportTokens(design) },
    { name: "design.json", content: toSkillDesignJson(design) },
    ...(lottieFile
      ? [{
          name: lottieFile,
          content: JSON.stringify(placeholderLottie(lottieFile.replace(/\.json$/i, "")), null, 2),
        }]
      : []),
    {
      name: "README.md",
      content: [
        `# ${design.name} · 代码包`,
        "",
        `画板 ${design.frame.w}×${design.frame.h}，由无限画布工作台 UI 设计导出，全部可编辑。`,
        "",
        "| 文件 | 用途 |",
        "| --- | --- |",
        "| `index.html` | 单文件页面，双击浏览器预览；语义化标签 + CSS 变量令牌，改 `:root` 换主题、改 `.el-N` 类调位置 |",
        `| \`${comp}.tsx\` | React + Tailwind 组件，引入 \`tokens.css\` 后接入项目继续开发 |`,
        "| `tokens.css` | 设计令牌（iOS 语义色 + 字阶 + 间距/圆角），并入全局样式 |",
        "| `design.json` | ui-designer 格式设计源，可被 Agent 读写、回导画布 |",
        ...(lottieFile
          ? [`| \`${lottieFile}\` | Lottie 占位动画（弹跳圆点），HTML/React 导出会自动播放；换成自己的 Lottie JSON 同名替换即可 |`]
          : []),
        "",
        `文件夹名：${safeBase}`,
        "",
      ].join("\n"),
    },
  ];
}

