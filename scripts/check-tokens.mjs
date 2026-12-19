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
