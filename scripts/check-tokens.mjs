// Design-token coverage gate (v1.2.0): raw hex colours in CSS may
// only live in styles/tokens.css (the token definitions). Other
// stylesheets reference var(--…). The small allowlist below is
// shadow/overlay literals that predate the gate; it only shrinks.
// (TSX colour-picker swatches are data, not styling, and exempt.)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const stylesDir = join(root, "client/src/styles");
const ALLOWLIST = {
  "components.css": 5,
  "chrome.css": 2,
};

let tokenCount = 0;
const problems = [];
for (const name of readdirSync(stylesDir).filter((f) => f.endsWith(".css"))) {
  const text = readFileSync(join(stylesDir, name), "utf8");
  const hexes = text.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
  if (name === "tokens.css") {
    tokenCount = hexes.length;
    continue;
  }
  const allowed = ALLOWLIST[name] ?? 0;
  if (hexes.length > allowed) {
    problems.push(
      `${name}: ${hexes.length} 处原始色值超过上限 ${allowed}，改用 styles/tokens.css 里的 var(--…)`,
    );
  }
}

if (problems.length > 0) {
  console.error("令牌覆盖未通过：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`令牌覆盖通过：tokens.css 定义 ${tokenCount} 个色值，其余样式表无新增原始色值`);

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
