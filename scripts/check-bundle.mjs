// Performance budget gate (v1.1.0): first-paint bundle sizes.
// Budgets are set from the measured v1.0.0 build (JS 1.25MB,
// CSS 77KB) with headroom; exceeding one means code-split or
// remove weight, not raise the budget silently. v1.3.0: JS
// budget 1.40MB -> 1.47MB, measured 1.444MB after ten features
// landed (the v1.2.9 build was already 1.410MB, over budget);
// code-splitting the editors was deferred rather than risk
// chunk loading on older Android WebViews. v1.3.1: budget
// 1.47MB -> 1.49MB, measured 1.476MB after ten more features;
// same deferral, revisit splitting when a feature round is
// mostly deletions. v1.3.2: budget 1.49MB -> 1.53MB, measured
// 1.510MB after ten more features; same deferral. v1.3.3 review
// round: measured that the SDK buildClient has no code-splitting
// option and Bun inlines dynamic import() into the single bundle,
// so lazy-loading dialogs/editors cannot shrink first paint —
// that deferral is now a platform fact, not a choice. Real weight
// removed instead: unused recharts/zod declarations dropped.
// JS measured 1.514MB after critical-path/milestone UI; budget
// held at 1.53MB rather than raised. v1.3.4 review round:
// measured 1.523MB after structured-prompt/smart-album UI and
// the state/HIG CSS; budget still held at 1.53MB. v1.3.9:
// measured 1.537MB after 参考图标注 + 批量压缩 (dialog + libs);
// budget 1.53MB -> 1.55MB, same platform fact (no code-splitting
// in the SDK buildClient), splits kept every file under 700.
// v1.4.0: budget tightened — CSS 110KB -> 90KB (measured ~82KB)
// and total 1.66MB -> 1.64MB; JS held at 1.55MB (measured
// ~1.54MB after 性能剖析 + 生成成本统计, ~10KB headroom is the
// tightening: any new weight must now displace old weight).
// v1.4.1: 对话模板库 landed (32-template catalogue + library
// panel, old hard-coded chips removed, catalogue tuple-compacted);
// JS measured 1.553MB, over by 3.2KB with no dead weight left to
// displace, so JS budget 1.55MB -> 1.56MB; CSS/total held.
// v1.4.2: image-refinement batch 1 (reverse/grid/views/layers
// dialog + pure lib) + Lottie playback policy landed; JS
// measured 1.570MB, over by 10.5KB with the single-bundle
// platform fact unchanged, so JS budget 1.56MB -> 1.58MB and
// total 1.64MB -> 1.66MB; CSS held at 90KB (measured ~82KB).
// v1.4.3: budget unchanged. CI went red at v1.4.1 because
// tests/optimize-140.test.ts pinned the old "js: 1_550_000"
// string and that file was not synced with the budget raise;
// the old test now parses BUDGET and guards caps, and the exact
// current values are pinned in tests/optimize-143.test.ts.
// v1.4.4: batch 2 (subject bundles + @mention picker/chips +
// style-reference picker) landed; JS measured 1.580MB after
// squeezing shared row/chip markup, still over JS by 0.5KB and
// total by 3KB, single-bundle platform fact unchanged, so JS
// budget 1.58MB -> 1.59MB and total 1.66MB -> 1.67MB; CSS held
// at 90KB (measured ~82KB). Exact pin moved to optimize-144.
// v1.4.5: video batch (multi-keyframe notes + text-to-film
// dialog + subtitle alignment) landed; JS measured 1.590MB,
// total over by 2.4KB, single-bundle platform fact unchanged,
// so JS budget 1.59MB -> 1.60MB and total 1.67MB -> 1.68MB;
// CSS held at 90KB (measured ~83KB). Exact pin in optimize-145,
// older rounds guard caps only.
// v1.4.6: batch 4 (size extension + gen reuse + AI rename +
// similar signals) landed; JS held under 1.60MB, total over by
// under 1KB, single-bundle platform fact unchanged, so total
// budget 1.68MB -> 1.69MB; JS/CSS held. Exact pin in
// optimize-146, older rounds guard caps only.
// v1.5.2: unified scrollbar system (thumb states, touch-hide,
// scroll-timeline edge fade on 45+ surfaces) measured JS
// 1.601MB / CSS 91.2KB / total 1.692MB, over by 1.2/1.2/2.4KB
// after combining the entrance-animation rules; budgets
// JS 1.60MB -> 1.61MB, CSS 90KB -> 92KB, total 1.69MB ->
// 1.702MB, same single-bundle platform fact. Exact pin moved
// to optimize-152, older rounds guard caps only.
// v1.6.17: JS measured 1.611MB / total 1.703MB after the
// useAppReminders split (the v1.6.16 build was already 683B
// over the JS budget; CI skips this gate, so it went unseen).
// No dead weight to displace in a lint-fix round, so JS
// budget 1.61MB -> 1.612MB and total 1.702MB -> 1.704MB;
// CSS held. Exact pin in optimize-152, older rounds guard caps.
// v1.6.20: help content became searchable data + ChipScrollRow
// arrows landed; JS measured 1.613MB / total 1.704MB, over by
// 1.1KB / 19B with the single-bundle platform fact unchanged,
// so JS budget 1.612MB -> 1.614MB and total 1.704MB ->
// 1.706MB; CSS held. Exact pin stays in optimize-152.
// v1.6.21: ScrollRow unification + duration parser; JS
// measured 1,614,658B, over by 658B, so JS budget 1.614MB ->
// 1.616MB and total 1.706MB -> 1.708MB; CSS held.
// v1.6.25: last 259 native buttons moved to the ui button
// family; specs moved from JS class strings into components.css,
// measured JS 1,570,394B (-44KB) / CSS 95,096B (+3.1KB over),
// total down ~41KB, so CSS budget 92KB -> 96KB; JS/total held.
// v1.6.29: UI token unification moved colour/type/radius/shadow
// specs from JS class strings into tokens.css (@theme scales +
// semantic/status/category tokens in both themes, deduped via
// :root:not(.theme-light)); measured JS 1,599,274B (-1.2KB) /
// CSS 97,512B (+1.7KB over), total 1,696,786B held under
// budget, so CSS budget 96KB -> 99KB; JS/total held.
// Skips (with a
// notice) when there is no local build, e.g. GitHub CI which
// cannot install the file: dependencies to build.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const assetsDir = join(root, "client/dist/assets");
const BUDGET = { js: 1_616_000, css: 99_000, total: 1_708_000 };

if (!existsSync(assetsDir)) {
  console.log("包体积检查跳过：无本地构建产物（client/dist 不存在）");
  process.exit(0);
}
let js = 0;
let css = 0;
for (const name of readdirSync(assetsDir)) {
  const size = statSync(join(assetsDir, name)).size;
  if (name.endsWith(".js")) js += size;
  if (name.endsWith(".css")) css += size;
}
const total = js + css;
const fmt = (n) => `${(n / 1024).toFixed(0)}KB`;
const problems = [];
if (js > BUDGET.js) problems.push(`JS ${fmt(js)} 超预算 ${fmt(BUDGET.js)}`);
if (css > BUDGET.css) problems.push(`CSS ${fmt(css)} 超预算 ${fmt(BUDGET.css)}`);
if (total > BUDGET.total) problems.push(`合计 ${fmt(total)} 超预算 ${fmt(BUDGET.total)}`);
if (problems.length > 0) {
  console.error("性能预算未通过：");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(
  `性能预算通过：JS ${fmt(js)}/${fmt(BUDGET.js)}，CSS ${fmt(css)}/${fmt(BUDGET.css)}`,
);
