// Count ratchets split from lint.mjs (review #348): source-
// string assertions, ui-barrel imports, server Chinese copy.
// Caps only ever lowered.
import { checkWiring } from "./lint-wiring.mjs";
/** @param {{walk:(d:string)=>string[],readSrc:(f:string)=>string,ratchet:(r:string,n:number,cap:number,d:string)=>void,count:(t:string,re:RegExp)=>number,clientText:string,srcFiles:string[],fail:(f:string,l:number,r:string,d:string)=>void}} ctx */

export function checkCountRatchets({ walk, readSrc, ratchet, count, clientText, srcFiles, fail }) {
  // Review item 17: source-string assertions (readFileSync in
  // tests) may only shrink; new coverage is behaviour tests.
  // Cap 105 is a merge recalibration point, then only down.
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    const reads = testFiles.reduce(
      (n, f) => n + count(readSrc(f), /readFileSync/g), 0);
    ratchet("source-assertions", reads, 74, // #395 8 个测试文件迁共享 source-read read()，90→74
      "tests 里 readFileSync 源码断言只降不升，新覆盖写行为测试（tests/behavior-*.test.tsx）");
  }
  // Review #350: no ui barrel imports; direct module imports.
  ratchet("ui-barrel-imports",
    count(clientText, /from "[^"]*components\/ui"|from "(?:\.\.\/)+ui"|from "\.\/ui"/g), 0,
    "ui 组件直引 components/ui/<模块>，不要经 barrel");

  // Review11 (#338): server user-facing Chinese is outside the
  // client i18n gate; ratchet zh lines + zh throws only-down
  // until error codes + client mapping replace them.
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
  checkWiring({ readSrc, fail, clientFiles: srcFiles.filter((f) => f.startsWith("client/src/")) });
}
