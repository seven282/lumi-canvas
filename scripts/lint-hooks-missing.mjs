// Missing-deps approximation (review #423): counts reactive
// identifiers a hook callback reads but its deps omit;
// ratchet cap is the measured baseline, only lowers.
const HOOKS = new Set(["useEffect", "useCallback", "useMemo"]);

/** @param {typeof import("typescript")} ts @param {string} file @param {string} text */
export function countMissingDeps(ts, file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const imports = new Set();
  sf.forEachChild((n) => {
    if (!ts.isImportDeclaration(n) || !n.importClause) return;
    const c = n.importClause;
    if (c.name) imports.add(c.name.text);
    if (c.namedBindings) {
      if (ts.isNamespaceImport(c.namedBindings)) imports.add(c.namedBindings.name.text);
      else for (const e of c.namedBindings.elements) imports.add(e.name.text);
    }
  });
  const into = (/** @type {any} */ nameNode, /** @type {Set<string>} */ set) => {
    if (ts.isIdentifier(nameNode)) set.add(nameNode.text);
    else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode))
      for (const el of nameNode.elements) if (ts.isBindingElement(el)) into(el.name, set);
  };
  let total = 0;
  const judge = (/** @type {any} */ node, /** @type {any[]} */ ancestors) => {
    const cb = node.arguments[0];
    const depsArg = node.arguments[1];
    if (!cb || !(ts.isArrowFunction(cb) || ts.isFunctionExpression(cb)) ||
        !depsArg || !ts.isArrayLiteralExpression(depsArg)) return;
    const deps = new Set(depsArg.elements.map((e) => e.getText(sf).split(".")[0]));
    const reactive = new Set();
    const stable = new Set();
    const collect = (/** @type {any} */ nameNode, /** @type {any} */ init) => {
      if (ts.isIdentifier(nameNode)) {
        reactive.add(nameNode.text);
        if (init && ts.isCallExpression(init) && ts.isIdentifier(init.expression) &&
            init.expression.text === "useRef") stable.add(nameNode.text);
      } else if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
        nameNode.elements.forEach((el, i) => {
          if (!ts.isBindingElement(el)) return;
          if (ts.isIdentifier(el.name)) {
            reactive.add(el.name.text);
            if (init && ts.isCallExpression(init) && ts.isIdentifier(init.expression) &&
                (init.expression.text === "useState" || init.expression.text === "useReducer") &&
                i === 1) stable.add(el.name.text);
          } else collect(el.name, null);
        });
      }
    };
    for (const anc of ancestors) {
      if (ts.isFunctionDeclaration(anc) || ts.isArrowFunction(anc) ||
          ts.isFunctionExpression(anc) || ts.isMethodDeclaration(anc))
        for (const p of anc.parameters) collect(p.name, null);
      if (ts.isBlock(anc)) for (const st of anc.statements) {
        if (ts.isVariableStatement(st))
          for (const d of st.declarationList.declarations) collect(d.name, d.initializer);
        if (ts.isFunctionDeclaration(st) && st.name) reactive.add(st.name.text);
      }
    }
    const locals = new Set();
    const collectLocals = (/** @type {any} */ n) => {
      if (ts.isVariableDeclaration(n)) into(n.name, locals);
      if (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n)) {
        for (const p of n.parameters) into(p.name, locals);
        if (n.name) locals.add(n.name.text);
      }
      if (ts.isCatchClause(n) && n.variableDeclaration) into(n.variableDeclaration.name, locals);
      n.forEachChild(collectLocals);
    };
    collectLocals(cb);
    const used = new Set();
    const collectUsed = (/** @type {any} */ n, /** @type {any} */ parent) => {
      if (ts.isIdentifier(n)) {
        const skip =
          (parent && ts.isPropertyAccessExpression(parent) && parent.name === n) ||
          (parent && ts.isPropertyAssignment(parent) &&
            parent.name === n && parent.initializer !== n) ||
          (parent && (ts.isVariableDeclaration(parent) || ts.isParameter(parent) ||
            ts.isFunctionDeclaration(parent) || ts.isBindingElement(parent)) && parent.name === n) ||
          (parent && (ts.isTypeReferenceNode(parent) || ts.isExpressionWithTypeArguments(parent)));
        if (!skip) used.add(n.text);
      }
      n.forEachChild((/** @type {any} */ c) => collectUsed(c, n));
    };
    collectUsed(cb.body, cb);
    for (const u of used)
      if (reactive.has(u) && !stable.has(u) && !locals.has(u) && !imports.has(u) &&
          !deps.has(u) && !/^set[A-Z]/.test(u) && !/Ref$/.test(u)) total += 1;
  };
  const visit = (/** @type {any} */ node, /** @type {any[]} */ ancestors) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
        HOOKS.has(node.expression.text)) judge(node, ancestors);
    node.forEachChild((/** @type {any} */ c) => visit(c, [...ancestors, node]));
  };
  visit(sf, []);
  return total;
}
