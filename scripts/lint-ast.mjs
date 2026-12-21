// AST hooks-deps gate (#348): TS AST decides deps rules.
import { createRequire } from "node:module";
import { countMissingDeps } from "./lint-hooks-missing.mjs";

const HOOKS = new Set(["useEffect", "useCallback", "useMemo"]);

/** @param {{clientFiles:string[],readSrc:(f:string)=>string,fail:(f:string,l:number,r:string,d:string)=>void,ratchet:(r:string,n:number,cap:number,d:string)=>void}} ctx */
export function checkHooksDeps({ clientFiles, readSrc, fail, ratchet }) {
  /** @type {typeof import("typescript") | null} */
  let ts = null;
  try { ts = createRequire(import.meta.url)("typescript"); } catch {
    console.log("lint: typescript 未安装，hooks-deps 回退正则路径（CI/本地装依赖后走 AST）");
  }
  let effectNoDeps = 0;
  let missingDeps = 0;
  const judge = (/** @type {string} */ file, /** @type {string} */ name, /** @type {string[] | null} */ deps) => {
    if (!deps) {
      if (name === "useEffect") effectNoDeps += 1;
      else fail(file, 0, "hooks-deps", `${name} 缺依赖数组（无意义的 memo）`);
    } else if (new Set(deps).size !== deps.length) {
      fail(file, 0, "hooks-deps", `${name} 依赖数组有重复项`);
    }
  };
  for (const file of clientFiles) {
    const text = readSrc(file);
    if (ts) {
      missingDeps += countMissingDeps(ts, file, text);
      const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true,
        file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      /** @param {import("typescript").Node} node */
      const visit = (node) => {
        if (
          ts.isCallExpression(node) &&
          ts.isIdentifier(node.expression) &&
          HOOKS.has(node.expression.text)
        ) {
          const depsArg = node.arguments[1];
          judge(
            file, node.expression.text,
            depsArg && ts.isArrayLiteralExpression(depsArg)
              ? depsArg.elements.map((e) => e.getText(sf))
              : null,
          );
        }
        node.forEachChild(visit);
      };
      visit(sf);
    } else {
      const stripped = text
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/[^\n]*/g, "")
        .replace(/"(?:[^"\\]|\\.)*"/g, '""')
        .replace(/'(?:[^'\\]|\\.)*'/g, "''")
        .replace(/`(?:[^`\\]|\\.)*`/g, "``");
      for (const name of HOOKS) {
        for (const m of stripped.matchAll(new RegExp(`\\b${name}\\s*\\(`, "g"))) {
          let depth = 1;
          let i = (m.index ?? 0) + m[0].length;
          const start = i;
          while (i < stripped.length && depth > 0) {
            if (stripped[i] === "(") depth += 1;
            else if (stripped[i] === ")") depth -= 1;
            i += 1;
          }
          const body = stripped.slice(start, i - 1).trim();
          const deps = body.match(/,\s*\[([^\]]*)\]\s*,?\s*$/s);
          judge(file, name, deps
            ? (deps[1] ?? "").split(",").map((s) => s.trim()).filter(Boolean)
            : null);
        }
      }
    }
  }
  ratchet("hooks-missing-deps", missingDeps, 57,
    "hook 回调引用但未声明的依赖只降不升（#423 近似分析基线）");
  ratchet("hooks-deps", effectNoDeps, 1,
    "useEffect 无依赖数组每帧都跑，新增需写明理由并下调棘轮");
}
