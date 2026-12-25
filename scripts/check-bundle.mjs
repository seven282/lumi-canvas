// Performance budget gate: first-paint bundle sizes. Exceeding one means remove weight, not raise silently.
// Platform fact: SDK buildClient has no code-splitting and Bun inlines dynamic import() into the single
// bundle, so lazy dialogs cannot shrink first paint; weight is fought by deleting/deduping, moving heavy
// work to Worker/CDN (Lottie precedent), and moving specs from JS class strings into CSS. Budget step
// history lives in CHANGELOG; exact current pin in tests/optimize-146, older rounds guard caps.
// Skips only with BUNDLE_BUDGET_SKIP=1 declared in CI (GitHub CI cannot install file: deps to build);
// a missing build without that declaration fails (review item 11).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const root = new URL("..", import.meta.url).pathname;
const assetsDir = join(root, "client/dist/assets");
// Raw budgets: ratchet down when dedup wins; small steps up only for feature adds with no dead
// block left to displace, noted in CHANGELOG. Down only from each step.
// v1.7.14 editor/preview deletion measured JS 1,507,011B, CSS 107,703B.
const BUDGET = { js: 1_520_000, css: 110_000, total: 1_630_000 };
// Gzip budgets (review item 18): what the phone actually downloads/parses over the wire, ratcheted
// like BUDGET — new weight must displace old weight. v1.7.10 small step (js 542->544KB, total
// 563.5->565KB): fresh platform build after a -6,096B source dedup measures JS gzip 543,301B;
// audit found no dead block left to displace and bundle composition is platform-owned (single
// bundle + SDK injection). Raw budgets and the source budget were NOT raised; CSS gzip unchanged.
const GZIP_BUDGET = { js: 500_000, css: 21_000, total: 521_000 }; // v1.7.14 measured gzip JS 491,251B, CSS 20,201B

/** @param {number} n */ const fmt = (n) => `${(n / 1024).toFixed(0)}KB`;

// Per-directory source report: where the single bundle's weight
// lives, so a budget failure points at a directory instead of a
// mystery. Printed always (also in CI without a build).
/** @param {string} dir @returns {number} */ function dirBytes(dir) {
  let total = 0;
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    total += entry.isDirectory() ? dirBytes(rel) : statSync(join(root, rel)).size;
  }
  return total;
}
const reportDirs = [
  "client/src/components",
  "client/src/hooks",
  "client/src/lib",
  "client/src/styles",
  "server/src",
];
console.log(
  "源码体积报表：" +
    reportDirs.map((d) => `${d.replace("client/src/", "")} ${fmt(dirBytes(d))}`).join(" · "),
);
const libFiles = readdirSync(join(root, "client/src/lib"))
  .map((name) => [name, statSync(join(root, "client/src/lib", name)).size])
  .sort((a, b) => Number(b[1]) - Number(a[1]))
  .slice(0, 5);
console.log(
  "lib 最大文件：" + libFiles.map(([n, s]) => `${n} ${fmt(Number(s))}`).join(" · "),
);
// Module-size Top 10 across client/src (bundle round): the
// SDK build inlines dynamic import() into one bundle, so
// first-paint weight is fought by deleting/deduping the
// heaviest modules and moving heavy work to Worker/CDN
// (Lottie precedent), not by lazy chunks. The Top list is
// printed every run so weight regressions name their file;
// gzip budgets above only ever ratchet down.
/** @param {string} dir @returns {string[]} */ function walkFiles(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walkFiles(rel) : [rel];
  });
}
const topModules = walkFiles("client/src")
  .filter((f) => /\.(ts|tsx|css)$/.test(f))
  .map((f) => [f.replace("client/src/", ""), statSync(join(root, f)).size])
  .sort((a, b) => Number(b[1]) - Number(a[1]))
  .slice(0, 10);
console.log(
  "模块体积 Top10：" +
    topModules.map(([n, s]) => `${n} ${fmt(Number(s))}`).join(" · "),
);

if (!existsSync(assetsDir)) {
  // Review 145: CI cannot build (file: dependencies), so the
  // bundle budget used to skip wholesale. Instead validate a
  // source-size approximation: client/src total bytes, set
  // from the 2026-12-20 measurement (2,690,541B) + ~1% margin,
  // ratcheted down like BUDGET. Without the explicit skip
  // declaration CI still fails (review item 11).
  if (process.env.CI && process.env.BUNDLE_BUDGET_SKIP !== "1") {
    console.error(
      "性能预算未通过：CI 环境无构建产物且 workflow 未显式声明 BUNDLE_BUDGET_SKIP=1，不静默跳过",
    );
    process.exit(1);
  }
  const SOURCE_BUDGET = 2_670_000; // down only; v1.7.14 editor/preview deletion ratcheted it down
  const sourceBytes = dirBytes("client/src");
  if (sourceBytes > SOURCE_BUDGET) {
    console.error(
      `源码体积预算未通过：client/src ${fmt(sourceBytes)} 超预算 ${fmt(SOURCE_BUDGET)}（CI 无构建产物时的近似预算，删死代码/重复词条而不是抬预算）`,
    );
    process.exit(1);
  }
  console.log(
    `源码体积预算通过：client/src ${fmt(sourceBytes)}/${fmt(SOURCE_BUDGET)}` +
      (process.env.CI
        ? "（CI 无构建产物，近似校验；真实包预算由本地/pre-commit 门禁守）"
        : "（无本地构建产物，近似校验）"),
  );
  process.exit(0);
}
let js = 0;
let css = 0;
let jsGzip = 0;
let cssGzip = 0;
for (const name of readdirSync(assetsDir)) {
  const path = join(assetsDir, name);
  const size = statSync(path).size;
  if (name.endsWith(".js")) {
    js += size;
    jsGzip += gzipSync(readFileSync(path), { level: 9 }).length;
  }
  if (name.endsWith(".css")) {
    css += size;
    cssGzip += gzipSync(readFileSync(path), { level: 9 }).length;
  }
}
const total = js + css;
const totalGzip = jsGzip + cssGzip;
const problems = [];
if (js > BUDGET.js) problems.push(`JS ${fmt(js)} 超预算 ${fmt(BUDGET.js)}`);
if (css > BUDGET.css) problems.push(`CSS ${fmt(css)} 超预算 ${fmt(BUDGET.css)}`);
if (total > BUDGET.total) problems.push(`合计 ${fmt(total)} 超预算 ${fmt(BUDGET.total)}`);
if (jsGzip > GZIP_BUDGET.js)
  problems.push(`JS gzip ${fmt(jsGzip)} 超预算 ${fmt(GZIP_BUDGET.js)}`);
if (cssGzip > GZIP_BUDGET.css)
  problems.push(`CSS gzip ${fmt(cssGzip)} 超预算 ${fmt(GZIP_BUDGET.css)}`);
if (totalGzip > GZIP_BUDGET.total)
  problems.push(`合计 gzip ${fmt(totalGzip)} 超预算 ${fmt(GZIP_BUDGET.total)}`);
if (problems.length > 0) {
  console.error("性能预算未通过：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(
  `性能预算通过：JS ${fmt(js)}/${fmt(BUDGET.js)}（gzip ${fmt(jsGzip)}/${fmt(GZIP_BUDGET.js)}），CSS ${fmt(css)}/${fmt(BUDGET.css)}（gzip ${fmt(cssGzip)}/${fmt(GZIP_BUDGET.css)}）`,
);
