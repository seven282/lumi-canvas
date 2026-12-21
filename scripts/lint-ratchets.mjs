// Count ratchets split from lint.mjs (review #348): source-
// string assertions, ui-barrel imports, server Chinese copy.
// Caps only ever lowered.
/** @param {{walk:(d:string)=>string[],readSrc:(f:string)=>string,ratchet:(r:string,n:number,cap:number,d:string)=>void,count:(t:string,re:RegExp)=>number,clientText:string,srcFiles:string[],fail:(f:string,l:number,r:string,d:string)=>void}} ctx */
export function checkCountRatchets({ walk, readSrc, ratchet, count, clientText, srcFiles, fail }) {
  // Review item 17: source-string assertions (readFileSync in
  // tests) may only shrink; new coverage is behaviour tests.
  // Cap 105 is a merge recalibration point, then only down.
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    const reads = testFiles.reduce(
      (n, f) => n + count(readSrc(f), /readFileSync/g), 0);
    ratchet("source-assertions", reads, 94, // review #346 wiring assertions moved into lint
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
  // Review #346: wiring assertions live in lint, not tests.
  {
    const pointer = readSrc("client/src/hooks/useCanvasPointer.ts");
    for (const needle of ["dragMove.schedule(e.clientX, e.clientY)",
      "const flushed = dragMove.flush()", "effectiveOverrides"]) {
      if (!pointer.includes(needle)) fail("client/src/hooks/useCanvasPointer.ts", 0,
        "drag-coalescing", `拖拽合并接线缺失：${needle}`);
    }
    for (const name of ["TopBar", "LeftRail", "CanvasWorld", "AssetColumn", "ZoomBar"]) {
      const src = readSrc(`client/src/components/chrome/${name}.tsx`);
      if (!src.includes("memo-chrome") || !src.includes(`export const ${name} = memo(`)) {
        fail(`client/src/components/chrome/${name}.tsx`, 0, "chrome-memo",
          "chrome 组件须用共享 memo 比较器");
      }
    }
    const gantt = readSrc("client/src/components/chrome/GanttBoard.tsx");
    if (!gantt.includes("criticalPath") || !gantt.includes("milestonePatch")) {
      fail("client/src/components/chrome/GanttBoard.tsx", 0, "gantt-entry",
        "关键路径/里程碑入口须在甘特对话框");
    }
    const topBarMore = readSrc("client/src/components/chrome/TopBarMoreMenu.tsx");
    if (topBarMore.includes("关键路径") || topBarMore.includes("里程碑")) {
      fail("client/src/components/chrome/TopBarMoreMenu.tsx", 0, "gantt-entry",
        "关键路径/里程碑不新增顶栏入口");
    }
  }
}
