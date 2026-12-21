// Count ratchets split from lint.mjs (review #348). Caps only lowered.
import { checkWiring } from "./lint-wiring.mjs";
/** @param {{walk:(d:string)=>string[],readSrc:(f:string)=>string,ratchet:(r:string,n:number,cap:number,d:string)=>void,count:(t:string,re:RegExp)=>number,clientText:string,srcFiles:string[],fail:(f:string,l:number,r:string,d:string)=>void}} ctx */

export function checkCountRatchets({ walk, readSrc, ratchet, count, clientText, srcFiles, fail }) {
  // Review item 17: source-string assertions only shrink.
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    const reads = testFiles.reduce(
      (n, f) => n + count(readSrc(f), /readFileSync/g), 0);
    ratchet("source-assertions", reads, 65, // #422 5 more files to shared source-read, 74→65
      "tests 里 readFileSync 源码断言只降不升，新覆盖写行为测试（tests/behavior-*.test.tsx）");
  }
  // Review #350: no ui barrel imports; direct module imports.
  ratchet("ui-barrel-imports",
    count(clientText, /from "[^"]*components\/ui"|from "(?:\.\.\/)+ui"|from "\.\/ui"/g), 0,
    "ui 组件直引 components/ui/<模块>，不要经 barrel");

  // Review11 (#338): server Chinese lines/throws only-down.
  {
    const serverFiles = srcFiles.filter((f) => f.startsWith("server/src/"));
    let zhLines = 0;
    let zhThrows = 0;
    for (const f of serverFiles) {
      for (const line of readSrc(f).split("\n")) {
        if (/[\u4e00-\u9fff]/.test(line)) zhLines += 1;
        if (line.includes("throw new Error") && /[\u4e00-\u9fff]/.test(line)) zhThrows += 1;
      }
    }
    ratchet("server-zh-lines", zhLines, 621,
      "server 中文行只降不升，用户可见文案迁错误码+客户端映射");
    ratchet("server-zh-throws", zhThrows, 121,
      "server 中文 throw 只降不升，用户可见文案迁错误码+客户端映射");
  }
  // Review #424: bare fetch only in fetchRequired/templates.
  {
    let bareFetch = 0;
    for (const f of srcFiles.filter((x) => x.startsWith("client/src/"))) {
      if (f.endsWith("lib/export-fetch.ts") || f.endsWith("lib/ui-design-export.ts")) continue;
      bareFetch += count(readSrc(f), /(?<![\w.])fetch\(/g);
    }
    ratchet("bare-fetch", bareFetch, 0,
      "客户端请求统一走 fetchRequired，空 URL 不得 fetch 页面本身");
  }
  // Review #412: glossary keys unique (first-wins loading).
  {
    const seen = new Set(); let dupes = 0;
    for (const f of srcFiles.filter((x) => /i18n-glossary\d*\.ts$/.test(x))) {
      for (const entry of (readSrc(f).split("`")[1] ?? "").split(/[|\n]/)) {
        const eq = entry.indexOf("="); if (eq <= 0) continue;
        const key = entry.slice(0, eq);
        if (seen.has(key)) dupes += 1; else seen.add(key);
      }
    }
    ratchet("glossary-duplicate-keys", dupes, 0, "i18n 字典键不得重复（先出现者生效）");
  }
  // Review #411: hand-written Spinner only shrinks.
  ratchet("handwritten-spinner", count(clientText, /<Spinner[\s>]/g), 36,
    "手写 Spinner 只降不升：按钮用 loading，非按钮用 LoadingState");
  checkWiring({ readSrc, fail, clientFiles: srcFiles.filter((f) => f.startsWith("client/src/")) });
}
