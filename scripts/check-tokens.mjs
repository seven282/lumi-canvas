// Design-token coverage gate (v1.2.0; colour/type/radius
// completed v1.6.29; spacing/layer/motion/inline completed
// v1.6.30): raw values may only live in styles/tokens.css
// (CSS tokens) and lib/tokens.ts (JS mirror: card palette,
// swatch chrome, stored-content defaults, CANVAS_Z, DUR_MS).
// Components reference var(--…) / token utilities
// (text-caption, rounded-card, shadow-md, z-panel, trans);
// stylesheets other than tokens.css reference var(--…) for
// colour, font-size, border-radius, shadow, z-index and
// durations. Proportion arbitrary values (max-h-[68%],
// h-[50vh], aspect-[4/3], em-scaled card text) are layout
// ratios, not spacing, and stay legal; px arbitrary values
// do not. No allowlist left.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const stylesDir = join(root, "client/src/styles");

let tokenCount = 0;
const problems = [];
for (const name of readdirSync(stylesDir).filter((f) => f.endsWith(".css"))) {
  const text = readFileSync(join(stylesDir, name), "utf8");
  const hexes = text.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
  if (name === "tokens.css") {
    tokenCount = hexes.length;
    continue;
  }
  if (hexes.length > 0) {
    problems.push(
      `${name}: ${hexes.length} 处原始色值，改用 styles/tokens.css 里的 var(--…)`,
    );
  }
  // Literal type/radius/shadow sizes belong to the token scale.
  for (const m of text.matchAll(/\b(font-size|border-radius):\s*([0-9.]+px)/g)) {
    problems.push(`${name}: ${m[1]}: ${m[2]} 是字面值，改用 var(--text-…) / var(--radius-…)`);
  }
  for (const m of text.matchAll(/\bbox-shadow:\s*([^;]*\brgba?\([^;]*);/g)) {
    problems.push(`${name}: box-shadow 含原始色 ${m[1].trim()}，改用 var(--shadow-…)`);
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

// Component layer (v1.6.29): no raw hex, no Tailwind palette
// colours, no arbitrary font sizes, no rounded-2xl/3xl (the
// radius scale tops out at xl; cards are rounded-card).
function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}
const BANNED_COMPONENT = [
  [/#[0-9a-fA-F]{6}\b/g, "原始色值，改用 var(--…) 令牌或 lib/tokens.ts 的 CONTENT_* 常量"],
  [
    /\b(?:bg|text|border|ring|fill|stroke|from|to|via)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d+)?(?:\/\d+)?\b/g,
    "Tailwind 调色板色，改用语义令牌（--danger/--success/--on-solid/--overlay…）",
  ],
  [/\btext-\[\d+(?:\.\d+)?px\]/g, "任意字号，改用字号阶梯（text-caption/label/body/title…）"],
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
let inlineStyles = 0;
for (const file of walk("client/src/components").filter((f) => f.endsWith(".tsx"))) {
  const text = readFileSync(join(root, file), "utf8");
  inlineStyles += (text.match(/style=\{\{/g) ?? []).length;
  for (const [pattern, hint] of BANNED_COMPONENT) {
    const hits = text.match(pattern) ?? [];
    if (hits.length > 0) {
      problems.push(`${file}: ${hits.length} 处${hint}（如 ${hits[0]}）`);
    }
  }
}
// Inline-style ratchet (v1.6.30): what remains is dynamic by
// design (card geometry, user/design colours, progress widths,
// stagger delays, preview rendering). Only ever lowered.
const INLINE_STYLE_MAX = 170; // review 161: measured 160 after UiPreview/empty-state migration
if (inlineStyles > INLINE_STYLE_MAX) {
  problems.push(
    `组件内联样式 ${inlineStyles} 处超过棘轮 ${INLINE_STYLE_MAX}：静态值进组件类，内联只留动态值`,
  );
}

// Lib layer (review item 32): raw hex in lib bypassed this
// gate entirely and fallback values drifted from tokens.css.
// Hex is legitimate data in the token mirror, the UI-design
// token catalogue and export templates (stored-content
// colours must stay literal); everywhere else it is ratcheted
// — migrate to lib/tokens CONTENT_* / LIGHT_TOKEN_FALLBACK
// instead of adding more. Measured 69 when this landed; cap
// carries a small margin for in-flight parallel work.
const LIB_HEX_ALLOWLIST = new Set([
  "client/src/lib/tokens.ts", // JS token mirror
  "client/src/lib/ui-design.ts", // UI-design token catalogue
  "client/src/lib/shot-list-print.ts", // export template
  "client/src/lib/ui-tokens-export.ts", // export template
  "client/src/lib/anim-export.ts", // export template
]);
const LIB_HEX_MAX = 15; // review 161: measured 5 (export-template CSS in core/lottie) after CONTENT_* migration
let libHex = 0;
const libHexFiles = [];
for (const file of walk("client/src/lib").filter((f) => /\.tsx?$/.test(f))) {
  if (LIB_HEX_ALLOWLIST.has(file)) continue;
  const hits = readFileSync(join(root, file), "utf8").match(/#[0-9a-fA-F]{6}\b/g) ?? [];
  if (hits.length > 0) libHexFiles.push(`${file} ${hits.length}`);
  libHex += hits.length;
}
if (libHex > LIB_HEX_MAX) {
  problems.push(
    `lib 层原始色值 ${libHex} 处超过棘轮 ${LIB_HEX_MAX}（${libHexFiles.join("、")}）：改引 lib/tokens 常量，不要新增硬编码色`,
  );
}

// Icon sizes (review item 31): ICON_SIZE ladder is 13/15/17/22
// (measured mainstream). size={n} values are frozen to the
// measured set — a new value needs a ladder decision, not a
// one-off — and legacy off-ladder icon sizes (12/14/16/18/19/
// 20, measured 210) are ratcheted down. Larger values are
// avatar/button/spinner geometry. Cap carries margin for
// in-flight parallel work; recalibrate at merge.
const SIZE_ALLOWLIST = new Set([
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 26, 28, 32, 36, 40, 44,
]);
const OFF_LADDER_ICON_SIZES = new Set([12, 14, 16, 18, 19, 20]);
const OFF_LADDER_MAX = 16; // review 161: measured 6, all in parallel-edited files; ladder normalised elsewhere
let offLadder = 0;
for (const file of walk("client/src").filter((f) => f.endsWith(".tsx"))) {
  const text = readFileSync(join(root, file), "utf8");
  for (const m of text.matchAll(/size=\{(\d+)\}/g)) {
    const size = Number(m[1]);
    if (!SIZE_ALLOWLIST.has(size)) {
      problems.push(
        `${file}: size={${size}} 不在尺寸白名单内，图标走 ICON_SIZE 阶梯（13/15/17/22）`,
      );
    } else if (OFF_LADDER_ICON_SIZES.has(size)) {
      offLadder += 1;
    }
  }
}
if (offLadder > OFF_LADDER_MAX) {
  problems.push(
    `阶梯外图标尺寸 ${offLadder} 处超过棘轮 ${OFF_LADDER_MAX}：新图标用 ICON_SIZE 阶梯值（13/15/17/22）`,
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
  const hits = readFileSync(join(root, file), "utf8").match(/#[0-9a-fA-F]{6}\b/g) ?? [];
  if (hits.length > 0) {
    problems.push(
      `${file}: ${hits.length} 处原始色值（如 ${hits[0]}），改引 lib/tokens 的 CONTENT_* 常量，不要硬编码主题色`,
    );
  }
}

// CSS spacing literals (spacing-token round): tokens.css
// declares --spacing:4px 4pt grid, but component/chrome/base
// stylesheets still carry raw px in padding/margin/gap/size/
// position declarations (measured 156 literals when this
// landed, tokens.css excluded). Ratcheted only down: new
// spacing uses calc(var(--spacing)*n) or a registered
// optical-correction comment.
{
  const SPACING_PX_MAX = 156;
  let spacingPx = 0;
  for (const name of readdirSync(stylesDir).filter(
    (f) => f.endsWith(".css") && f !== "tokens.css",
  )) {
    const bare = readFileSync(join(stylesDir, name), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    for (const m of bare.matchAll(
      /\b(?:padding|margin|gap|row-gap|column-gap|inset|top|left|right|bottom|width|height|min-width|min-height|max-width|max-height)\s*:[^;]*/g,
    )) {
      spacingPx += (m[0].match(/\d+(?:\.\d+)?px/g) ?? []).filter(
        (v) => Number.parseFloat(v) !== 0,
      ).length;
    }
  }
  if (spacingPx > SPACING_PX_MAX) {
    problems.push(
      `CSS 间距/尺寸 px 字面 ${spacingPx} 处超过棘轮 ${SPACING_PX_MAX}：改用 calc(var(--spacing)*n) 4pt 网格，光学校正须注释理由`,
    );
  }
}

if (problems.length > 0) {
  console.error("令牌覆盖未通过：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`令牌覆盖通过：tokens.css 定义 ${tokenCount} 个色值，样式与组件层无原始色/任意 px/裸层级/裸时长，内联样式 ${inlineStyles}/${INLINE_STYLE_MAX}（仅动态值），lib 原始色 ${libHex}/${LIB_HEX_MAX}，阶梯外图标尺寸 ${offLadder}/${OFF_LADDER_MAX}`);

// Style layering gate (v1.2.7 样式分层检查): the cascade order in
// index.css is tokens -> base -> motion -> components -> chrome;
// tokens.css holds values only (no class selectors), base.css
// holds no keyframes, and motion.css keyframes animate only
// compositor-friendly properties (transform/opacity/box-shadow),
// which older Android WebViews handle without jank.
const readStyle = (name) => readFileSync(join(stylesDir, name), "utf8");
const layerProblems = [];
const indexCss = readStyle("index.css");
const order = [
  "tokens.css", "base.css", "motion.css",
  "components-utilities.css", "components-dialogs.css",
  "components-controls.css", "components-chrome.css",
  "components-forms.css", "chrome.css",
];
const positions = order.map((name) => indexCss.indexOf(`./${name}`));
if (positions.some((pos) => pos < 0) || positions.some((pos, i) => i > 0 && pos < positions[i - 1])) {
  layerProblems.push("index.css 导入顺序必须是 tokens -> base -> motion -> components-* -> chrome");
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
