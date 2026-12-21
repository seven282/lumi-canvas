// Import-cycle gate (review11 split from lint.mjs): value
// cycles zero-tolerance, type-inclusive SCCs ratcheted.
export function checkImportCycles({ srcFiles, readSrc, fail, ratchet }) {
  // Item 25: value-import cycles (type-only imports are erased
  // and do not count). Zero tolerance: extract a leaf module
  // (like lib/ui-layout.ts) instead of cycling.
  {
    const graph = new Map();
    const resolveRel = (from, spec) => {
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
    const typeGraph = new Map();
    for (const file of srcFiles) {
      const text = readSrc(file);
      const deps = new Set();
      const typeDeps = new Set();
      const specs = [];
      const typeSpecs = [];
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
        const named = m[2].split(",").map((s) => s.trim()).filter(Boolean);
        const typeOnly = !!m[1] ||
          (named.length > 0 && named.every((s) => s.startsWith("type ")));
        (typeOnly ? typeSpecs : specs).push(m[3]);
        if (!typeOnly) typeSpecs.push(m[3]);
      }
      for (const spec of specs) {
        const target = resolveRel(file, spec);
        if (target && target !== file) deps.add(target);
      }
      for (const spec of typeSpecs) {
        const target = resolveRel(file, spec);
        if (target && target !== file) typeDeps.add(target);
      }
      graph.set(file, [...deps]);
      typeGraph.set(file, [...typeDeps]);
    }
    // Tarjan SCC; any component with >1 file is a value cycle.
    const countSccs = (g, onCycle) => {
    const index = new Map();
    const low = new Map();
    const onStack = new Set();
    const stack = [];
    let counter = 0;
    const strongConnect = (v) => {
      index.set(v, counter);
      low.set(v, counter);
      counter += 1;
      stack.push(v);
      onStack.add(v);
      for (const w of g.get(v) ?? []) {
        if (!index.has(w)) {
          strongConnect(w);
          low.set(v, Math.min(low.get(v), low.get(w)));
        } else if (onStack.has(w)) {
          low.set(v, Math.min(low.get(v), index.get(w)));
        }
      }
      if (low.get(v) === index.get(v)) {
        const scc = [];
        let w;
        do {
          w = stack.pop();
          onStack.delete(w);
          scc.push(w);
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
      fail(scc[0], 0, "import-cycle",
        `值导入循环：${scc.sort().join(" <-> ")}，抽叶子模块断环`);
    });
    // Review11: type-inclusive SCCs ratcheted only-down (value
    // cycles stay zero above; type cycles still couple modules).
    let typeSccs = 0;
    countSccs(typeGraph, () => { typeSccs += 1; });
    ratchet("type-scc", typeSccs, 13, // measured review11
      "含类型导入的 SCC 只降不升，抽叶子类型模块断环");
  }
}
