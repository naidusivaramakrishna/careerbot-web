/**
 * Shared by finishAts2Bridges.test.ts and finishJobmatchAtsRewire.test.ts (AB#3690, Codex change review): what a test really loads and
 * mocks, read from the TypeScript AST (not a regex scan, so comments, strings and template literals never count). Precedent:
 * finishProfileRewire.test.ts factsOf. Test-only helper (not a test file); delete with those guards in Stage 5.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

import ts from "typescript";

export const SRC = join(process.cwd(), "src");
const CODE_EXT = [".ts", ".tsx", ".js", ".jsx", ".mjs"];

/** The file an "@/..." or relative specifier lands on (null for packages and anything that does not resolve). */
export const resolveSpec = (from: string, spec: string): string | null => {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base, ...CODE_EXT.map((e) => base + e), ...CODE_EXT.map((e) => join(base, "index" + e))]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
};

/**
 * loads: runtime import / export-from / import() / require() (`import type` / `export type` are erased and not counted);
 * actuals: vi.importActual / vi.importMock / vi.requireActual (they load the real module whatever is mocked);
 * mocks: vi.mock / vi.doMock (also vi["mock"]) with the literal id (null when computed) and real = the real module still loads:
 * no factory (automock imports the original), a factory that takes a parameter (importOriginal, any name), a factory that is not
 * written inline, or a factory that calls vi.importActual / importMock / requireActual anywhere inside it.
 */
export type Facts = { loads: string[]; actuals: string[]; mocks: Array<{ id: string | null; real: boolean }> };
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
      if (s && !n.importClause?.isTypeOnly) f.loads.push(s);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier) {
      const s = lit(n.moduleSpecifier);
      if (s && !n.isTypeOnly) f.loads.push(s);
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
        f.mocks.push({ id: a0, real: !inline || (fac as ts.ArrowFunction).parameters.length > 0 || callsActual(fac as ts.Node) });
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
 * actually run (reached by a runtime import that is not fully mocked; fixpoint, because a helper's own full mock can switch another
 * helper off). reached = every file the test loads through real imports: a fully mocked module is not entered (its factory replaces
 * it), a partially mocked one is, and vi.importActual / importMock always load the real module.
 */
export const walkTest = (testFile: string, text: string): { reached: Set<string>; mocked: Set<string>; full: Set<string> } => {
  let full = new Set<string>();
  let mocked = new Set<string>();
  for (let round = 0; round < 6; round += 1) {
    const nextFull = new Set<string>();
    const nextMocked = new Set<string>();
    const seen = new Set<string>();
    const stack = [testFile];
    while (stack.length) {
      const f = stack.pop() as string;
      if (seen.has(f)) continue;
      seen.add(f);
      const fa = factsOf(f, textOf(f, testFile, text));
      for (const m of fa.mocks) {
        const t = m.id === null ? null : resolveSpec(f, m.id);
        if (!t) continue;
        nextMocked.add(t);
        if (!m.real) nextFull.add(t);
      }
      for (const sp of fa.loads) {
        const r = resolveSpec(f, sp);
        if (r && isTestSide(r) && !full.has(r)) stack.push(r);
      }
      for (const sp of fa.actuals) {
        const r = resolveSpec(f, sp);
        if (r && isTestSide(r)) stack.push(r);
      }
    }
    mocked = nextMocked;
    if (sameSet(nextFull, full)) break;
    full = nextFull;
  }
  const reached = new Set<string>();
  const stack = [testFile];
  while (stack.length) {
    const f = stack.pop() as string;
    if (reached.has(f)) continue;
    reached.add(f);
    const fa = factsOf(f, textOf(f, testFile, text));
    for (const sp of fa.loads) {
      const r = resolveSpec(f, sp);
      if (r && !full.has(r)) stack.push(r);
    }
    for (const sp of fa.actuals) {
      const r = resolveSpec(f, sp);
      if (r) stack.push(r);
    }
  }
  return { reached, mocked, full };
};
