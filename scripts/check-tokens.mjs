// Design-token gate: raw values only in tokens.css / lib/tokens.ts.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkSpacingAndContrast } from "./check-tokens-extra.mjs";

const root = new URL("..", import.meta.url).pathname;
const stylesDir = join(root, "client/src/styles");
// #448: 3-8 digit hex; pure-digit short forms are issue refs (#393).
/** @param {string} text @returns {string[]} */ const hexHits = (text) => (text.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).filter((h) => h.length === 7 || h.length === 9 || /[a-fA-F]/.test(h));

let tokenCount = 0;
const problems = [];
for (const name of readdirSync(stylesDir).filter((f) => f.endsWith(".css"))) {
  const text = readFileSync(join(stylesDir, name), "utf8");
  const hexes = hexHits(text);
  if (name === "tokens.css") { tokenCount = hexes.length; continue; }
  if (hexes.length > 0) problems.push(`${name}: ${hexes.length} 处原始色值，改用 styles/tokens.css 里的 var(--…)`);
  const rgbHits = text.match(/\b(?:rgb|hsl)a?\(/g) ?? [];
  if (rgbHits.length > 0) problems.push(`${name}: ${rgbHits.length} 处 rgb/hsl 原始色，改用 var(--…) 令牌`);
  // Literal type/radius/shadow sizes belong to the token scale.
  for (const m of text.matchAll(/\b(font-size|border-radius):\s*([0-9.]+px)/g)) {
    problems.push(`${name}: ${m[1]}: ${m[2]} 是字面值，改用 var(--text-…) / var(--radius-…)`);
  }
  for (const m of text.matchAll(/\bbox-shadow:\s*([^;]*\brgba?\([^;]*);/g)) {
    problems.push(`${name}: box-shadow 含原始色 ${(m[1] ?? "").trim()}，改用 var(--shadow-…)`);
  }
  // Layer + motion literals belong to the token scales (v1.6.30).
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of bare.matchAll(/\bz-index:\s*(\d+)/g)) {
    problems.push(`${name}: z-index: ${m[1]} 是字面值，改用 var(--z-…) 层级令牌`);
  }
  for (const m of bare.matchAll(/\b\d+(?:\.\d+)?(?:ms|s)\b/g)) {
    problems.push(`${name}: 时长 ${m[0]} 是字面值，改用 var(--dur-…) / var(--delay-…) 动效令牌`);
  }
}

// Component layer: no raw hex/palette colours/arbitrary sizes.
/** @param {string} dir @returns {string[]} */ function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}
/** @type {[RegExp,string][]} */ const BANNED_COMPONENT = [
  [
    /\b(?:bg|text|border|ring|fill|stroke|from|to|via)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d+)?(?:\/\d+)?\b/g,
    "Tailwind 调色板色，改用语义令牌（--danger/--success/--on-solid/--overlay…）",
  ],
  [/\btext-\[\d+(?:\.\d+)?px\]/g, "任意字号，改用字号阶梯（text-caption/label/body/title…）"],
  [/\bmax-h-\[\d+(?:\.\d+)?%\]/g, "任意百分比面板高度，改用 max-h-sheet-xs/sm/md/lg/xl 令牌（#543）"],
  [/\brounded-(?:2xl|3xl)\b/g, "圆角阶梯外尺寸，卡片用 rounded-card，弹窗 rounded-xl"],
  // v1.6.30: spacing/size/position px arbitrary values walk the
  // 4pt scale (w-85 = 340px); platform geometry (iOS switch)
  // lives in the component spec, not in markup.
  [/\b[a-z-]+-\[-?\d+(?:\.\d+)?px\]/g, "任意 px 值，改用 4pt 间距阶梯（w-85/top-18…）或组件规格类"],
  [/\bz-(?:\d+|\[\d+\])\b/g, "裸层级数字，改用 z-raised/z-rail/z-panel/z-menu/z-dialog/z-toast/z-stage"],
  [/\bduration-\d+\b/g, "裸时长，改用 dur-micro/dur-standard/dur-panel 动效令牌"],
  [/(?<![\w.-])transition(?:-[a-z]+)?(?=[\s"`])/g, "Tailwind transition 默认曲线，改用 trans/trans-colors/trans-opacity/trans-transform/trans-all/trans-width"],
  [/\bshadow-\[/g, "任意阴影，改用 shadow-xs…2xl/shadow-panel/shadow-drop/shadow-inset-line"],
  [/\bbg-\[rgba?\(/g, "原始 rgba 背景，改用语义令牌（--overlay/--success-soft…）"],
  // Review11: semantic colours are registered utilities now
  // (text-warning / bg-accent-soft…); arbitrary var() colour
  // classes stay at zero.
  [/\b(?:bg|text|border|ring|fill|stroke)-\[var\(--[\w-]+\)\]/g, "任意 var() 色类，改用已注册的语义色工具类（text-warning/bg-accent-soft…）"],
  [/zIndex:\s*\d+/g, "裸 zIndex 数字，画布世界用 lib/tokens CANVAS_Z，壳层用 z-* 工具类"],
  // Static inline styles belong in component classes; inline is
  // for dynamic values only (positions, user colours, progress).
  [/style=\{\{\s*(?:transformOrigin|touchAction|minHeight):\s*(?:"[^"]*"|0)\s*\}\}/g, "静态内联样式，改用 origin-*/touch-none/min-h-0 类"],
  [/style=\{\{\s*background:\s*"(?:var\(--[\w-]+\)|rgba?\([^"]*\))"\s*\}\}/g, "静态内联背景，改用 bg-[var(--…)] 类"],
  // Review 159: entrance delays go through --delay-stagger
  // (lib/motion staggerDelay / .delay-step-* classes), never
  // bare ms literals that drift from the motion token.
  [/animationDelay:\s*(?:"\d+(?:\.\d+)?ms"|`[^`]*ms`)/g, "裸 animationDelay ms，改用 staggerDelay(步数) 或 .delay-step-* 类（--delay-stagger 令牌）"],
];
// #518: semantic colour utilities (text-cat-amber, bg-accent-soft…) must exist in the tokens.css
// --color-* registry; Tailwind silently drops unknown classes (cat-amber shipped undefined).
const COLOR_REGISTRY = new Set(
  [...readFileSync(join(stylesDir, "tokens.css"), "utf8").matchAll(/--color-([\w-]+):/g)].map((m) => m[1]),
);
const SEMANTIC_COLOR_RE = /\b(?:text|bg|border|ring|fill|stroke|from|to|via|divide|outline|decoration|caret|placeholder)-((?:cat|accent|danger|success|warning|info|dim|surface|border|overlay|selection|favorite|edge|stage|solid|on|bar|switch|text|bg)[\w-]*)/g;
let inlineStyles = 0;
let componentRgba = 0; // #391/#448 ratchet: rgb/hsl image-scrim shadows only
let inlineNumeric = 0; // #448 ratchet, design-preview files whitelisted below
for (const file of walk("client/src/components").filter((f) => f.endsWith(".tsx"))) {
  const raw = readFileSync(join(root, file), "utf8");
  inlineStyles += (raw.match(/style=\{\{/g) ?? []).length;
  componentRgba += (raw.match(/\b(?:rgb|hsl)a?\(/g) ?? []).length;
  // BootErrorBoundary whitelisted too: crash fallback must
  // carry inline styles when the stylesheet itself broke.
  if (!/\/(UiPreview|UiTokensTab|UiDesign|BootErrorBoundary)\.tsx$/.test(file)) inlineNumeric += (raw.match(/\b(?:fontSize|borderRadius|padding|margin)(?:Top|Bottom|Left|Right|Inline|Block)?\s*:\s*"?-?\d/g) ?? []).length;
  const text = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const compHex = hexHits(text);
  if (compHex.length > 0) problems.push(`${file}: ${compHex.length} 处原始色值（如 ${compHex[0]}），改用 var(--…) 令牌或 lib/tokens.ts 的 CONTENT_* 常量`);
  for (const m of text.matchAll(SEMANTIC_COLOR_RE)) {
    if (!COLOR_REGISTRY.has(m[1] ?? "")) {
      problems.push(`${file}: 语义色工具类 ${m[0]} 未在 tokens.css 注册 --color-${m[1]}（Tailwind 会静默丢弃）`);
    }
  }
  for (const [pattern, hint] of BANNED_COMPONENT) {
    const hits = text.match(pattern) ?? [];
    if (hits.length > 0) {
      problems.push(`${file}: ${hits.length} 处${hint}（如 ${hits[0]}）`);
    }
  }
}
// Inline-style ratchet: remains dynamic by design; only lowered.
const INLINE_STYLE_MAX = 168; // #382 measured, only down
if (componentRgba > 7) {
  problems.push(`组件层原始 rgb/hsl ${componentRgba} 处超过棘轮 7：改用主题令牌（--selection/--overlay/--snap-guide…）`);
}
const INLINE_NUMERIC_MAX = 7; // #448 measured: canvas-world labels + card label geometry
if (inlineNumeric > INLINE_NUMERIC_MAX) {
  problems.push(`组件内联数值字号/圆角/间距 ${inlineNumeric} 处超过棘轮 ${INLINE_NUMERIC_MAX}：改用令牌阶梯（设计预览白名单除外）`);
}
if (inlineStyles > INLINE_STYLE_MAX) problems.push(`组件内联样式 ${inlineStyles} 处超过棘轮 ${INLINE_STYLE_MAX}：静态值进组件类，内联只留动态值`);

// Lib layer: hex legitimate only in token mirror/catalogue/export templates (allowlist); elsewhere ratcheted.
const LIB_HEX_ALLOWLIST = new Set([
  "client/src/lib/tokens.ts", // JS token mirror
  "client/src/lib/ui-design.ts", // UI-design token catalogue
  "client/src/lib/shot-list-print.ts", // export template
  "client/src/lib/ui-tokens-export.ts", // export template
  "client/src/lib/anim-export.ts", // export template
]);
const LIB_HEX_MAX = 16; // #448: 3-8 digit scope, measured 16 (incl. short #fff in export templates); only down
let libHex = 0;
const libHexFiles = [];
for (const file of walk("client/src/lib").filter((f) => /\.tsx?$/.test(f))) {
  if (LIB_HEX_ALLOWLIST.has(file)) continue;
  const hits = hexHits(readFileSync(join(root, file), "utf8"));
  if (hits.length > 0) libHexFiles.push(`${file} ${hits.length}`);
  libHex += hits.length;
}
if (libHex > LIB_HEX_MAX) {
  problems.push(
    `lib 层原始色值 ${libHex} 处超过棘轮 ${LIB_HEX_MAX}（${libHexFiles.join("、")}）：改引 lib/tokens 常量，不要新增硬编码色`,
  );
}

// Icon sizes (#545): ICON_SIZE ladder badge11/xs13/sm15/md17/lg22/xl24; off-ladder ratcheted to zero.
const SIZE_ALLOWLIST = new Set([
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 26, 28, 32, 36, 40, 44,
]);
const OFF_LADDER_ICON_SIZES = new Set([10, 12, 14, 16, 18, 19, 20, 26]);
const OFF_LADDER_MAX = 0; // #545: badge/xl named, all off-ladder sites migrated
let offLadder = 0;
for (const file of walk("client/src").filter((f) => f.endsWith(".tsx"))) {
  const text = readFileSync(join(root, file), "utf8");
  for (const m of text.matchAll(/size=\{(\d+)\}/g)) {
    const size = Number(m[1]);
    if (!SIZE_ALLOWLIST.has(size)) {
      problems.push(
        `${file}: size={${size}} 不在尺寸白名单内，图标走 ICON_SIZE 阶梯（13/15/17/22）`,
      );
    } else if ([11, 13, 15, 17, 22, 24].includes(size)) {
      problems.push(`${file}: size={${size}} 阶梯值须写 ICON_SIZE 令牌（#415/#545）`);
    } else if (OFF_LADDER_ICON_SIZES.has(size)) {
      offLadder += 1;
    }
  }
}
if (offLadder > OFF_LADDER_MAX) {
  problems.push(
    `阶梯外图标尺寸 ${offLadder} 处超过棘轮 ${OFF_LADDER_MAX}：新图标用 ICON_SIZE 阶梯（badge/xs/sm/md/lg/xl）`,
  );
}

// Hooks/App/main hex (token-scope round): the component scan
// used to stop at components/, so the crash screen in
// main.tsx and hook defaults (brush colour, export backdrop)
// could drift from tokens.css silently. Zero tolerance now:
// colours come from lib/tokens CONTENT_* constants.
for (const file of [
  ...walk("client/src/hooks").filter((f) => /\.tsx?$/.test(f)),
  "client/src/App.tsx",
  "client/src/main.tsx",
]) {
  const hits = hexHits(readFileSync(join(root, file), "utf8"));
  if (hits.length > 0) {
    problems.push(
      `${file}: ${hits.length} 处原始色值（如 ${hits[0]}），改引 lib/tokens 的 CONTENT_* 常量，不要硬编码主题色`,
    );
  }
}

checkSpacingAndContrast(problems, stylesDir);

if (problems.length > 0) {
  console.error("令牌覆盖未通过：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`令牌覆盖通过：tokens.css 定义 ${tokenCount} 个色值，样式与组件层无原始色/任意 px/裸层级/裸时长，内联样式 ${inlineStyles}/${INLINE_STYLE_MAX}（仅动态值），lib 原始色 ${libHex}/${LIB_HEX_MAX}，阶梯外图标尺寸 ${offLadder}/${OFF_LADDER_MAX}`);

// Style layering: cascade order, tokens values-only, motion compositor-only.
/** @param {string} name */ const readStyle = (name) => readFileSync(join(stylesDir, name), "utf8");
const layerProblems = [];
const indexCss = readStyle("index.css");
const order = ["tokens.css", "base.css", "motion.css", "components-utilities.css", "components-dialogs.css", "components-controls.css", "components-chrome.css", "components-forms.css", "chrome.css", "glass.css", "a11y.css"];
const positions = order.map((name) => indexCss.indexOf(`./${name}`));
if (positions.some((pos) => pos < 0) || positions.some((pos, i) => i > 0 && pos < (positions[i - 1] ?? 0))) {
  layerProblems.push("index.css 导入顺序必须是 tokens -> base -> motion -> components-* -> chrome -> timeline -> glass -> a11y（glass 关 backdrop、a11y forced-colors 须靠后）");
}
// #453: imported set must equal registered order; new sheets register here.
const imported = [...indexCss.matchAll(/@import "\.\/([\w-]+\.css)"/g)].map((m) => m[1]);
if (imported.join(",") !== order.join(",")) {
  layerProblems.push(`index.css 导入集合与层序清单不一致：导入 [${imported.join(", ")}]，清单 [${order.join(", ")}]，新增样式文件须登记层序`);
}
const tokensCss = readStyle("tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");
if (/(^|\n)\s*\.[a-zA-Z][\w-]*\s*[,{]/.test(tokensCss)) {
  layerProblems.push("tokens.css 只能定义变量，不能写类选择器（组件样式去 components-*.css）");
}
if (/@keyframes/.test(readStyle("base.css"))) {
  layerProblems.push("base.css 不能定义 @keyframes（动画去 motion.css）");
}
const motionCss = readStyle("motion.css").replace(/\/\*[\s\S]*?\*\//g, "");
const BANNED_ANIMATED = /\b(width|height|top|left|right|bottom|margin|padding|font-size)\s*:/;
for (const block of motionCss.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g)) {
  if (BANNED_ANIMATED.test(block[2] ?? "")) {
    layerProblems.push(`motion.css @keyframes ${block[1]} 动画了布局属性，只允许 transform/opacity/box-shadow`);
  }
}
if (layerProblems.length > 0) {
  console.error("样式分层未通过：");
  for (const p of layerProblems) console.error("  " + p);
  process.exit(1);
}
console.log("样式分层通过：导入顺序、令牌纯净、动画属性合规");
