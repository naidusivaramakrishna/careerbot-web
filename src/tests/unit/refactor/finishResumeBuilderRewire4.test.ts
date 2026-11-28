/**
 * Stage 3 finish pass 4 for candidate-features/resume-builder (AB#3804): import-only rewire plus three pure moves, moved, not finished.
 * 17 imports in 14 files inside src/modules/candidate-features/resume-builder: the builder's own creation Header names the small foundation/config
 * split door (internalPath, new) and the enhancer split door; ResumeContext and safeStorage name the foundation logger split door;
 * UploadResumeModal names the fixedSuggestionsStorage leaf relatively; the 10 certificationLine imports name the file this pass moved (git mv,
 * byte-identical) from src/app/(resume)/templates/ into resume-builder/templates/; and UploadResumeModal's reuseSavedScan and PriorFixesDialog
 * imports name two new split doors of candidate-features/enhancer, where this pass moved src/utils/reuseSavedScan.ts and
 * src/components/common/PriorFixesDialog.tsx (shared by the builder upload and the ATS report: the reuse_saved_scan flag of the enhancer request
 * and the "keep your earlier fixes?" dialog; the ATS report route keeps the old paths until Stage 5, then reaches the same doors).
 * Each moved file's old path is a bridge. The 3 tests that mocked the old fixedSuggestionsStorage path mock its leaf now.
 * Proves: (1) every row is a specifier-only change of one import line, and each rewired file is the base blob with exactly these lines changed;
 * (2) each new specifier reaches exactly the file the old path re-exports now (door -> that leaf, relative -> that leaf; never an index);
 * (3) every runtime name each rewritten import takes is the very same value at the old and at the new specifier; (4) each moved leaf is the
 * base blob of its old path byte for byte, the bridge text is exact, and the old path hands out exactly the base names, the very same values;
 * (5) no test mocks a rewired old path, except @/lib/logger (its mockers stay), and no test that mocks the old path of a row
 * loads that row's file at run time (mock-aware runtime closure at head: value imports, vi.importActual targets, full-factory mocks not entered);
 * (6) the repointed tests mock the leaf, and before this PR none of them loaded the real leaf except through the mocked old path.
 * The transitive (type-edge) mock walk of finishResumeBuilderRewire.test.ts covers these rows too (BYPASS), except the two logger rows, which
 * (5) proves exactly. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { isStage5Deleted, oldSpec, pathOf } from "./stage5Deleted"; // D2b (AB#3971): a deleted bridge still resolves (its text is read from git history)
import { dirname, join, normalize } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import * as leafCertificationLine from "@/modules/candidate-features/resume-builder/templates/certificationLine";
import * as oldReuseSavedScan from "@/modules/candidate-features/enhancer/reuseSavedScan"; // the old bridge was deleted in Stage 5 D5b (AB#3986)
import * as leafReuseSavedScan from "@/modules/candidate-features/enhancer/reuseSavedScan";
import * as leafPriorFixesDialog from "@/modules/candidate-features/enhancer/PriorFixesDialog";

import { AB3804_REWIRES, undoAB3804 } from "./resumeBuilderRewireAB3804";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const BASE = "f38260ed";
const AB = "AB#3804";
const RB = "src/modules/candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const specOf = (line: string) => (line.match(/["']([^"']+)["'];?\s*$/) as RegExpMatchArray)[1];
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const gitShow = (path: string): string => {
  try {
    return execFileSync("git", ["show", `${BASE}:${path}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
    throw new Error(`finishResumeBuilderRewire4: ${BASE}:${path} is not in this clone; fetch full history (git fetch --unshallow)`);
  }
};
// comments removed, string literals kept
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx"];
// '@/x' -> src/x, './x' or '../x' against the file's folder; the existing file it names (extension probing like the bundler); null for a package
// the fake test files of the revert proofs (not on disk) resolve too, while buildGraph runs
let VIRTUAL: ReadonlySet<string> = new Set();
const rawOf = (from: string, s: string): string | null =>
  s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(from), s)).replace(/\\/g, "/") : null;
const RESOLVED = new Map<string, string | null>();
const resolveOrNull = (from: string, s: string): string | null => {
  const raw = VIRTUAL.size ? rawOf(from, s) : null;
  const fake = raw === null ? undefined : EXTS.map((e) => `${raw}${e}`).find((f) => VIRTUAL.has(f));
  if (fake) return fake;
  const key = `${s.startsWith(".") ? dirname(from) : ""}\n${s}`;
  if (!RESOLVED.has(key)) RESOLVED.set(key, resolveUncached(from, s));
  return RESOLVED.get(key) as string | null;
};
const resolveUncached = (from: string, s: string): string | null => {
  const raw = rawOf(from, s);
  if (raw === null) return null;
  for (const e of EXTS) {
    const f = `${raw}${e}`;
    if (/\.(tsx?|jsx?|mjs)$/.test(f) && (existsSync(join(ROOT, f)) || isStage5Deleted(f))) return f;
  }
  return null;
};
const resolveFile = (from: string, s: string): string => {
  const f = resolveOrNull(from, s);
  if (!f) throw new Error(`cannot resolve ${s} from ${from}`);
  return f;
};
// the one file a bridge or a door re-exports (every `from '...'` in it names that file)
const reExportTarget = (file: string): string => {
  const targets = new Set([...stripComments(read(file)).matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map((m) => resolveFile(file, m[1])));
  if (targets.size !== 1) throw new Error(`${file} re-exports ${targets.size} files`);
  return [...targets][0];
};
const alias = (f: string) => `@/${f.slice("src/".length).replace(/\.(tsx?|jsx?|mjs)$/, "")}`;
const DOOR = /^@\/modules\/[^/]+\/[^/]+\/doors\/[^/]+$/;

type Row = { file: string; before: string; after: string; oldSpec: string; newSpec: string };
const ROWS: Row[] = AB3804_REWIRES.map(([f, before, after]) => ({ file: RB + f, before, after, oldSpec: specOf(before), newSpec: specOf(after) }));
const FILES = [...new Set(ROWS.map((r) => r.file))].sort();
// the leaf each row now loads: the relative target, or the leaf behind the door
const leafOf = (r: Row) => (r.newSpec.startsWith(".") ? resolveFile(r.file, r.newSpec) : reExportTarget(resolveFile(r.file, r.newSpec)));

// the runtime names the imports of `spec` in `file` take: default + named value bindings (`import type` and inline `type X` skipped)
const runtimeNames = (file: string, spec: string): string[] => {
  const sf = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, false, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  let found = 0;
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.moduleSpecifier.text !== spec) continue;
    found += 1;
    const c = st.importClause;
    if (!c) throw new Error(`${file}: side-effect import of ${spec} (not expected)`);
    if (c.isTypeOnly) continue;
    if (c.name) out.push("default");
    const nb = c.namedBindings;
    if (nb && ts.isNamespaceImport(nb)) throw new Error(`${file}: namespace import of ${spec} (not expected)`);
    if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) if (!e.isTypeOnly) out.push((e.propertyName ?? e.name).text);
  }
  if (!found) throw new Error(`${file}: no import declaration of ${spec}`);
  return out;
};

// [old specifier, the '@/' module id the new specifier loads, runtime names the rewritten imports take from it]
const PAIRS: Array<[string, string, string[]]> = (() => {
  const m = new Map<string, Set<string>>();
  for (const r of ROWS) {
    const target = r.newSpec.startsWith(".") ? alias(resolveFile(r.file, r.newSpec)) : r.newSpec;
    const key = `${r.oldSpec}\n${target}`;
    const names = m.get(key) ?? new Set<string>();
    for (const n of runtimeNames(r.file, r.newSpec)) names.add(n);
    m.set(key, names);
  }
  return [...m].map(([k, ns]) => {
    const [o, t] = k.split("\n");
    return [o, t, [...ns].sort()] as [string, string, string[]];
  });
})();

// ---- the three moved files: [old path, leaf, old module, leaf module, runtime names at base, bridge re-export line] ----
// a leaf that starts with "use client" keeps that boundary at its old path: the bridge starts with the same directive (Template1-4 bridge style)
const MV = "@/modules/candidate-features/resume-builder/";
const ENH = "src/modules/candidate-features/enhancer/";
// a null old module: the old path is deleted (certificationLine in Stage 5 D2c, AB#3972), so its text is read from git history and its names are checked on the leaf
const MOVES: Array<[string, string, Mod | null, Mod, string[], string]> = [
  [pathOf("src", "app", "(resume)", "templates", "certificationLine.ts"), `${RB}templates/certificationLine.ts`, null,
    leafCertificationLine as Mod, ["certificationDetailParts", "hasExpiry", "isNeverExpires"],
    `export * from '${MV}templates/certificationLine';`],
  [`${pathOf("src", "utils")}/reuseSavedScan.ts`, `${ENH}reuseSavedScan.ts`, oldReuseSavedScan as Mod, leafReuseSavedScan as Mod,
    ["reuseSavedScanEnabled"], `export * from '@/${ENH.slice(4)}reuseSavedScan';`],
  // the components/common/PriorFixesDialog bridge was deleted in Stage 5 D6a (AB#3994): the leaf stands in for the old module
  [`${pathOf("src", "components")}/common/PriorFixesDialog.tsx`, `${ENH}PriorFixesDialog.tsx`, leafPriorFixesDialog as Mod,
    leafPriorFixesDialog as Mod, ["default"], `export { default } from '@/${ENH.slice(4)}PriorFixesDialog';`],
];

// ---- mocks ----
const gitGrep = (needle: string): string[] => {
  try {
    return stage5GitGrep(["-l", "--untracked", "-F", needle, "--", "src", "tests", "vitest.setup.ts"], { cwd: ROOT, encoding: "utf8" })
      .split("\n").filter(Boolean);
  } catch (err) {
    // git grep exits 1 when nothing matches; any other failure (no repository, no git) must fail the guard, not pass it
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};

const LOGGER_OLD = oldSpec("lib", "logger"); // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): built at runtime, still resolves (virtual)
const T = "src/tests/unit/features/";
// @/lib/logger keeps its mockers (at f38260ed: adminTicketApi.test and two cover-letter tests, full factories); the list is read, not pinned
// (other finish passes repoint logger mocks), and (5) proves that none of them, whatever the list, loads ResumeContext or safeStorage at run time
// every other rewired old path: no test mocks it (the fixedSuggestionsStorage mockers were repointed in this PR, the rest had none)
const BYPASSED_NEVER_MOCKED = [...new Set(ROWS.map((r) => r.oldSpec))].filter((s) => s !== LOGGER_OLD).sort();

const FSS_LEAF = "@/modules/candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage";
const FSS_OLD = oldSpec("app", "(resume)", "builder", "creation", "_utils", "fixedSuggestionsStorage");
// the 3 tests whose vi.mock id moved from the old fixedSuggestionsStorage path to its leaf in this PR (none mocked the leaf before)
const REPOINTED = [`${T}resume-builder-enhancer/UploadResumeModal.test.tsx`, `${T}ats/atsReportPage.test.tsx`,
  `${T}ats/atsReportRefreshPrecedence.test.tsx`];
const LEAF_MOCKERS: Record<string, string[]> = { [FSS_LEAF]: REPOINTED };

// ---- import graph with mocks (value edges only: `import type` / `export type` load nothing) ----
const CODE_EXT = /\.(tsx?|jsx?|mjs)$/;
const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${dir}/${e.name}`)) : CODE_EXT.test(e.name) ? [`${dir}/${e.name}`] : []);
const TYPE_ONLY = /\b(?:import|export)\s+type\s*(?:\{[^}]*\}|\*(?:\s*as\s+\w+)?|\w+)\s*from\s*["'][^"']+["']/g;
const VALUE_SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
const ACTUAL_SPEC = /\bvi\s*\.\s*(?:importActual|importMock)\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*["'`]([^"'`]+)["'`]/g;
type Node = { edges: string[]; actual: string[]; factoryMocks: string[]; mocks: string[]; dynamic: number };
const VI_MOCKS = new Set(["mock", "doMock", "importActual", "importMock"]);
// from the AST: every vi.mock / doMock / importActual / importMock module id (literal, template without ${...}, or import("<literal>")), every
// vi.spyOn(ns, ...) on a namespace import (it replaces an export for every importer of that instance), how many vi.mock / doMock ids cannot be
// read statically, and the hoisted vi.mock calls with a provably full inline factory (no parameter, no importActual / importMock / import() /
// require in its body: the real module is not loaded; a vi.doMock runs after the static imports, so it never keeps a module out)
const readMocks = (file: string, text: string) => {
  const out = { mocks: [] as string[], factory: [] as string[], dynamic: 0 };
  if (!/\bvi\b/.test(text)) return out;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const namespaces = new Map<string, string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st)) continue;
    const nb = st.importClause?.namedBindings;
    if (nb && ts.isNamespaceImport(nb) && ts.isStringLiteral(st.moduleSpecifier)) namespaces.set(nb.name.text, st.moduleSpecifier.text);
  }
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression)
      && n.expression.expression.text === "vi") {
      const fn = n.expression.name.text;
      let arg: ts.Node | undefined = n.arguments[0];
      if (VI_MOCKS.has(fn)) {
        if (arg && ts.isCallExpression(arg) && arg.expression.kind === ts.SyntaxKind.ImportKeyword) arg = arg.arguments[0];
        if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) {
          out.mocks.push(arg.text);
          const f = n.arguments[1];
          const fnNode = f && (ts.isArrowFunction(f) || ts.isFunctionExpression(f)) ? f : null;
          // only a hoisted vi.mock factory replaces the module before the static imports load; vi.doMock is never treated as keeping it out
          if (fn === "mock" && fnNode && fnNode.parameters.length === 0
            && !/\bimport(?:Actual|Mock)\b|\bimport\s*\(|\brequire\s*\(/.test(f.getText(sf))) out.factory.push(arg.text);
        } else if (fn === "mock" || fn === "doMock") out.dynamic += 1;
      } else if (fn === "spyOn" && arg && ts.isIdentifier(arg) && namespaces.has(arg.text)) {
        out.mocks.push(namespaces.get(arg.text) as string);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
// files (tracked or untracked) with a vi.mock / doMock / importActual / importMock call - alias OR relative module id - or a namespace vi.spyOn that
// targets `spec`, read from the AST (a mock written inside a string, as in the revert proofs of the refactor guards, is not a call)
const mockTargets = (file: string, text: string) => readMocks(file, text).mocks.map((m) => resolveOrNull(file, m));
const mockers = (spec: string): string[] => {
  const target = resolveFile("src/x.ts", spec);
  return gitGrep(spec.split("/").pop() as string).filter((f) => CODE_EXT.test(f) && mockTargets(f, read(f)).includes(target)).sort();
};
// `undo`: rebuild the files this PR rewired as they were before it (their AB#3804 lines put back)
const buildGraph = (virtual: Map<string, string> = new Map(), undo = false) => {
  const files = [...walk("src"), ...walk("tests"), "vitest.setup.ts", ...virtual.keys()];
  VIRTUAL = new Set(virtual.keys());
  const rewired = new Set(FILES);
  const graph = new Map<string, Node>();
  for (const f of files) {
    const raw = virtual.get(f) ?? (undo && rewired.has(f) ? undoAB3804(f.slice("src/modules/".length), read(f)) : read(f));
    const code = stripComments(raw);
    const actual = [...code.matchAll(ACTUAL_SPEC)].map((m) => resolveOrNull(f, m[1])).filter((x): x is string => !!x);
    const values = code.replace(TYPE_ONLY, " ").replace(ACTUAL_SPEC, " ");
    const edges = [...values.matchAll(VALUE_SPEC)].map((m) => resolveOrNull(f, m[1])).filter((x): x is string => !!x);
    const mk = readMocks(f, raw);
    const res = (xs: string[]) => xs.map((x) => resolveOrNull(f, x)).filter((x): x is string => !!x);
    graph.set(f, { edges, actual, factoryMocks: res(mk.factory), mocks: res(mk.mocks), dynamic: mk.dynamic });
  }
  VIRTUAL = new Set();
  return graph;
};
// the files a test loads for real: its value imports and vi.importActual targets (transitively) and the setup file's; a module that the test,
// a helper it loads or the setup file mocks with a full factory is not entered. `asBase` maps a mocked id to the id it had before this PR.
const runtimeClosure = (graph: Map<string, Node>, test: string, asBase: Map<string, string> = new Map()) => {
  const reach = (stop: Set<string>) => {
    const seen = new Set<string>([test, "vitest.setup.ts"]);
    const stack = [...seen];
    while (stack.length) {
      const n = graph.get(stack.pop() as string);
      for (const d of [...(n?.edges ?? []), ...(n?.actual ?? []).map((a) => asBase.get(a) ?? a)]) {
        if (seen.has(d) || stop.has(d)) continue;
        seen.add(d);
        stack.push(d);
      }
    }
    return seen;
  };
  const mocked = new Set([...reach(new Set())].flatMap((f) => graph.get(f)?.factoryMocks ?? []).map((m) => asBase.get(m) ?? m));
  return reach(mocked);
};
const isTest = (f: string) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f) && !f.startsWith("src/tests/e2e/")
  && !f.endsWith("refactor/finishResumeBuilderRewire4.test.ts");
// (5) at head: every test that loads a rewired file at run time while it (or a helper it loads, or the setup file) mocks that row's old path,
// or has a vi.mock with a module id that cannot be read statically
const bypassOffenders = (virtual?: Map<string, string>) => {
  const graph = buildGraph(virtual);
  const out: string[] = [];
  for (const t of [...graph.keys()].filter(isTest)) {
    const seen = runtimeClosure(graph, t);
    const loaded = FILES.filter((f) => seen.has(f));
    if (!loaded.length) continue;
    const mocked = new Set([...seen].flatMap((f) => graph.get(f)?.mocks ?? []));
    const dynamic = [...seen].reduce((n, f) => n + (graph.get(f)?.dynamic ?? 0), 0);
    for (const r of ROWS.filter((x) => loaded.includes(x.file))) {
      const old = resolveFile(r.file, r.oldSpec);
      if (mocked.has(old)) out.push(`${t} mocks ${r.oldSpec} and loads ${r.file}`);
    }
    if (dynamic) out.push(`${t} has a vi.mock with a non-literal module id and loads ${loaded.join(", ")}`);
  }
  return [...new Set(out)].sort();
};
// (6) [test, leaf, files] for each repointed (test, leaf) where, before this PR, a file other than the old bridge imported the leaf directly in
// the test's runtime closure: that file loaded the real leaf then and would load the mock now
const realLeafLoads = (virtual?: Map<string, string>, mockersOf: Record<string, string[]> = LEAF_MOCKERS) => {
  const graph = buildGraph(virtual, true);
  const out: string[] = [];
  for (const [leafSpec, tests] of Object.entries(mockersOf)) {
    const leaf = resolveFile("src/x.ts", leafSpec);
    const olds = new Set(ROWS.filter((r) => leafOf(r) === leaf).map((r) => resolveFile(r.file, r.oldSpec)));
    if (!olds.size) throw new Error(`${leafSpec}: no AB#3804 row reaches this leaf`);
    const asBase = new Map([[leaf, [...olds][0]]]);
    for (const t of tests) {
      const bad = [...runtimeClosure(graph, t, asBase)].filter((f) => !olds.has(f) && (graph.get(f)?.edges ?? []).includes(leaf)).sort();
      if (bad.length) out.push(`${t}: ${bad.join(", ")} imported the real ${leaf} before this PR`);
    }
  }
  return out;
};

describe("finish candidate-features/resume-builder import rewire, pass 4 (AB#3804)", () => {
  it("17 rewires in 14 files: 11 relative (resume-builder leaves), 6 split doors", () => {
    expect(ROWS).toHaveLength(17);
    expect(FILES).toHaveLength(14);
    expect(ROWS.filter((r) => r.newSpec.startsWith("."))).toHaveLength(11);
    expect(ROWS.filter((r) => DOOR.test(r.newSpec)).map((r) => r.newSpec).sort()).toEqual([
      "@/modules/candidate-features/enhancer/doors/PriorFixesDialog", "@/modules/candidate-features/enhancer/doors/enhancerApi",
      "@/modules/candidate-features/enhancer/doors/reuseSavedScan", "@/modules/foundation/config/doors/internalPath",
      "@/modules/foundation/logger/doors/logger", "@/modules/foundation/logger/doors/logger"]);
  });

  it.each(ROWS.map((r) => [r.file, r.before] as const))("%s: %s is a specifier-only change of one static import line", (file, before) => {
    const r = ROWS.find((x) => x.file === file && x.before === before) as Row;
    // a static import declaration line (single-line import or the closing `} from` of a multi-line one); no dynamic or side-effect import
    const line = new RegExp(`^\\s*(?:import\\s+(?:type\\s+)?[^;'"]*?\\bfrom\\s*|\\}\\s*from\\s*)(["'])${esc(r.oldSpec)}\\1;?\\s*$`);
    expect(r.before).toMatch(line);
    expect(r.before.split(r.oldSpec)).toHaveLength(2);
    const q = r.before.match(line)?.[1] as string;
    expect(r.after).toBe(r.before.replace(`${q}${r.oldSpec}${q}`, `${q}${r.newSpec}${q}`));
    expect(r.newSpec).not.toMatch(/(?:^|\/)index$/);
    expect(leafOf(r)).not.toMatch(/\/index\.[jt]sx?$/);
  });

  it.each(FILES)("%s is the base blob with only its AB#3804 import lines changed", (file) => {
    // the move guards undo exactly these lines (undoAB3797 puts the AB#3804 lines back first); the result must be the base text, byte for byte
    expect(undoAB3804(file.slice("src/modules/".length), read(file))).toBe(gitShow(file));
  });

  it.each(ROWS.map((r) => [r.file, r.after, r.oldSpec] as const))("%s has the rewritten line %s once and no longer names %s", (file, after, oldSpec) => {
    const text = read(file);
    expect(text.split(/\r?\n/).filter((l) => l === after)).toHaveLength(1);
    const code = stripComments(text);
    expect(code.includes(`"${oldSpec}"`) || code.includes(`'${oldSpec}'`) || code.includes(`\`${oldSpec}\``)).toBe(false);
  });

  it.each(ROWS.map((r) => [r.file, r.oldSpec, r.newSpec] as const))("%s: %s -> %s reaches the file the old bridge re-exports", (file, oldSpec, newSpec) => {
    const oldFile = resolveFile(file, oldSpec);
    expect(read(oldFile), oldFile).toContain("@refactor-bridge");
    const leaf = reExportTarget(oldFile);
    if (newSpec.startsWith(".")) {
      expect(leaf.startsWith(RB), leaf).toBe(true);
      expect(resolveFile(file, newSpec)).toBe(leaf);
    } else {
      // a small split door of the module that holds the leaf, never a module index
      expect(newSpec).toMatch(DOOR);
      expect(reExportTarget(resolveFile(file, newSpec))).toBe(leaf);
    }
  });

  it.each(PAIRS)("%s and %s hand out the very same values", async (oldSpec, target, ns) => {
    // an old bridge deleted in a Stage 5 D PR (D2b, AB#3971) is no longer loaded: only the leaf's names are checked then
    const gone = isStage5Deleted(`src/${oldSpec.slice(2)}.ts`) || isStage5Deleted(`src/${oldSpec.slice(2)}.tsx`);
    const oldMod = gone ? null : ((await import(/* @vite-ignore */ oldSpec)) as Mod);
    const newMod = (await import(/* @vite-ignore */ target)) as Mod;
    expect(ns.length).toBeGreaterThan(0);
    for (const k of ns) {
      expect(k in newMod, `${target} ${k}`).toBe(true);
      expect(newMod[k], `${target} ${k}`).toBeDefined();
      if (oldMod) expect(Object.is(oldMod[k], newMod[k]), `${oldSpec} ${k}`).toBe(true);
    }
  }, 60_000);

  // ---- (4) the three pure moves ----
  it.each(MOVES)("%s: the moved leaf %s is the base blob of the old path, byte for byte", (oldPath, leaf) => {
    expect(read(leaf)).toBe(gitShow(oldPath));
    expect(gitShow(oldPath)).not.toContain("@refactor-bridge");
  });

  it.each(MOVES)("%s: the bridge is exactly the leaf's client directive (if any) + the marker + the re-export of its own leaf", (oldPath, leaf, _o, _l, _n, line) => {
    const client = /^"use client";?\r?\n/.test(read(leaf));
    expect(client).toBe(oldPath.endsWith("PriorFixesDialog.tsx"));
    expect(read(oldPath)).toBe(`${client ? '"use client";\n' : ""}// @refactor-bridge ${AB}: moved to ${leaf} - delete in Stage 5\n${line}\n`);
    expect(reExportTarget(oldPath)).toBe(leaf);
  });

  it.each(MOVES)("%s: old path exports exactly the base runtime names, each the very same value as the leaf", (_p, _l, oldMod, leafMod, expected) => {
    if (oldMod) expect(names(oldMod)).toEqual([...expected].sort());
    expect(names(leafMod)).toEqual([...expected].sort());
    for (const k of expected) {
      if (!oldMod) continue;
      expect(oldMod[k]).toBeDefined();
      expect(Object.is(oldMod[k], leafMod[k])).toBe(true);
    }
  });

  it("no product file outside its module imports a moved leaf by its path (importers outside keep the old paths or use the door)", () => {
    const moduleOf = (f: string) => f.split("/").slice(0, 4).join("/");
    const hits = MOVES.flatMap(([oldPath, leaf]) => gitGrep(alias(leaf)).filter((f) => !f.startsWith("src/tests/") && f !== oldPath
      && moduleOf(f) !== moduleOf(leaf)).map((f) => `${f} -> ${leaf}`));
    expect([...new Set(hits)]).toEqual([]);
    // the two enhancer leaves are reached from resume-builder through their split doors only
    for (const n of ["reuseSavedScan", "PriorFixesDialog"]) expect(reExportTarget(`${ENH}doors/${n}.ts`)).toMatch(new RegExp(`^${ENH}${n}\\.tsx?$`));
    // the ATS report route still reaches PriorFixesDialog and reuseSavedScan through the old paths
    const report = read("src/app/(resume)/atslogin/report/page.tsx");
    expect(report).toContain("\"@/components/common/PriorFixesDialog\"");
    expect(report).toContain("\"@/utils/reuseSavedScan\"");
  });

  // ---- (5) mocks ----
  it("no test mocks a rewired old path, except @/lib/logger", () => {
    expect(BYPASSED_NEVER_MOCKED).toEqual([FSS_OLD, oldSpec("api", "enhancerApi"), oldSpec("app", "(resume)", "templates", "certificationLine"),
      oldSpec("components", "common", "PriorFixesDialog"), oldSpec("lib", "internalPath"), oldSpec("utils", "reuseSavedScan")].sort());
    expect(BYPASSED_NEVER_MOCKED.flatMap((s) => mockers(s).map((f) => `${f} mocks ${s}`))).toEqual([]);
    // self-check: the scan does find the @/lib/logger mockers this pass leaves in place
    expect(mockers(LOGGER_OLD).length).toBeGreaterThan(0);
  });

  it("no test that mocks a row's old path loads that row's file at run time (mock-aware runtime closure)", () => {
    expect(bypassOffenders()).toEqual([]);
    // every @/lib/logger mocker loads neither rewired logger consumer, through any path
    const graph = buildGraph();
    for (const t of mockers(LOGGER_OLD)) {
      const seen = runtimeClosure(graph, t);
      for (const f of [`${RB}creation/_context/ResumeContext.tsx`, `${RB}creation/_utils/safeStorage.ts`]) expect(seen.has(f), `${t} loads ${f}`).toBe(false);
    }
  }, 120_000);

  it("the repointed tests mock the leaf (exact files)", () => {
    expect(REPOINTED).toHaveLength(3);
    for (const [leaf, files] of Object.entries(LEAF_MOCKERS)) expect(mockers(leaf), leaf).toEqual([...files].sort());
  });

  it("mock-aware closure: before this PR no repointed test loaded the real leaf except through the mocked old path", () => {
    expect(realLeafLoads()).toEqual([]);
  }, 120_000);

  it("revert proof: the runtime bypass check flags an old-path mock (direct, through a helper, spyOn) and ignores leaf mocks and type-only imports", () => {
    const fake = "src/tests/unit/refactor/__fake3804__.test.tsx";
    const helper = "src/tests/unit/refactor/__fake3804Helper__.ts";
    // module ids are interpolated, so the regex mock scans of other guards never read these strings as mocks
    const RSS = oldSpec("utils", "reuseSavedScan");
    const LOG = LOGGER_OLD;
    const MODAL = "@/modules/candidate-features/resume-builder/start/_components/UploadResumeModal";
    const modal = `import M from '${MODAL}';\n`;
    const hit = `${fake} mocks @/utils/reuseSavedScan and loads ${RB}start/_components/UploadResumeModal.tsx`;
    expect(bypassOffenders(new Map([[fake, `${modal}vi.mock('${RSS}', () => ({}));`]]))).toContain(hit);
    // through a consumer that loads the leaf (its old-path bridge, safeStorage, was deleted in Stage 5 D2b, AB#3971) and a mocking helper
    expect(bypassOffenders(new Map([[fake, "import '@/tests/unit/refactor/__fake3804Helper__';\nimport S from '@/modules/candidate-features/resume-builder/creation/_utils/safeStorage';"],
      [helper, `vi.mock('${LOG}', () => ({ default: {} }));`]]))).toContain(`${fake} mocks @/lib/logger and loads ${RB}creation/_utils/safeStorage.ts`);
    expect(bypassOffenders(new Map([[fake, `import * as fss from '${FSS_OLD}';\n${modal}vi.spyOn(fss, 'clearStoredFixedSuggestions');`]])))
      .toContain(`${fake} mocks ${FSS_OLD} and loads ${RB}start/_components/UploadResumeModal.tsx`);
    expect(bypassOffenders(new Map([[fake, `${modal}const id = '${RSS}';\nvi.mock(id, () => ({}));`]])))
      .toContain(`${fake} has a vi.mock with a non-literal module id and loads ${RB}start/_components/UploadResumeModal.tsx`);
    // a leaf mock, a type-only import and a consumer kept out by a full-factory mock are fine
    expect(bypassOffenders(new Map([[fake, `${modal}vi.mock('${FSS_LEAF}', () => ({}));`]]))).toEqual([]);
    expect(bypassOffenders(new Map([[fake, `import type { ResumeData } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';\nvi.mock('${LOG}', () => ({}));`]]))).toEqual([]);
    expect(bypassOffenders(new Map([[fake, `${modal}vi.mock('${MODAL}', () => ({ default: () => null }));\nvi.mock('${RSS}', () => ({}));`]]))).toEqual([]);
  }, 120_000);

  it("revert proof: the closure check flags a file that imports the leaf directly and partial factories, and keeps a full-factory mock out", () => {
    const fake = "src/tests/unit/refactor/__fake3804__.test.tsx";
    // UploadResumeModal also loads useFixedTextHighlights, which imports the leaf directly (UploadResumeModal.test mocks it with a full factory)
    const hook = "@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights";
    const use = `import M from '@/modules/candidate-features/resume-builder/start/_components/UploadResumeModal';\nvi.mock('${FSS_LEAF}', () => ({}));\n`;
    expect(realLeafLoads(new Map([[fake, `${use}vi.mock('${hook}', () => ({}));`]]), { [FSS_LEAF]: [fake] })).toEqual([]);
    // the hook loads for real: it loaded the real leaf before
    expect(realLeafLoads(new Map([[fake, use]]), { [FSS_LEAF]: [fake] })).toEqual([
      `${fake}: ${RB}creation/_hooks/useFixedTextHighlights.ts imported the real ${RB}creation/_utils/fixedSuggestionsStorage.ts before this PR`]);
    // partial factories of the hook load it for real too
    const partial = [
      `vi.mock('${hook}', async (orig) => ({ ...(await orig<Record<string, unknown>>()) }));`,
      `vi.mock('${hook}', async () => ({ ...(await vi.importActual<Record<string, unknown>>('${hook}')) }));`,
      `const factory = () => ({});\nvi.mock('${hook}', factory);`,
    ];
    for (const m of partial) expect(realLeafLoads(new Map([[fake, `${use}${m}`]]), { [FSS_LEAF]: [fake] }), m).toHaveLength(1);
  }, 120_000);

  it("the mocker scan reads alias and relative module ids and namespace spies, and skips mocks written inside strings (self-check)", () => {
    const f = "src/tests/unit/features/x/y.test.tsx";
    const sample = `import * as r from "@/utils/reuseSavedScan";\nvi.mock(\n  "${FSS_OLD}",\n  () => ({}));\n`
      + "vi.importActual<{ a: 1 }>(\"../../../../components/common/PriorFixesDialog\");\nvi.spyOn(r, \"reuseSavedScanEnabled\");\n"
      + `const s = "vi.mock('${LOGGER_OLD}', () => ({}))";`;
    expect(mockTargets(f, sample)).toEqual([pathOf("src", "app", "(resume)", "builder", "creation", "_utils", "fixedSuggestionsStorage.ts"),
      `${pathOf("src", "components")}/common/PriorFixesDialog.tsx`, `${pathOf("src", "utils")}/reuseSavedScan.ts`]);
  });
});
