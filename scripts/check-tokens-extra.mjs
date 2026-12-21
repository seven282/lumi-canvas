// Spacing-literal ratchet + contrast floor (review11 split
// from check-tokens.mjs; same rules, own module).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** @param {string[]} problems @param {string} stylesDir */
export function checkSpacingAndContrast(problems, stylesDir) {
  // CSS spacing literals: raw px in padding/margin/gap/size/position declarations (tokens.css
  // excluded), ratcheted only down; new spacing uses calc(var(--spacing)*n) 4pt grid.
  {
    const SPACING_PX_MAX = 9; // #343 v1.6.54: hairlines+odd sizes; @media/border excluded
    let spacingPx = 0;
    for (const name of readdirSync(stylesDir).filter((f) => f.endsWith(".css") && f !== "tokens.css")) {
      const bare = readFileSync(join(stylesDir, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "@media {");
      for (const m of bare.matchAll(/(?<![-\w])(?:padding|margin|gap|row-gap|column-gap|inset|top|left|right|bottom|width|height|min-width|min-height|max-width|max-height)(?:-[a-z]+)?\s*:[^;}]+/g))
        spacingPx += (m[0].match(/\d+(?:\.\d+)?px/g) ?? []).filter((v) => Number.parseFloat(v) !== 0).length; }
    if (spacingPx > SPACING_PX_MAX) problems.push(`CSS 间距/尺寸 px 字面 ${spacingPx} 处超过棘轮 ${SPACING_PX_MAX}：改用 calc(var(--spacing)*n) 4pt 网格，光学校正须注释理由`);
  }

  // #539: color-mix / opacity-modifier classes compile to color-mix, dropped by old Android WebView.
  // Source zero-tolerance; compiled CSS ratcheted (14 = Tailwind/SDK-injected rules, only down).
  { const root = join(stylesDir, "..", "..", "..");
    /** @type {(dir: string) => string[]} */
    const walkSrc = (dir) => readdirSync(join(root, dir), { withFileTypes: true })
      .flatMap((e) => { const rel = `${dir}/${e.name}`; return e.isDirectory() ? walkSrc(rel) : [rel]; });
    let srcMix = 0, srcOpacity = 0;
    for (const file of walkSrc("client/src").filter((f) => /\.(tsx?|css)$/.test(f))) {
      const text = readFileSync(join(root, file), "utf8");
      srcMix += (text.match(/color-mix/g) ?? []).length;
      srcOpacity += (text.match(/\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|placeholder)-[a-z][\w-]*\/\d+\b/g) ?? []).length; }
    if (srcMix > 0) problems.push(`源码 color-mix ${srcMix} 处：老 WebView 静默失效，改用预混 rgba 令牌（--accent-soft/--overlay…）`);
    if (srcOpacity > 0) problems.push(`透明度色标（如 bg-accent/40）${srcOpacity} 处编译为 color-mix：改用 *-soft/overlay 预混令牌`);
    const distAssets = join(root, "client/dist/assets");
    if (existsSync(distAssets)) { let distMix = 0;
      for (const name of readdirSync(distAssets).filter((f) => f.endsWith(".css")))
        distMix += (readFileSync(join(distAssets, name), "utf8").match(/color-mix/g) ?? []).length;
      if (distMix > 14) problems.push(`编译 CSS color-mix ${distMix} 处超过棘轮 14：查新增透明度色标，老 WebView 丢色`); } }
  // Contrast floor (review11): --edge / --status-none are sole
  // identification cues, so >=3:1 vs canvas+surface in both themes.
  {
    const css = readFileSync(join(stylesDir, "tokens.css"), "utf8");
    const [lightCss = "", darkCss = ""] = css.split(":root.theme-dark");
    /** @param {string} block @param {string} name */ const tokenOf = (block, name) => block.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
    /** @param {string} hex */ const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0); };
    /** @param {string} a @param {string} b */ const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05); };
    const get = (/** @type {string} */ block, /** @type {string} */ name) => tokenOf(block, name) ?? tokenOf(lightCss, name);
    // #446: fills + semantic text on surface >= AA 4.5:1 both themes.
    const pairs = [["on-solid", "danger-fill"], ["on-solid", "selection-fill"], ["on-accent", "accent"], ...["danger", "success", "warning", "info", "accent", "selection", "dim", "text"].map((fg) => [fg, "surface"])];
    for (const [label, block] of [["浅色", lightCss], ["深色", darkCss]]) { if (!block) continue;
      for (const fg of ["edge", "status-none"]) for (const bg of ["canvas", "surface", "surface-2"]) {
        const f = get(block, fg); const b = get(block, bg);
        if (f && b && ratio(f, b) < 3) problems.push(`${label} --${fg} ${f} 对 --${bg} ${b} 对比度 ${ratio(f, b).toFixed(2)}:1 < 3:1`);
      }
      for (const [fg, bg] of pairs) {
        const f = get(block, fg ?? ""); const b = get(block, bg ?? "");
        if (!f || !b) problems.push(`${label} 对比度门禁缺令牌 --${fg}/--${bg}`);
        else if (ratio(f, b) < 4.5) problems.push(`${label} --${fg} ${f} 对 --${bg} ${b} 对比度 ${ratio(f, b).toFixed(2)}:1 < 4.5:1（AA 正文）`);
      }
    }
  }
}
