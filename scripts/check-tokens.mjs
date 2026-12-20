// Design-token coverage gate (v1.2.0, completed v1.6.29): raw
// colour / type / radius values may only live in
// styles/tokens.css (CSS tokens) and lib/tokens.ts (JS mirror:
// card palette, swatch chrome, stored-content defaults).
// Components reference var(--…) / token utilities
// (text-caption, rounded-card, shadow-md); stylesheets other
// than tokens.css reference var(--…) for colour, font-size,
// border-radius and shadow. No allowlist left.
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
];
for (const file of walk("client/src/components").filter((f) => f.endsWith(".tsx"))) {
  const text = readFileSync(join(root, file), "utf8");
  for (const [pattern, hint] of BANNED_COMPONENT) {
    const hits = text.match(pattern) ?? [];
    if (hits.length > 0) {
      problems.push(`${file}: ${hits.length} 处${hint}（如 ${hits[0]}）`);
    }
  }
}

if (problems.length > 0) {
  console.error("令牌覆盖未通过：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`令牌覆盖通过：tokens.css 定义 ${tokenCount} 个色值，样式与组件层无原始色/任意字号`);

// Style layering gate (v1.2.7 样式分层检查): the cascade order in
// index.css is tokens -> base -> motion -> components -> chrome;
// tokens.css holds values only (no class selectors), base.css
// holds no keyframes, and motion.css keyframes animate only
// compositor-friendly properties (transform/opacity/box-shadow),
// which older Android WebViews handle without jank.
const readStyle = (name) => readFileSync(join(stylesDir, name), "utf8");
const layerProblems = [];
const indexCss = readStyle("index.css");
const order = ["tokens.css", "base.css", "motion.css", "components.css", "chrome.css"];
const positions = order.map((name) => indexCss.indexOf(`./${name}`));
if (positions.some((pos) => pos < 0) || positions.some((pos, i) => i > 0 && pos < positions[i - 1])) {
  layerProblems.push("index.css 导入顺序必须是 tokens -> base -> motion -> components -> chrome");
}
const tokensCss = readStyle("tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");
if (/(^|\n)\s*\.[a-zA-Z][\w-]*\s*[,{]/.test(tokensCss)) {
  layerProblems.push("tokens.css 只能定义变量，不能写类选择器（组件样式去 components.css）");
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
