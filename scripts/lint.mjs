// Zero-dependency lint gate: file: deps mean CI cannot install
// ESLint, so this script is the only lint (no ESLint config,
// review 164), running locally, pre-commit and in CI.
// Rules: no any/ts-ignore/console/debugger/eval/Function/
// dangerouslySetInnerHTML/TODO/hard-coded secrets; img needs
// alt+decoding; lucide icons only; no recharts/zod imports;
// file-size + native-control ratchets, only ever lowered.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkSizes } from "./lint-sizes.mjs";
import { RATCHETS, DIR_CAPS, validateRatchets } from "./lint-file-ratchets.mjs";
import { checkImportCycles } from "./lint-graph.mjs";
import { checkCopyHonesty } from "./lint-copy.mjs";
import { checkCountRatchets } from "./lint-ratchets.mjs";
import { checkHooksDeps } from "./lint-ast.mjs";
import { checkInteractionAndNative } from "./lint-interaction.mjs";
import { checkCompat } from "./lint-compat.mjs";

const root = new URL("..", import.meta.url).pathname;

/** @param {string} dir @returns {string[]} */ function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}

const srcFiles = [
  ...walk("client/src"),
  ...walk("server/src"),
].filter((f) => /\.(ts|tsx)$/.test(f));

/** @type {string[]} */ const problems = [];
/** @param {string} file @param {number} line @param {string} rule @param {string} detail */ const fail = (file, line, rule, detail) =>
  problems.push(`${file}:${line} [${rule}] ${detail}`);

/** @type {[RegExp,string,string][]} */ const BANNED = [
  [/\bany\b(?=\s*(?:[;,)\]}>]|\[\]|$))|:\s*any\b|as\s+any\b|<any\b|,\s*any\s*>|\(\s*any\s*[,)]/, "no-any", "禁止 any（含泛型位置），用精确类型或 unknown + 收窄"],
  [/@ts-ignore|@ts-nocheck/, "no-ts-suppress", "禁止 @ts-ignore/@ts-nocheck"],
  [/\bconsole\.(log|debug|info|warn|error)\s*\(/, "no-console", "禁止 console，错误走运行状态日志（reportOps）"],
  [/\bdebugger\b/, "no-debugger", "禁止 debugger"],
  [/\beval\s*\(|new\s+Function\s*\(/, "no-eval", "禁止 eval / new Function"],
  [/dangerouslySetInnerHTML|document\.write\s*\(/, "no-raw-html", "禁止原始 HTML 注入"],
  [/\b(TODO|FIXME|XXX|HACK)\b/, "no-todo", "src 里不留 TODO/FIXME，记到 docs 或 issue"],
  [/from\s+["']recharts["']/, "no-unused-dep", "recharts 未使用，已移除依赖"],
  [/from\s+["']zod["']/, "sdk-zod", "z 统一从 @hatch/space-sdk 导入"],
  [
    /(api[_-]?key|secret|password|passwd|access[_-]?token)\s*[:=]\s*["'][^"']{8,}["']/i,
    "no-secret",
    "疑似硬编码密钥",
  ],
  [/\b(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})\b/, "no-secret", "疑似密钥字面量"],
];

for (const file of srcFiles) {
  const text = readFileSync(join(root, file), "utf8");
  const lines = text.split("\n");
  let inBlockComment = false;
  lines.forEach((line, i) => {
    // Comments and string literals may mention banned words (docs,
    // placeholder-copy detection lists); only code counts. Secret
    // patterns still scan the raw line.
    let code = line;
    if (inBlockComment) {
      const end = code.indexOf("*/");
      if (end === -1) code = "";
      else {
        code = code.slice(end + 2);
        inBlockComment = false;
      }
    }
    const blockStart = code.indexOf("/*");
    if (blockStart !== -1 && code.indexOf("*/", blockStart) === -1) {
      code = code.slice(0, blockStart);
      inBlockComment = true;
    }
    code = code
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/, "")
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      .replace(/'(?:[^'\\]|\\.)*'/g, "''")
      .replace(/`(?:[^`\\]|\\.)*`/g, "``");
    if (/(api[_-]?key|secret|password|passwd|access[_-]?token)\s*[:=]\s*["'][^"']{8,}["']/i.test(line) ||
        /\b(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})\b/.test(line)) {
      fail(file, i + 1, "no-secret", "疑似硬编码密钥");
    }
    for (const [re, rule, detail] of BANNED) {
      if (re.test(code)) fail(file, i + 1, rule, detail);
    }
    if (/from\s+["']recharts["']/.test(line)) {
      fail(file, i + 1, "no-unused-dep", "recharts 未使用，已移除依赖");
    }
    if (/from\s+["']zod["']/.test(line)) {
      fail(file, i + 1, "sdk-zod", "z 统一从 @hatch/space-sdk 导入");
    }
    const iconImport = line.match(/from\s+"([^"]*(?:icon|Icon)[^"]*)"/);
    if (iconImport && iconImport[1] !== "lucide-react") {
      fail(file, i + 1, "lucide-only", `图标只用 lucide-react，发现 ${iconImport[1]}`);
    }
  });

  // Every <img> needs alt (a11y) and decoding="async" (perf: never
  // block the main thread decoding a thumbnail).
  for (const m of text.matchAll(/<img\b[\s\S]*?\/>/g)) {
    const tag = m[0];
    const line = text.slice(0, m.index).split("\n").length;
    if (!/\balt=/.test(tag)) fail(file, line, "img-alt", "<img> 缺 alt");
    if (!/\bdecoding=/.test(tag)) fail(file, line, "img-decoding", '<img> 缺 decoding="async"');
    if (!/\bloading=/.test(tag)) fail(file, line, "img-loading", '<img> 缺 loading（lazy/eager）');
  }

  const cap =
    RATCHETS.find(([f]) => f === file)?.[1] ??
    DIR_CAPS.find(([d]) => file.startsWith(d))?.[1];
  if (cap && lines.length > cap) {
    fail(file, lines.length, "file-size", `${lines.length} 行超过上限 ${cap}，拆模块而不是继续堆`);
  }
}

validateRatchets(root, fail);
checkInteractionAndNative({ root, srcFiles, fail });

// Bilingual coverage gate: every hard-coded Chinese UI string
// must be translatable by the glossary (or a t() message), so
// English mode never leaves a surface half-Chinese. Floors:
// 95% of strings fully clean, 99% of characters translated.
{
  const dict = new Map();
  let maxPhrase = 0;
  for (const file of srcFiles.filter((f) => /i18n-glossary\d*\.ts$/.test(f))) {
    const packed = readFileSync(join(root, file), "utf8");
    for (const pair of packed.split(/[|\n]/)) {
      const eq = pair.indexOf("=");
      if (eq <= 0) continue;
      const zh = pair.slice(0, eq).trim();
      if (!/[\u4e00-\u9fff]/.test(zh) || dict.has(zh)) continue; // "@资产" symbol keys exact-match at runtime
      dict.set(zh, pair.slice(eq + 1).trim());
      if (zh.length > maxPhrase) maxPhrase = zh.length;
    }
  }
  /** @param {string} text */ const translate = (text) => {
    if (dict.has(text.trim())) return dict.get(text.trim());
    let out = "";
    let i = 0;
    while (i < text.length) {
      const ch = text[i] ?? "";
      if (/[\u4e00-\u9fff]/.test(ch)) {
        let hit = "";
        for (let len = Math.min(maxPhrase, text.length - i); len >= 1; len--) {
          const cand = text.slice(i, i + len);
          if (dict.has(cand)) { hit = cand; break; }
        }
        if (hit) { out += dict.get(hit); i += hit.length; }
        else { out += ch; i += 1; }
      } else { out += ch; i += 1; }
    }
    return out;
  };
  const strings = new Set();
  for (const file of srcFiles) {
    if (!file.startsWith("client/src/") || /i18n/.test(file)) continue;
    const text = readFileSync(join(root, file), "utf8");
    for (const m of text.matchAll(/"([^"\n]*[\u4e00-\u9fff][^"\n]*)"|'([^'\n]*[\u4e00-\u9fff][^'\n]*)'|`([^`\n]*[\u4e00-\u9fff][^`\n]*)`/g)) {
      const v = m[1] ?? m[2] ?? m[3] ?? "";
      if (!v.includes("${")) strings.add(v);
    }
    for (const m of text.matchAll(/>\s*([^<>{}\n]*[\u4e00-\u9fff][^<>{}\n]*)\s*</g)) {
      strings.add((m[1] ?? "").trim());
    }
  }
  // Template-string fragments (interpolation round): strings
  // containing ${} used to be skipped wholesale, so 554+
  // interpolated Chinese templates had no English-mode
  // coverage guarantee. Split on ${...} and check each
  // Chinese fragment against the glossary; dirty fragments
  // are ratcheted (62 at landing, paid to 0 in #447; stay 0).
  const fragments = new Set();
  for (const file of srcFiles) {
    if (!file.startsWith("client/src/") || /i18n/.test(file)) continue;
    const text = readFileSync(join(root, file), "utf8");
    for (const m of text.matchAll(/`([^`\n]*)`/g)) {
      const v = m[1] ?? "";
      if (!v.includes("${") || !/[\u4e00-\u9fff]/.test(v)) continue;
      for (const frag of v.split(/\$\{[^}]*\}/)) {
        if (/[\u4e00-\u9fff]/.test(frag)) fragments.add(frag);
      }
    }
  }
  let dirtyFragments = 0;
  for (const frag of fragments) {
    if (/[\u4e00-\u9fff]/.test(translate(frag))) dirtyFragments += 1;
  }
  const DIRTY_FRAGMENT_CAP = 0;
  if (dirtyFragments > DIRTY_FRAGMENT_CAP) {
    fail(
      "client/src/lib/i18n-glossary.ts",
      0,
      "i18n-template-fragments",
      `带插值模板串未全译片段 ${dirtyFragments} 条超过棘轮上限 ${DIRTY_FRAGMENT_CAP}，补词典或迁 t() 带参数目录，不要新增半中文插值句`,
    );
  }
  let clean = 0;
  let zhBefore = 0;
  let zhAfter = 0;
  for (const s of strings) {
    const out = translate(s);
    const before = (s.match(/[\u4e00-\u9fff]/g) ?? []).length;
    const after = (out.match(/[\u4e00-\u9fff]/g) ?? []).length;
    zhBefore += before;
    zhAfter += after;
    if (after === 0) clean += 1;
  }
  const cleanPct = (clean / strings.size) * 100;
  const charPct = 100 - (zhAfter / zhBefore) * 100;
  // Item 146: long-copy sample stays whole-sentence registered
  // (exact dict hit); new banner/dialog/aria copy likewise.
  for (const s of ["演示模式：隐藏工具栏，逐张走卡片", "暂不刷新，继续看当前版", "已移入回收站，可恢复", "语义化标签 + CSS 变量，双击预览、可直接改", "离线中，编辑存本机", "首尾帧：挂首帧图和尾帧图"]) {
    if (!dict.has(s)) fail("client/src/lib/i18n-glossary6.ts", 0, "i18n-sentence-sample", `长文案「${s}」须整句登记词典，不要靠单字拼凑`);
  }
  // Item 33: the percentage floors tolerate a residue of
  // half-Chinese strings in English mode. Ratchet the absolute
  // dirty-string count too (measured when this landed, only
  // ever lowered) so the residue can only shrink to zero.
  const dirty = strings.size - clean;
  const DIRTY_CAP = 1;
  if (dirty > DIRTY_CAP) {
    fail(
      "client/src/lib/i18n-glossary.ts",
      0,
      "i18n-dirty-ratchet",
      `未全译文案 ${dirty} 条超过棘轮上限 ${DIRTY_CAP}，补词典或走 t()，不要新增半中文文案`,
    );
  }
  if (cleanPct < 95 || charPct < 99) {
    fail(
      "client/src/lib/i18n-glossary.ts",
      0,
      "i18n-coverage",
      `双语覆盖下降：文案全译 ${cleanPct.toFixed(1)}%（≥95%）、字符 ${charPct.toFixed(1)}%（≥99%），新文案先补词典或走 t()`,
    );
  }
}

// ---- Review ratchets (items 15/24/25/27/29/30/33/35/36/38) ----
// Every cap below is the measured value when the gate landed and
// may only ever be lowered (raise the i18n floor / lower a cap in
// the same change that improves the count). They exist so known
// debt cannot silently grow while it is being paid down.
{
  /** @param {string} f */ const readSrc = (f) => readFileSync(join(root, f), "utf8");
  const clientFiles = srcFiles.filter((f) => f.startsWith("client/src/"));
  const clientText = clientFiles.map(readSrc).join("\n");
  const cssFiles = walk("client/src/styles").filter((f) => f.endsWith(".css"));
  const cssText = cssFiles.map(readSrc).join("\n");
  /** @param {string} text @param {RegExp} re */ const count = (text, re) => (text.match(re) ?? []).length;
  const ratchetNames = new Set(); // #521 duplicate names unfindable
  /** @param {string} rule @param {number} actual @param {number} cap @param {string} hint */
  const ratchet = (rule, actual, cap, hint) => {
    if (ratchetNames.has(rule)) fail("scripts/lint.mjs", 0, "ratchet-duplicate", `棘轮规则名重复：${rule}`);
    ratchetNames.add(rule);
    if (actual > cap) {
      fail("client/src", 0, rule, `${actual} 处超过棘轮上限 ${cap}：${hint}`);
    }
  };

  checkSizes({ cssFiles, walk, readSrc, fail });
  checkCompat({ root, readSrc, clientFiles, clientText, ratchet, count, fail });

  // Item 15: modern CSS that old WebViews silently drop.
  // color-mix/:has are decorative-only at these counts; dvh must
  // keep a vh fallback (checked per file below).
  ratchet("css-color-mix", count(cssText, /color-mix/g), 0, "color-mix 老 WebView 静默失效，用 rgba/var");
  ratchet("css-has", count(cssText, /:has\(/g), 0, ":has 老 WebView 静默失效，不要新增");
  ratchet("css-opacity-modifier", count(clientText, /\b(?:bg|text|border|ring|fill|stroke)-[a-zA-Z0-9_-]+\/[0-9]+\b/g), 0, "透明度修饰符编译为 color-mix，老 WebView 失效，改 *-soft/overlay 令牌");
  ratchet("css-dvh", count(clientText, /dvh/g), 0, "tsx 内联 dvh 无 vh 回退，改带回退的 CSS 类");
  for (const file of cssFiles) {
    const text = readSrc(file);
    if (/dvh/.test(text) && !/(?<![a-z])vh/.test(text.replace(/dvh/g, ""))) {
      fail(file, 0, "css-compat", "用了 dvh 但同文件无 vh 回退");
    }
  }

  // Item 30: :hover outside @media (hover: hover) sticks after a
  // tap on touch WebViews. One legacy rule remains in motion.css.
  let hoverOutside = 0;
  for (const file of cssFiles) {
    let text = readSrc(file).replace(/\/\*[\s\S]*?\*\//g, "");
    let rest = "";
    for (;;) {
      const m = text.match(/@media[^{]*hover\s*:\s*hover[^{]*\{/);
      if (!m) { rest += text; break; }
      rest += text.slice(0, m.index ?? 0);
      let depth = 1;
      let i = (m.index ?? 0) + m[0].length;
      while (i < text.length && depth > 0) {
        if (text[i] === "{") depth += 1;
        else if (text[i] === "}") depth -= 1;
        i += 1;
      }
      text = text.slice(i);
    }
    hoverOutside += count(rest, /:hover/g);
  }
  ratchet("hover-media", hoverOutside, 1,
    ":hover 必须在 @media (hover: hover) 内，触摸端会粘滞高亮");

  // Item 35: raw rgba()/hsla() strings bypass the token gate
  // (category colours must follow the theme via --cat-*).
  ratchet("rgba-token", count(clientText, /rgba?\(|hsla?\(/g), 25,
    "原始 rgba/hsla 改用 var(--cat-*/--overlay/…) 令牌；动态用户色需注释说明");

  // Native title= tooltips are unreachable on touch (no
  // hover); truncated text / icon explanations migrate to
  // ui/Tooltip or an inspector full-text entry. Ratcheted
  // from the measured count, only down.
  ratchet("title-tooltip", count(clientText, /\btitle=/g), 336, // +1 SwatchColorInput title passthrough; long-press now reaches it on touch
    "title= 触摸端不可达，截断全文/图标说明改 ui/Tooltip（长按/聚焦）或详情入口");
  // Menu panels hand-assembled outside ui/Menu (glass-panel +
  // menu-panel + origin + z + animation combos drift).
  // Migrate to ui MenuPanel; bare menu-panel class ratcheted.
  {
    const bareMenuPanel = clientFiles
      .filter((f) => f !== "client/src/components/ui/Menu.tsx")
      .reduce((n, f) => n + count(readSrc(f), /menu-panel/g), 0);
    ratchet("menu-panel-bare", bareMenuPanel, 0,
      "菜单面板改用 ui/Menu 的 MenuPanel，不要手拼 menu-panel 类组合");
  }
  // Test files join the line-count ratchet (600, same as src);
  // near-cap source files (>550) are counted and ratcheted so
  // the cluster shrinks instead of only not growing.
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    for (const file of testFiles) {
      const lines = readSrc(file).split("\n").length - 1;
      if (lines > 600) {
        fail(file, lines, "test-size", `${lines} 行超过上限 600，按域拆分测试文件`);
      }
    }
    const bigFiles = srcFiles.filter(
      (f) => readSrc(f).split("\n").length - 1 > 550,
    ).length;
    ratchet("near-cap-files", bigFiles, 0, // #420 v1.6.70 App/CardTopBar split under 550, 2->0
      ">550 行源文件成簇，拆分后下调棘轮，不要只防增长不促拆分");
  }
  // boards.rev bump must commit in the same batch as the main
  // write; a sequential await touchBoard leaves a stale-rev
  // window where another device's undo/restore overwrites
  // the new edit. Zero tolerance in write paths.
  {
    const serverText = srcFiles
      .filter((f) => f.startsWith("server/src/"))
      .map(readSrc)
      .join("\n");
    ratchet("touch-board-batch", count(serverText, /await touchBoard\(/g), 0,
      "rev bump 须 touchBoardStatement 并入同一 db.batch，不要顺序 await touchBoard");
  }
  // opacity-0 colour inputs: keyboard focus must stay visible
  // via a focus-within ring on the wrapping label (ui
  // SwatchColorInput). A file with an opacity-0 input and no
  // focus-within compensation fails.
  for (const file of clientFiles) {
    const text = readSrc(file);
    const bare = text
      .split("\n")
      .some((line) => line.includes("opacity-0") && /input|ColorInput/.test(line) && !line.trimStart().startsWith("*"));
    if (bare && !text.includes("focus-within")) {
      fail(file, 0, "color-input-focus",
        "opacity-0 颜色入口无 focus-within 焦点补偿，改用 ui SwatchColorInput");
    }
  }

  // Item 38: 11px caption is for badges/labels, not body copy.
  ratchet("caption-ratchet", count(clientText, /text-caption/g), 18, // review #342 v1.6.54: 标签/说明/输入升 text-xs，余为徽章/角标/数字
    "text-caption 只给徽章/角标，表单标签与说明用 text-xs/text-label");

  // Item 36 + review18 #607: truncated text needs the full text
  // nearby (title= or data-tooltip-text within 400 chars).
  // Covers truncate AND its bypasses text-ellipsis/ui-trunc-dim.
  let truncateNoTitle = 0;
  for (const file of clientFiles) {
    const text = readSrc(file);
    for (const m of text.matchAll(/\btruncate\b|text-ellipsis|ui-trunc-dim/g)) {
      const near = text.slice(Math.max(0, m.index - 400), m.index + 400);
      if (!near.includes("title=") && !near.includes("data-tooltip-text"))
        truncateNoTitle += 1;
    }
  }
  ratchet("truncate-title", truncateNoTitle, 0,
    "截断容器加 title=/data-tooltip-text 全文，截断后看不到全称");

  // Review item 10: Tailwind v4 translate/rotate utilities use
  // the independent `translate`/`rotate` properties, which old
  // WebViews drop and modern browsers compose WITH transform.
  // base.css overrides must switch the independent property off
  // or the offset/rotation applies twice. Asserted on the
  // source stylesheet (the compiled bundle is a build artifact
  // CI cannot produce; the override rules are unlayered and
  // pass through verbatim, so source is the honest check).
  {
    const baseCss = readSrc("client/src/styles/base.css");
    for (const [selector = "", off = "", redo = ""] of [
      [".-translate-x-1\\/2", "translate: none", "transform: translateX(-50%)"],
      [".-translate-y-1\\/2", "translate: none", "transform: translateY(-50%)"],
      [".rotate-45", "rotate: none", "transform: rotate(45deg)"],
      [".rotate-180", "rotate: none", "transform: rotate(180deg)"],
      [".scale-110", "scale: none", "transform: scale(1.1)"],
    ]) {
      const at = baseCss.indexOf(`${selector} {`);
      const rule = at === -1 ? "" : baseCss.slice(at, baseCss.indexOf("}", at));
      if (!rule.includes(off) || !rule.includes(redo)) {
        fail("client/src/styles/base.css", 0, "translate-compat",
          `${selector} 覆盖须同时含「${off}」与「${redo}」，否则现代浏览器双重偏移/旋转`);
      }
    }
  }

  // Review item 13: every menu trigger declares
  // aria-haspopup="menu" (screen readers otherwise announce
  // only expanded/collapsed). Floor is dynamic: at least as
  // many haspopup declarations as role="menu" surfaces.
  {
    // Scoped to components: lib/hooks mention role="menu" only
    // inside querySelector strings, not as rendered surfaces.
    const componentText = clientFiles
      .filter((f) => f.startsWith("client/src/components/"))
      .map(readSrc)
      .join("\n");
    const menus = count(componentText, /role="menu"/g);
    const haspopup = count(componentText, /aria-haspopup="menu"/g);
    if (haspopup < menus) {
      fail("client/src", 0, "aria-haspopup",
        `aria-haspopup="menu" ${haspopup} 处少于 role="menu" ${menus} 处，菜单触发器须声明 aria-haspopup`);
    }
  }

  // Review item 34: focus-visible:outline-none without a
  // compensating ring on the same element weakens the global
  // 2px focus ring to a background change. Zero tolerance;
  // the one remaining use (NodeCard) carries ring-2 alongside.
  {
    let uncompensated = 0;
    for (const file of clientFiles) {
      for (const line of readSrc(file).split("\n")) {
        if (
          line.includes("focus-visible:outline-none") &&
          !line.includes("focus-visible:ring")
        ) {
          uncompensated += 1;
        }
      }
    }
    ratchet("focus-ring", uncompensated, 0,
      "focus-visible:outline-none 须同元素带 focus-visible:ring-* 补偿，或删掉保留全局焦点环");
  }

  // Review11: barrel deleted; refs import core's own symbols.
  ratchet("core-barrel",
    count(clientText, /from "(?:\.\/core|(?:\.\.\/)+lib\/core)"/g), 0, // #350 v1.6.54 core.ts deleted
    "不要从 lib/core barrel 导入，改引具体子模块（primitives/card-layers/reliability…）");
  ratchet("fake-tablist", count(clientText, /role="tab(list)?"/g), 0,
    "视图切换用 role=group + aria-pressed，不要无 tabpanel 的 tablist"); // review11
  // Review 157: labels via ui Field; hand-written label = 0.
  ratchet("field-label",
    count(clientText, /<label[^>]*className="[^"]*flex flex-col gap-1/g), 0,
    "手写 label 改用 ui Field 原语（统一 text-label 字号）");
  // #542: a /* comment inside a className template is literal
  // class text — its word "hidden" display:none'd every dialog.
  ratchet("classname-comment",
    count(clientText, /className=\{`(?:[^`\\]|\\.)*?\/\*/g), 0,
    "className 模板内禁止 /* 注释（会变成类名，如 hidden 让弹窗消失），注释放 JSX 外");
  // Review 164: ENGINEERING key numbers match the gate scripts.
  {
    const doc = readSrc("docs/ENGINEERING.md");
    const bundle = readSrc("scripts/check-bundle.mjs");
    /** @param {RegExp} re */ const num = (re) => Number((bundle.match(re)?.[1] ?? "0").replace(/_/g, ""));
    const want = [
      `JS ≤${num(/BUDGET = \{ js: ([\d_]+)/) / 1e6}MB`,
      `CSS ≤${num(/BUDGET = \{ js: [\d_]+, css: ([\d_]+)/) / 1000}KB`,
      `合计 ≤${num(/total: ([\d_]+) \};\n\/\/ Gzip/) / 1e6}MB`,
      `JS ≤${num(/GZIP_BUDGET = \{ js: ([\d_]+)/) / 1000}KB`,
      `CSS ≤${num(/GZIP_BUDGET = \{ js: [\d_]+, css: ([\d_]+)/) / 1000}KB`,
      `合计 ≤${num(/GZIP_BUDGET = \{ js: [\d_]+, css: [\d_]+, total: ([\d_]+)/) / 1000}KB`,
    ];
    const cov = readSrc("scripts/check-coverage.mjs");
    const coreFloor = cov.match(/FLOOR = \{ lines: ([\d.]+), funcs: ([\d.]+) \}/); // #425 core floor too
    if (coreFloor) want.push(`行 ≥${coreFloor[1]}%`, `函数 ≥${coreFloor[2]}%`);
    for (const m of cov.matchAll(/"?([\w+/]+)"?: \{ lines: ([\d.]+), funcs: ([\d.]+) \}/g))
      want.push(`${m[1]} 行 ≥${m[2]}%、函数 ≥${m[3]}%`);
    const appLines = readSrc("client/src/App.tsx").split("\n").length - 1;
    if (!readSrc("docs/COMPONENTS.md").includes(`组合层（${appLines} 行）`))
      fail("docs/COMPONENTS.md", 0, "doc-numbers",
        `App.tsx 行数与文档不一致（实际 ${appLines}），同步文档`);
    const actions = walk("server/src/actions").filter((f) => f.endsWith(".ts"))
      .reduce((n, f) => n + count(readSrc(f), /defineAction\(\{/g), 0);
    want.push(`${actions} 个 action`);
    for (const w of want) if (!doc.includes(w))
      fail("docs/ENGINEERING.md", 0, "doc-numbers", `关键数字「${w}」与门禁脚本不一致，同步文档或脚本`);
  }

  checkCountRatchets({ walk, readSrc, ratchet, count, clientText, serverText: srcFiles.filter((f) => f.startsWith("server/src/")).map(readSrc).join("\n"), srcFiles, fail });

  // Item 24 + #348: no react-hooks plugin; deps arrays are
  // guarded by the TypeScript AST (scripts/lint-ast.mjs, regex
  // fallback without typescript) and the dead disable comment
  // must not come back.
  ratchet("hooks-deps-comment", count(clientText, /exhaustive-deps/g), 0, "无 react-hooks 插件，禁用注释是死注释");
  checkHooksDeps({ clientFiles, readSrc, fail, ratchet });

  checkImportCycles({ srcFiles, readSrc, fail, ratchet });
  checkCopyHonesty({ srcFiles, readSrc, fail });

  // Item 29 + scope round: unused value exports in lib,
  // components, hooks + server (outside the action registry,
  // whose exports are the API surface). A name referenced
  // only by its own definition is dead (zero tolerance).
  // Exports referenced ONLY by tests (no production file, no
  // in-file use) are counted separately and ratcheted down
  // (measured 23 when this landed; deliberate test hooks
  // like setByokFetchForTest are inside the count, so paying
  // it down means deleting dead API or wiring real usage).
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    let testOnlyExports = 0;
    const wordFiles = new Map();
    const ownCount = new Map();
    for (const file of [...srcFiles, ...testFiles]) {
      const counts = new Map();
      for (const word of readSrc(file).match(/[A-Za-z_$][\w$]*/g) ?? []) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
      ownCount.set(file, counts);
      for (const word of counts.keys()) {
        if (!wordFiles.has(word)) wordFiles.set(word, new Set());
        wordFiles.get(word).add(file);
      }
    }
    for (const file of srcFiles) {
      const inScope =
        file.startsWith("client/src/lib/") ||
        file.startsWith("client/src/components/") ||
        file.startsWith("client/src/hooks/") ||
        (file.startsWith("server/src/") &&
          !file.includes("/actions") &&
          // privileged.ts is a runtime entry: its handlers export
          // is consumed by the privileged bundle, not by imports.
          file !== "server/src/privileged.ts");
      if (!inScope) continue;
      const text = readSrc(file);
      const names = [];
      for (const m of text.matchAll(
        /export\s+(?:async\s+)?(?:const|function|class|let)\s+([A-Za-z_$][\w$]*)/g,
      )) names.push(m[1] ?? "");
      // #522: re-exported names (export { x } from / export *
      // as ns from) are part of this module's surface too.
      for (const m of text.matchAll(/export\s*\{([^}]+)\}\s*from/g)) {
        for (const part of (m[1] ?? "").split(",")) {
          const name = part.trim();
          if (name && !name.startsWith("type ")) names.push((name.split(" as ").pop() ?? "").trim());
        }
      }
      for (const m of text.matchAll(/export\s*\*\s+as\s+([A-Za-z_$][\w$]*)\s*from/g)) names.push(m[1] ?? "");
      for (const m of text.matchAll(/export\s*\{([^}]+)\}(?!\s*from)/g)) {
        for (const part of (m[1] ?? "").split(",")) {
          const name = part.trim();
          if (name && !name.startsWith("type ")) {
            names.push((name.split(" as ").pop() ?? "").trim());
          }
        }
      }
      for (const name of names) {
        const users = wordFiles.get(name) ?? new Set();
        if (users.size === 1 && (ownCount.get(file)?.get(name) ?? 0) <= 1) {
          fail(file, 0, "unused-export", `导出 ${name} 零引用，删掉或接上使用方`);
        }
        const prodUsers = [...users].filter(
          (u) => u !== file && !u.startsWith("tests/"),
        );
        const testUsers = [...users].filter((u) => u.startsWith("tests/"));
        if (
          prodUsers.length === 0 &&
          testUsers.length > 0 &&
          (ownCount.get(file)?.get(name) ?? 0) <= 1
        ) {
          testOnlyExports += 1;
        }
      }
    }
    ratchet("test-only-exports", testOnlyExports, 6, // #352 v1.6.54 wired link/format/lottie/easing/numbering
      "仅测试引用的导出只降不升：删死 API 或接上生产使用方（测试钩子注明用途）");
  }
}

if (problems.length > 0) {
  console.error(`lint 未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`lint 通过：${srcFiles.length} 个源文件，0 处违规`);
