import { checkWiring } from "./lint-wiring.mjs"; const SOURCE_TOCONTAIN_CAP = 788, BARE_INPUT_CAP = 0, TYPE_ESCAPE_CAP = 19; // #522 client+server as any/unknown/never measured 34 // measured, only down
/** @param {{walk:(d:string)=>string[],readSrc:(f:string)=>string,ratchet:(r:string,n:number,cap:number,d:string)=>void,count:(t:string,re:RegExp)=>number,clientText:string,serverText:string,srcFiles:string[],fail:(f:string,l:number,r:string,d:string)=>void}} ctx */
export function checkCountRatchets({ walk, readSrc, ratchet, count, clientText, serverText, srcFiles, fail }) { // Review item 17: source-string assertions only shrink.
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    const reads = testFiles.reduce((n, f) => n + count(readSrc(f), /readFileSync/g), 0);
    ratchet("source-assertions", reads, 2, // #422 v1.6.70 all tests via shared source-read, 65->2
      "tests 里 readFileSync 源码断言只降不升，新覆盖写行为测试（tests/behavior-*.test.tsx）");
    const testText = testFiles.map(readSrc).join("\n"); // #459 // #484 real count: source-read helper files count too, not // only direct readFileSync files (that undercounted badly).
    const srcToContain = testFiles.filter((f) => /readFileSync|from "\.\/source-read"/.test(readSrc(f))).reduce((n, f) => n + count(readSrc(f), /\.toContain\(/g), 0);
    ratchet("tautology-assertions", count(testText, /expect\(\s*true\s*\)/g), 0, "恒真断言禁止，写真实行为断言");
    ratchet("tests-any", count(testText, /as any\b|: any\b|<any>/g), 31, "#513 tests any 只降不升，用 action-call 泛型");
    ratchet("tests-ts-suppress", count(testText, /@ts-ignore|@ts-nocheck/g), 0, "tests 禁止 @ts-ignore/@ts-nocheck");
    ratchet("source-tocontain", srcToContain, SOURCE_TOCONTAIN_CAP, "读源码文件的 toContain 只降不升，新覆盖写行为测试");
  } // Review #350: no ui barrel imports; direct module imports.
  ratchet("ui-barrel-imports", count(clientText, /from "[^"]*components\/ui"|from "(?:\.\.\/)+ui"|from "\.\/ui"/g), 0, "ui 组件直引 components/ui/<模块>，不要经 barrel"); // Review11 (#338): server Chinese lines/throws only-down.
  {
    const serverFiles = srcFiles.filter((f) => f.startsWith("server/src/") && !/i18n-glossary\d*\.ts$/.test(f)); let zhLines = 0, zhThrows = 0;
    for (const f of serverFiles) for (const line of readSrc(f).split("\n")) {
      if (/[\u4e00-\u9fff]/.test(line)) zhLines += 1;
      if (line.includes("throw new Error") && /[\u4e00-\u9fff]/.test(line)) zhThrows += 1; }
    ratchet("server-zh-lines", zhLines, 621, "server 中文行只降不升，文案迁错误码+客户端映射");
    ratchet("server-zh-throws", zhThrows, 109, "server 中文 throw 只降不升，文案迁错误码+客户端映射");
  } // Review #424: bare fetch only in fetchRequired/templates.
  {
    let bareFetch = 0;
    for (const f of srcFiles.filter((x) => x.startsWith("client/src/"))) {
      if (f.endsWith("lib/export-fetch.ts") || f.endsWith("lib/ui-design-export.ts")) continue;
      bareFetch += count(readSrc(f), /(?<![\w.])fetch\(/g); }
    ratchet("bare-fetch", bareFetch, 0, "客户端请求统一走 fetchRequired，空 URL 不得 fetch 页面本身");
  } // Review #412: glossary keys unique (first-wins loading).
  {
    const seen = new Set(); let dupes = 0;
    for (const f of srcFiles.filter((x) => /i18n-glossary\d*\.ts$/.test(x))) {
      for (const entry of (readSrc(f).split("`")[1] ?? "").split(/[|\n]/)) {
        const eq = entry.indexOf("="); if (eq <= 0) continue;
        const key = entry.slice(0, eq); if (seen.has(key)) dupes += 1; else seen.add(key);
      }
    }
    ratchet("glossary-duplicate-keys", dupes, 0, "i18n 字典键不得重复（先出现者生效）");
  } // #411/#449/#451: Spinner/Badge/Divider primitives; minHeight:0 exemptions only.
  ratchet("handwritten-spinner", count(clientText, /<Spinner[\s>]/g), 11, "手写 Spinner 只降不升：按钮用 loading，非按钮用 LoadingState（review18 付 3）");
  ratchet("handwritten-badge", count(clientText, /rounded-full[^"\n]*text-caption|text-caption[^"\n]*rounded-full/g), 7, "手写胶囊只降不升：用 ui/Feedback Badge（余编号圆点/依赖胶囊/原语本身）");
  ratchet("pressable-menuitem", count(clientText, /<Pressable[^>]*role="menuitem"/g), 0, "菜单行用 ui/MenuItem，不手拼 Pressable 规格（review18 #610）"); ratchet("handwritten-divider", count(clientText, /[hw]-px[^"\n]*bg-border/g), 0, "手写分隔线清零：用 ui/Feedback Divider");
  ratchet("inline-min-height-0", count(clientText, /minHeight:\s*0\b/g), 2, "内联 minHeight:0 只降不升：触控目标不得豁免 44px（余画布端口/原型覆盖层）"); // #498 bare native inputs outside ui/ only shrink.
  {
    let bare = 0;
    for (const f of srcFiles.filter((x) => x.startsWith("client/src/") && !x.includes("components/ui/") && !x.endsWith("lib/ui-design-export.ts")))
      bare += count(readSrc(f), /<input[\s>]/g);
    ratchet("bare-input", bare, BARE_INPUT_CAP, "原生 input 收敛到 ui/Input（文件选择等隐藏 input 除外需登记）");
  } // #508 type escapes only shrink.
  ratchet("type-escapes", count(clientText + "\n" + (serverText ?? ""), /as any\b|as unknown\b|as never\b/g), TYPE_ESCAPE_CAP, "client+server as any/as unknown/as never 只降不升，用类型守卫替代");
  // #542: scrollbars globally hidden, so scroll regions need scroll-fade-y/x. Exempt: design-canvas
  // pan surface + image preview (fade masks artwork), textarea (caret), ScrollRow (already fades x).
  { const FADE_EXEMPT = [["UiDesign.tsx", "canvas-dots"], ["PngExportDialog.tsx", "max-h-[44vh]"],
      ["SkillPanel.tsx", "sm:overflow-y-auto"], ["AiChatComposer.tsx", "capsule-input"]];
    let noFade = 0;
    for (const f of srcFiles.filter((x) => x.startsWith("client/src/components/") && x.endsWith(".tsx")))
      for (const seg of readSrc(f).split(/["'`]/)) {
        if (!/overflow-(?:y|x)-auto|overflow-auto/.test(seg) || seg.includes("scroll-fade")) continue;
        if (!FADE_EXEMPT.some(([name, mark]) => f.endsWith(name ?? "") && seg.includes(mark ?? ""))) noFade += 1; }
    ratchet("overflow-no-fade", noFade, 0, "滚动区无 scroll-fade 边缘渐隐：补 scroll-fade-y/x，或登记豁免理由"); }
  { let zhLines = 0; // #608 tsx zh lines only shrink for (const f of srcFiles.filter((x) => x.endsWith(".tsx"))) for (const line of readSrc(f).split("\n")) if (/[\u4e00-\u9fff]/.test(line)) zhLines += 1;
    ratchet("tsx-zh-lines", zhLines, 3659, "tsx 硬编码中文行只降不升，新长文案走 t() 或整句登记词典"); } checkWiring({ readSrc, fail, clientFiles: srcFiles.filter((f) => f.startsWith("client/src/")), serverFiles: srcFiles.filter((f) => f.startsWith("server/src/")) });
}
