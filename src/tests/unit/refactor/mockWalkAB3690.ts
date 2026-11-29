/**
 * Shared by finishAts2Bridges.test.ts and finishJobmatchAtsRewire.test.ts (AB#3690, Codex change review): what a test really loads and
 * mocks, read from the TypeScript AST (not a regex scan, so comments, strings and template literals never count). Precedent:
 * finishProfileRewire.test.ts factsOf. Test-only helper (not a test file); delete with those guards in Stage 5.
 */
import { existsSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, relative, resolve, sep } from "node:path";

import ts from "typescript";

import { isStage5Deleted } from "./stage5Deleted";

export const SRC = join(process.cwd(), "src");
const CODE_EXT = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

/** The file an "@/..." or relative specifier lands on (null for packages and anything that does not resolve). */
export const resolveSpec = (from: string, spec: string): string | null => resolveSpecWith(from, spec, false);

/**
 * resolveSpec, optionally also landing on a bridge deleted in a Stage 5 D PR (a virtual file, read from git history by stage5Undo). The walk
 * (walkTest) uses it: guards read tests and files with the Stage 5 rows put back, which names old bridges that no longer exist, and the walk
 * must follow them to the leaf as it did before the deletion (D2a, AB#3970). resolveSpec itself stays null for a deleted file: guards use
 * that as "gone".
 */
const resolveSpecWith = (from: string, spec: string, virtualDeleted: boolean): string | null => {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base, ...CODE_EXT.map((e) => base + e), ...CODE_EXT.map((e) => join(base, "index" + e))]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
    if (virtualDeleted && isStage5Deleted(relative(process.cwd(), c).split(sep).join("/"))) return c;
  }
  return null;
};

/**
 * loads: runtime import / export-from / import() / require(); erased forms are not counted: `import type` / `export type`, and a named
 * import / export whose every binding is `type X` (a side-effect import, a default or namespace binding, `export *` always load);
 * actuals: vi.importActual / vi.importMock / vi.requireActual (they load the real module whatever is mocked);
 * mocks: vi.mock / vi.doMock (also vi["mock"]) with the literal id (null when computed), scoped = a vi.doMock (it runs where it is called,
 * often inside one test after the static imports ran, so it never keeps a statically imported module out; AB#3825, Codex r1), and
 * real = the real module still loads:
 * no factory (automock imports the original), a factory that takes a parameter (importOriginal, any name), a factory that is not
 * written inline, or a factory that calls vi.importActual / importMock / requireActual anywhere inside it.
 */
export type Facts = { loads: string[]; actuals: string[]; mocks: Array<{ id: string | null; real: boolean; scoped?: boolean }> };
const importLoads = (n: ts.ImportDeclaration): boolean => {
  const c = n.importClause;
  if (!c) return true; // import "x": side effects
  if (c.isTypeOnly) return false;
  if (c.name) return true;
  const b = c.namedBindings;
  if (!b || ts.isNamespaceImport(b)) return true;
  return b.elements.length === 0 || b.elements.some((e) => !e.isTypeOnly);
};
const exportLoads = (n: ts.ExportDeclaration): boolean => {
  if (n.isTypeOnly) return false;
  const c = n.exportClause;
  if (!c || ts.isNamespaceExport(c)) return true;
  return c.elements.length === 0 || c.elements.some((e) => !e.isTypeOnly);
};
const factsCache = new Map<string, Facts>();
export const factsOf = (file: string, text: string): Facts => {
  const key = `${file}\u0000${text}`;
  const hit = factsCache.get(key);
  if (hit) return hit;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const f: Facts = { loads: [], actuals: [], mocks: [] };
  const lit = (n: ts.Node | undefined): string | null => (n && ts.isStringLiteralLike(n) ? n.text : null);
  const onVi = (x: ts.Expression) => ts.isIdentifier(x) && x.text === "vi";
  const viName = (n: ts.CallExpression): string | null => {
    const e = n.expression;
    if (ts.isPropertyAccessExpression(e) && onVi(e.expression)) return e.name.text;
    if (ts.isElementAccessExpression(e) && onVi(e.expression)) return lit(e.argumentExpression) ?? "?";
    return null;
  };
  const ACTUAL = new Set(["importActual", "importMock", "requireActual"]);
  const callsActual = (n: ts.Node): boolean => {
    let found = false;
    const scan = (x: ts.Node): void => {
      if (found) return;
      if (ts.isCallExpression(x) && ACTUAL.has(viName(x) ?? "")) found = true;
      else ts.forEachChild(x, scan);
    };
    scan(n);
    return found;
  };
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n)) {
      const s = lit(n.moduleSpecifier);
      if (s && importLoads(n)) f.loads.push(s);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier) {
      const s = lit(n.moduleSpecifier);
      if (s && exportLoads(n)) f.loads.push(s);
    } else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference)) {
      const s = lit(n.moduleReference.expression);
      if (s && !n.isTypeOnly) f.loads.push(s);
    } else if (ts.isCallExpression(n)) {
      const a0 = lit(n.arguments[0]);
      if (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require")) {
        if (a0) f.loads.push(a0);
      }
      const name = viName(n);
      if (name === "mock" || name === "doMock" || name === "?") {
        const fac = n.arguments[1];
        const inline = fac !== undefined && (ts.isArrowFunction(fac) || ts.isFunctionExpression(fac));
        f.mocks.push({ id: a0, real: !inline || (fac as ts.ArrowFunction).parameters.length > 0 || callsActual(fac as ts.Node),
          scoped: name === "doMock" });
      } else if (name !== null && ACTUAL.has(name)) {
        if (a0) f.actuals.push(a0);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  factsCache.set(key, f);
  return f;
};

/** A test file or a file under src/tests (a helper / harness / fixture). */
export const isTestSide = (f: string) => f.startsWith(join(SRC, "tests") + sep) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(f);

const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
const textOf = (f: string, root: string, rootText: string) => (f === root ? rootText : readFileSync(f, "utf8"));

/**
 * One test's runtime picture. mocked = every vi.mock / doMock target (full or partial) of the test and of the test-side helpers that
 * actually run (reached by a runtime import that is not fully mocked; only a hoisted vi.mock is "full": a vi.doMock still counts as a mock
 * of its id but never stops the walk, since a static import loads the real module before a later doMock runs; iterated, because a helper's
 * own full mock can switch another
 * helper off). If that iteration does not settle (helpers that mock each other), the answer is the conservative one over every state
 * seen: mocked = union, full = intersection. computed = a vi.mock / doMock whose id is not a literal (a running helper's or the test's):
 * the guards cannot tell what it replaces, so they report it. reached = every file the test loads through real imports: a fully mocked
 * module is not entered (its factory replaces it), a partially mocked one is, and vi.importActual / importMock always load the real module.
 */
export const walkResolve = (from: string, spec: string): string | null => resolveSpecWith(from, spec, true);

export const walkTest = (testFile: string, text: string): { reached: Set<string>; mocked: Set<string>; full: Set<string>; computed: boolean } => {
  const helperFacts = (full: Set<string>) => {
    const mocked = new Set<string>();
    const nextFull = new Set<string>();
    let computed = false;
    const seen = new Set<string>();
    const stack = [testFile];
    while (stack.length) {
      const f = stack.pop() as string;
      if (seen.has(f)) continue;
      seen.add(f);
      const fa = factsOf(f, textOf(f, testFile, text));
      for (const m of fa.mocks) {
        if (m.id === null) { computed = true; continue; }
        const t = walkResolve(f, m.id);
        if (!t) continue;
        mocked.add(t);
        if (!m.real && !m.scoped) nextFull.add(t);
      }
      for (const sp of fa.loads) {
        const r = walkResolve(f, sp);
        if (r && isTestSide(r) && !full.has(r)) stack.push(r);
      }
      for (const sp of fa.actuals) {
        const r = walkResolve(f, sp);
        if (r && isTestSide(r)) stack.push(r);
      }
    }
    return { mocked, full: nextFull, computed };
  };
  const key = (x: Set<string>) => [...x].sort().join("\n");
  const states: Array<ReturnType<typeof helperFacts>> = [];
  const seenStates = new Set<string>();
  let full = new Set<string>();
  let settled = false;
  for (;;) {
    const st = helperFacts(full);
    states.push(st);
    if (sameSet(st.full, full)) { settled = true; break; }
    if (seenStates.has(key(st.full))) break; // a cycle: helpers switch each other on and off
    seenStates.add(key(full));
    full = st.full;
  }
  const last = states[states.length - 1];
  const mocked = settled ? last.mocked : new Set(states.flatMap((x) => [...x.mocked]));
  full = settled ? last.full : new Set([...last.full].filter((t) => states.every((x) => x.full.has(t))));
  const computed = states.some((x) => x.computed);
  const reached = new Set<string>();
  const stack = [testFile];
  while (stack.length) {
    const f = stack.pop() as string;
    if (reached.has(f)) continue;
    reached.add(f);
    const fa = factsOf(f, textOf(f, testFile, text));
    for (const sp of fa.loads) {
      const r = walkResolve(f, sp);
      if (r && !full.has(r)) stack.push(r);
    }
    for (const sp of fa.actuals) {
      const r = walkResolve(f, sp);
      if (r) stack.push(r);
    }
  }
  return { reached, mocked, full, computed };
};
