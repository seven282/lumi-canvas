// Import-cycle gate: value cycles zero, type SCCs ratcheted.
/** @param {{srcFiles:string[],readSrc:(f:string)=>string,fail:(f:string,l:number,r:string,d:string)=>void,ratchet:(r:string,n:number,cap:number,d:string)=>void}} ctx */
export function checkImportCycles({ srcFiles, readSrc, fail, ratchet }) {
  // Item 25: value-import cycles (type-only imports are erased
  // and do not count). Zero tolerance: extract a leaf module
  // (like lib/ui-layout.ts) instead of cycling.
  {
    /** @type {Map<string,string[]>} */ const graph = new Map();
    /** @param {string} from @param {string} spec */ const resolveRel = (from, spec) => {
      const parts = from.split("/").slice(0, -1);
      for (const seg of spec.split("/")) {
        if (seg === "..") parts.pop();
        else if (seg !== ".") parts.push(seg);
      }
      const base = parts.join("/");
      for (const cand of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
        if (srcFiles.includes(cand)) return cand;
      }
      return null;
    };
    /** @type {Map<string,string[]>} */ const typeGraph = new Map();
    for (const file of srcFiles) {
      const text = readSrc(file);
      /** @type {Set<string>} */ const deps = new Set();
      /** @type {Set<string>} */ const typeDeps = new Set();
      /** @type {(string|undefined)[]} */ const specs = [];
      /** @type {(string|undefined)[]} */ const typeSpecs = [];
      for (const m of text.matchAll(
        /import\s+(type\s+)?(?:\{([^}]*)\}|[\w$]+|\*\s+as\s+[\w$]+)?\s*(?:,\s*\{([^}]*)\})?\s*from\s+"(\.[^"]+)"/g,
      )) {
        const named = `${m[2] ?? ""},${m[3] ?? ""}`
          .split(",").map((s) => s.trim()).filter(Boolean);
        const typeOnly = !!m[1] ||
          (named.length > 0 && named.every((s) => s.startsWith("type ")));
        (typeOnly ? typeSpecs : specs).push(m[4]);
        if (!typeOnly) typeSpecs.push(m[4]);
      }
      for (const m of text.matchAll(
        /export\s+(type\s+)?\{([^}]*)\}\s*from\s+"(\.[^"]+)"/g,
      )) {
        const named = (m[2] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
        const typeOnly = !!m[1] ||
          (named.length > 0 && named.every((s) => s.startsWith("type ")));
        (typeOnly ? typeSpecs : specs).push(m[3]);
        if (!typeOnly) typeSpecs.push(m[3]);
      }
      // #522: export * / dynamic import() are module edges too.
      for (const m of text.matchAll(/export\s+(type\s+)?\*(?:\s+as\s+[\w$]+)?\s*from\s+"(\.[^"]+)"/g)) {
        (m[1] ? typeSpecs : specs).push(m[2]); if (!m[1]) typeSpecs.push(m[2]); }
      for (const m of text.matchAll(/\bimport\s*\(\s*"(\.[^"]+)"\s*\)/g)) { specs.push(m[1]); typeSpecs.push(m[1]); }
      for (const m of text.matchAll(/^import\s+"(\.[^"]+)";/gm)) { specs.push(m[1]); typeSpecs.push(m[1]); }
      for (const spec of specs) { if (!spec) continue;
        const t = resolveRel(file, spec); if (t && t !== file) deps.add(t); }
      for (const spec of typeSpecs) { if (!spec) continue;
        const t = resolveRel(file, spec); if (t && t !== file) typeDeps.add(t); }
      graph.set(file, [...deps]);
      typeGraph.set(file, [...typeDeps]);
    }
    // Tarjan SCC; any component with >1 file is a value cycle.
    /** @param {Map<string,string[]>} g @param {(scc:string[])=>void} onCycle */ const countSccs = (g, onCycle) => {
    /** @type {Map<string,number>} */ const index = new Map();
    /** @type {Map<string,number>} */ const low = new Map();
    /** @type {Set<string>} */ const onStack = new Set();
    /** @type {string[]} */ const stack = [];
    let counter = 0;
    /** @param {string} v */ const strongConnect = (v) => {
      index.set(v, counter);
      low.set(v, counter);
      counter += 1;
      stack.push(v);
      onStack.add(v);
      for (const w of g.get(v) ?? []) {
        if (!index.has(w)) {
          strongConnect(w);
          low.set(v, Math.min(low.get(v) ?? 0, low.get(w) ?? 0));
        } else if (onStack.has(w)) {
          low.set(v, Math.min(low.get(v) ?? 0, index.get(w) ?? 0));
        }
      }
      if (low.get(v) === index.get(v)) {
        /** @type {string[]} */ const scc = [];
        /** @type {string|undefined} */ let w;
        do {
          w = stack.pop();
          if (w) onStack.delete(w);
          if (w) scc.push(w);
        } while (w !== v);
        if (scc.length > 1) onCycle(scc);
      }
    };
    let cycles = 0;
    for (const file of srcFiles) {
      if (!index.has(file)) strongConnect(file);
    }
    return cycles;
    };
    countSccs(graph, (scc) => {
      fail(scc[0] ?? "", 0, "import-cycle",
        `值导入循环：${scc.sort().join(" <-> ")}，抽叶子模块断环`);
    });
    // Review11: type-inclusive SCCs ratcheted only-down (value
    // cycles stay zero above; type cycles still couple modules).
    /** @type {string[][]} */ const sccList = [];
    countSccs(typeGraph, (scc) => { sccList.push(scc.sort()); });
    ratchet("type-scc", sccList.length, 0, // #419 v1.6.70 leaf props/payload types, SCC 6->0
      `含类型导入的 SCC 只降不升，抽叶子类型模块断环：${sccList.map((s) => s.join("+")).join(" | ")}`);
  }
}
