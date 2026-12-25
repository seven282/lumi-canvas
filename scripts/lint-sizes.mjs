// CSS + gate-script line-count ratchets (review11 split from
// lint.mjs by rule domain; caps only ever lowered).
/** @param {{cssFiles:string[],walk:(d:string)=>string[],readSrc:(f:string)=>string,fail:(f:string,l:number,r:string,d:string)=>void}} ctx */
export function checkSizes({ cssFiles, walk, readSrc, fail }) {
  // Item 27: CSS line-count ratchet (review 163: components-*).
  /** @type {Record<string,number>} */ const CSS_CAPS = {
    "client/src/styles/base.css": 104, // item 10 rotate/translate overrides
    "client/src/styles/chrome.css": 255,
    "client/src/styles/glass.css": 66, // item 40: glass downgrade split from chrome.css
    "client/src/styles/components-utilities.css": 111, "client/src/styles/components-dialogs.css": 98,
    "client/src/styles/components-controls.css": 277, "client/src/styles/components-chrome.css": 350,
    "client/src/styles/components-forms.css": 105, // review 163 split, measured sizes
    "client/src/styles/index.css": 12, "client/src/styles/a11y.css": 34,
    "client/src/styles/motion.css": 328, // v1.6.44 ratchet to measured
    "client/src/styles/tokens.css": 303, // v1.6.44 theme-light dedup + semantic colours
  };
  for (const file of cssFiles) {
    const cap = CSS_CAPS[file];
    const lines = readSrc(file).split("\n").length - 1;
    if (cap === undefined) {
      fail(file, 0, "css-size", "新 CSS 文件先在 lint.mjs 登记行数棘轮");
    } else if (lines > cap) {
      fail(file, lines, "css-size", `${lines} 行超过棘轮上限 ${cap}，按域拆分而不是继续堆`);
    }
  }

  // Item 37: gate scripts join the line-count ratchet too;
  // caps are current sizes plus small headroom, only down.
  /** @type {Record<string,number>} */ const SCRIPT_CAPS = {
    "scripts/check-bundle.mjs": 240,
    "scripts/check-coverage.mjs": 190, "scripts/coverage-shards.mjs": 63, // v1.6.95 split
    "scripts/check-deps.mjs": 92, "scripts/check-leak.mjs": 133, "scripts/check-public.mjs": 120, "scripts/make-public.mjs": 82, // v1.7.16/17 gates
    "scripts/check-migrations.mjs": 89,
    "scripts/check-tokens.mjs": 240, // review11 spacing/contrast split out
    "scripts/check-typecheck.mjs": 103,
    "scripts/check-version.mjs": 108,
    "scripts/check-workflows.mjs": 115,
    "scripts/check.mjs": 35, "scripts/check-shim-drift.mjs": 107,
    "scripts/format-check.mjs": 87,
    "scripts/gen-api-docs.mjs": 93,
    "scripts/lint.mjs": 600, "scripts/lint-interaction.mjs": 80, // #426 interaction/native split out
    "scripts/sdk-stub.mjs": 63, "scripts/workflow-shape.mjs": 53, "scripts/sdk-fields-stub.mjs": 24, "scripts/check-fields-drift.mjs": 78, // CI #408 splits
    "scripts/check-tokens-extra.mjs": 68, "scripts/lint-ast.mjs": 80, "scripts/lint-hooks-missing.mjs": 99, "scripts/lint-wiring.mjs": 96, "scripts/lint-sizes.mjs": 64, "scripts/lint-graph.mjs": 108, "scripts/lint-copy.mjs": 26, "scripts/lint-ratchets.mjs": 65, "scripts/lint-file-ratchets.mjs": 360, "scripts/lint-compat.mjs": 60,
  };
  for (const file of walk("scripts").filter((f) => f.endsWith(".mjs"))) {
    const cap = SCRIPT_CAPS[file];
    const lines = readSrc(file).split("\n").length - 1;
    if (cap === undefined) {
      fail(file, 0, "script-size", "新门禁脚本先在 lint.mjs 登记行数棘轮");
    } else if (lines > cap) {
      fail(file, lines, "script-size", `${lines} 行超过棘轮上限 ${cap}，拆规则模块而不是继续堆`);
    }
  }

  // 460: >500-line source files ratchet (measured 11, only down): splitting
  // App/panels is the way under, growing a 13th file past 500 is not.
  const OVER_500_CAP = 10; // review18 measured 10; only down
  const over500 = [...walk("client/src"), ...walk("server/src")]
    .filter((f) => /\.tsx?$/.test(f))
    .filter((f) => readSrc(f).split("\n").length - 1 > 500);
  if (over500.length > OVER_500_CAP)
    fail("scripts/lint-sizes.mjs", 0, "over-500",
      `>500 行源码文件 ${over500.length} 个超过棘轮 ${OVER_500_CAP}：${over500.join("、")}`);
}
