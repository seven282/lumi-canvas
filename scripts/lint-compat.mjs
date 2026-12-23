// Old-WebView compat + touch-target gates (review18
// #585/#601/#602/#604): container units banned, transform
// utilities need classic fallbacks, coarse hit areas 44px.
import { readdirSync } from "node:fs";
/** @param {{root:string,readSrc:(f:string)=>string,clientFiles:string[],clientText:string,ratchet:(r:string,n:number,cap:number,d:string)=>void,count:(t:string,re:RegExp)=>number,fail:(f:string,l:number,r:string,d:string)=>void}} ctx */
export function checkCompat({ root, readSrc, clientFiles, clientText, ratchet, count, fail }) {
  ratchet("container-units", count(clientText, /\d*\.?\d+cq[wh]\b|container-type\s*:/g), 0,
    "禁用容器查询单位 cqw/cqh/container-type，旧 WebView 会整条失效，改 JS 量测");
  ratchet("transform-variant", count(clientText,
    /(?:hover|focus|active|sm|md|lg|dark):-?(?:translate|rotate|scale)-|(?:translate|rotate|scale)-\[/g), 0,
    "变体/任意值 transform 工具类无经典回退，改内联 transform");
  // v1.7.4 new-API audit: guarded paths live in lib/compat;
  // direct use elsewhere reintroduces old-WebView crashes.
  const outsideCompat = clientFiles
    .filter((f) => f !== "client/src/lib/compat.ts").map(readSrc).join("\n");
  ratchet("compat-direct-api", count(outsideCompat,
    /navigator\.clipboard|\.setPointerCapture\(|new ResizeObserver/g), 0,
    "clipboard/setPointerCapture/ResizeObserver 直用无守卫，改 lib/compat helper");
  ratchet("compat-new-api", count(outsideCompat,
    /Intl\.Segmenter|structuredClone|findLast|toSorted|toReversed|toSpliced|Object\.hasOwn|Promise\.withResolvers|replaceChildren|showModal|CSS\.supports|OffscreenCanvas|AbortSignal\.(timeout|any)|\.replaceAll\(/g), 0,
    "新 API 旧 WebView 缺失即崩，先在 lib/compat 加特性检测+回退再用");
  const baseCss = readSrc("client/src/styles/base.css");
  const used = new Set();
  for (const file of clientFiles.filter((f) => f.endsWith(".tsx")))
    for (const m of readSrc(file).matchAll(/-?translate-[xy]-[A-Za-z0-9/]+|-?rotate-\d+|scale-\d+/g))
      used.add(m[0]);
  for (const token of used) {
    const selector = `.${token.replace("/", "\\/")}`;
    const prop = token.includes("translate") ? "translate: none"
      : token.includes("rotate") ? "rotate: none" : "scale: none";
    const at = baseCss.indexOf(`${selector} {`);
    const rule = at === -1 ? "" : baseCss.slice(at, baseCss.indexOf("}", at));
    if (!rule.includes(prop) || !rule.includes("transform:"))
      fail("client/src/styles/base.css", 0, "translate-compat",
        `${token} 在 tsx 使用但 base.css 无经典 transform 回退（须含「${prop}」）`);
  }
  const styles = ["components-forms", "chrome"]
    .map((n) => readSrc(`client/src/styles/${n}.css`)).join("\n");
  /** @type {[string,string][]} */ const TOUCH_RULES = [
    [".ui-slider, .ui-slider-dense { height: var(--touch); }", "Slider 粗指针命中高 44px"],
    [".ai-sheet .ai-cb { width: var(--touch);", "AI 头部图标钮粗指针宽 44px"],
  ];
  for (const [needle, detail] of TOUCH_RULES) if (!styles.includes(needle))
    fail("client/src/styles", 0, "touch-target-44", `缺少${detail}规则（${needle}）`);
  // #612: repo root holds only known project files; stray
  // debug residue (the old "=360") fails instead of shipping.
  const ROOT_OK = new Set(["AGENTS.md", "CHANGELOG.md", "CONTRIBUTING.md",
    "DATA-PLAN.md", "LICENSE", "LICENSE-COMMERCIAL.md", "NOTICE", "README.md",
    "README.en.md", "SECURITY.md", "TEST-REPORT.md", "VERSION", "bun.lock",
    "bunfig.toml", "icon.webp", "package.json", "space.json",
    "tsconfig.base.json", "audits", "blobs", "client", "docs", "drizzle",
    "node_modules", "scripts", "server", "tests", "vendor"]);
  for (const name of readdirSync(root)) {
    if (name.startsWith(".") || name.startsWith("app.db")) continue;
    if (!ROOT_OK.has(name))
      fail(name, 0, "root-whitelist", `根目录未登记文件 ${name}，调试残留请删除，新文件先登记白名单`);
  }
}
