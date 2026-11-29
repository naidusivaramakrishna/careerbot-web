/**
 * Stage 3 resume-builder finish (AB#3851): the resume list route file and its layout shim, the follow-up the develop2 sync 1126b (AB#3850,
 * develop2 #636) left. Import-only rewire plus one verbatim type move; candidate-features/resume-builder reaches 0 boundary findings and is
 * FINISHED (scripts/boundaries/finished-modules.json).
 * The Next route file src/app/(resume)/builder/start/list/page.tsx took 21 imports through old-path bridges; each now names the module split
 * door that re-exports the same leaf (11 new one-leaf resume-builder doors, a new resume-core primaryResume door, EnhancedResumeSummary added
 * to the resume-core apiTypes type door, the rest existing doors). Its `export interface Resume` moved verbatim into
 * resume-builder/start/list/listPageTypes.ts; the route imports it back through doors/listPageTypes (and still exports the name), and the
 * layout shim start/list/page.ts (the last src/app import inside resume-builder) re-exports it from there. ResumeListPage.test.tsx mocks the
 * ResumeCard / DownloadModal leaves instead of their old paths.
 * Proves: (1) the route file is develop2's file (1d4af52b) with exactly these lines changed, each row a specifier-only change of one static
 * import line; (2) each new specifier is a doors/<name> split door (never an index) that re-exports exactly the leaf the old bridge
 * re-exports; (3) every runtime name each rewired import takes is the very same value (Object.is) at the old and the new specifier;
 * (4) the type move is verbatim, the route's type is the door's (tsc), the door and the shim re-export the leaf (exact text), the shim loads no code; (5) no test that loads the
 * route mocks an old path it bypasses now, the two repointed leaf mocks reach no other product module, and no product file loads the route;
 * (6) resume-builder imports nothing outside src/modules (type-only included), is listed as finished and has its index.ts front door;
 * (7) the apiTypes door changed by one type line and its header comment only.
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, relative, resolve, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { Resume as RouteResume } from "@/app/(resume)/builder/start/list/page";
import type { Resume as DoorResume } from "@/modules/candidate-features/resume-builder/doors/listPageTypes";

import { factsOf, isTestSide, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import {
  AB3851_RESUME_TYPE, AB3851_ROUTE, AB3851_ROUTE_D2, AB3851_ROUTE_REWIRES, AB3851_ROUTE_TYPE_LINES, AB3851_SHIM, AB3851_SHIM_AFTER,
  AB3851_SHIM_BEFORE, AB3851_TEST, AB3851_TEST_REPOINTS, AB3851_TYPES_DOOR, AB3851_TYPES_LEAF, undoAB3851,
} from "./resumeBuilderRewireAB3851";
import { undoSyncAB4027 } from "./syncAB4027";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
// develop2-refactor when this PR started (after the sync 1126b, #660)
const BASE = "f00c66f8";
const MODULE = "src/modules/candidate-features/resume-builder";
const abs = (p: string) => join(ROOT, p);
const rel = (p: string) => relative(ROOT, p).split(sep).join("/");
const read = (p: string) => readFileSync(abs(p), "utf8");
const gitShow = (rev: string, path: string): string => {
  try {
    return execFileSync("git", ["show", `${rev}:${path}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
    throw new Error(`finishResumeBuilderListRoute: ${rev}:${path} is not in this clone; fetch full history (git fetch --unshallow)`);
  }
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// comments removed, string literals kept
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");
const resolveFile = (from: string, s: string): string => {
  const f = resolveSpec(abs(from), s);
  if (!f) throw new Error(`cannot resolve ${s} from ${from}`);
  return rel(f);
};
// the one file a bridge or a door re-exports (every `from '...'` in it names that file)
const reExportTarget = (file: string): string => {
  const targets = new Set([...stripComments(read(file)).matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map((m) => resolveFile(file, m[1])));
  if (targets.size !== 1) throw new Error(`${file} re-exports ${targets.size} files`);
  return [...targets][0];
};
const DOOR = /^@\/modules\/[^/]+\/[^/]+\/doors\/[^/]+$/;
// a src file as an "@/..." specifier (extension dropped), for a dynamic import
const aliasOf = (file: string) => `@/${file.slice("src/".length).replace(/\.tsx?$/, "")}`;

// ---- rows ----
type Row = { before: string; after: string; oldSpec: string; newSpec: string };
const quoted = (line: string) => [...line.matchAll(/(["'])([^"']+)\1/g)].map((m) => m[2]);
const ROWS: Row[] = AB3851_ROUTE_REWIRES.map(([before, after]) => ({ before, after, oldSpec: quoted(before)[0], newSpec: quoted(after)[0] }));
// the runtime names the import of `spec` in `text` takes: default + named value bindings (`import type` and inline `type X` skipped)
const runtimeNames = (text: string, spec: string): string[] => {
  const sf = ts.createSourceFile(AB3851_ROUTE, text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const out: string[] = [];
  let found = 0;
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.moduleSpecifier.text !== spec) continue;
    found += 1;
    const c = st.importClause;
    if (!c) throw new Error(`side-effect import of ${spec} (not expected)`);
    if (c.isTypeOnly) continue;
    if (c.name) out.push("default");
    const nb = c.namedBindings;
    if (nb && ts.isNamespaceImport(nb)) throw new Error(`namespace import of ${spec} (not expected)`);
    if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) if (!e.isTypeOnly) out.push((e.propertyName ?? e.name).text);
  }
  if (found !== 1) throw new Error(`${found} import declarations of ${spec}`);
  return out.sort();
};
// value names that are TypeScript types only (erased at build; `ResumeResponse` is an interface imported without `type`)
const TYPE_ONLY_NAMES = new Set(["ResumeResponse"]);

// ---- mocks ----
const CODE_EXT = /\.(tsx?|jsx?|mjs)$/;
const walk = (dir: string): string[] =>
  readdirSync(abs(dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${dir}/${e.name}`)) : CODE_EXT.test(e.name) ? [`${dir}/${e.name}`] : []);
const ROUTE_ABS = abs(AB3851_ROUTE);
// the old-path files the route file bypasses now (old bridges; one per row)
// Stage 5 D1a (AB#3956) deleted 3 of the 21 old bridges (activeTemplateDomain, SortSelect, ViewModeSelect): a row whose old specifier no
// longer resolves is "gone". Gone rows keep checks (1), the door and the names; the old-bridge parts ((2) bridge text, (3) Object.is, the mock
// walk of that old file) cannot run any more, and a mock of a deleted file cannot load anyway.
const isGone = (oldSpec: string): boolean => resolveSpec(abs(AB3851_ROUTE), oldSpec) === null;
const OLD_FILES = ROWS.filter((r) => !isGone(r.oldSpec)).map((r) => resolveFile(AB3851_ROUTE, r.oldSpec));
// "<test> mocks <old> and loads the route" for each old path the test (or a running helper) mocks while it loads the route at run time
// (`olds`: the revert proof passes an old file deleted in Stage 5, see there)
const offendersIn = (testFile: string, text: string, olds: string[] = OLD_FILES): string[] => {
  const { reached, mocked, computed } = walkTest(abs(testFile), text);
  if (!reached.has(ROUTE_ABS)) return [];
  const out = olds.filter((f) => mocked.has(abs(f))).map((f) => `${testFile} mocks ${f} and loads ${AB3851_ROUTE}`);
  if (computed) out.push(`${testFile} has a computed vi.mock id and loads ${AB3851_ROUTE}`);
  return out;
};
// a file that only re-exports (a bridge, door or index, optionally 'use client'): it hands a mock through, so its importers are what count
const reexportOnly = (f: string): boolean => {
  const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
  return sf.statements.length > 0 && sf.statements.every((st) =>
    (ts.isExportDeclaration(st) && st.moduleSpecifier !== undefined) || (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)));
};
const loadsOf = (f: string) => factsOf(f, readFileSync(f, "utf8")).loads.map((s) => resolveSpec(f, s)).filter((x): x is string => !!x);
const reaches = (d: string, leaf: string, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return loadsOf(d).some((x) => reaches(x, leaf, seen));
};
// the product files `testFile` loads at run time that take `leafSpec` (directly or through re-export-only files): they see its mock
const leafMockSeenBy = (testFile: string, text: string, leafSpec: string): string[] => {
  const leaf = resolveSpec(abs(testFile), leafSpec) as string;
  const { reached, mocked } = walkTest(abs(testFile), text);
  if (!mocked.has(leaf)) return [];
  return [...reached].filter((f) => !isTestSide(f) && !reexportOnly(f) && loadsOf(f).some((d) => reaches(d, leaf))).map(rel).sort();
};
const LEAF_START = "@/modules/candidate-features/resume-builder/start/_components";

// every module specifier a file names in an import / export-from declaration, import() or require(), type-only ones included
const allImportSpecs = (file: string, text: string): string[] => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      out.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])
      && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require"))) {
      out.push(n.arguments[0].text);
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) {
      out.push(n.argument.literal.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};

// a relative specifier stays under src/modules (resolved to a code file, or by path for any other file)
const inModules = (from: string, s: string): boolean => {
  const f = resolveSpec(abs(from), s);
  return (f ? rel(f) : rel(resolve(dirname(abs(from)), s))).startsWith("src/modules/");
};

const API_TYPES = "src/modules/candidate-features/resume-core/doors/apiTypes.ts";
const API_TYPES_HEAD_BEFORE =
  "// Type-only split door of candidate-features/resume-core (AB#3663, AB#3717): only the api.types types resume-builder uses; erased at build, loads no code.\n";
const API_TYPES_HEAD_AFTER =
  "// Type-only split door of candidate-features/resume-core (AB#3663, AB#3717, AB#3851): only the api.types types resume-builder uses (AB#3851: and its\n" +
  "// resume list route file); erased at build, loads no code.\n";
const API_TYPES_ADDED = "export type { EnhancedResumeSummary } from '../types/api.types';\n";

describe("finish candidate-features/resume-builder: the resume list route (AB#3851)", () => {
  it("(1) 21 rewired import lines: 11 resume-builder doors, 7 resume-core doors, the profile, enhancer and logger doors", () => {
    expect(ROWS).toHaveLength(21);
    const count = (prefix: string) => ROWS.filter((r) => r.newSpec.startsWith(prefix)).length;
    expect(count("@/modules/candidate-features/resume-builder/doors/")).toBe(11);
    expect(count("@/modules/candidate-features/resume-core/doors/")).toBe(7);
    expect(ROWS.map((r) => r.newSpec).filter((s) => !s.startsWith("@/modules/candidate-features/resume-")).sort()).toEqual([
      "@/modules/candidate-features/enhancer/doors/enhancerApi", "@/modules/candidate-features/profile/doors/userApi",
      "@/modules/foundation/logger/doors/logger"]);
    expect(new Set(ROWS.map((r) => r.newSpec)).size).toBe(21);
  });

  it.each(ROWS.map((r) => [r.before] as const))("(1) %s is a specifier-only change of one static import line", (before) => {
    const r = ROWS.find((x) => x.before === before) as Row;
    expect(quoted(r.before)).toHaveLength(1);
    const line = new RegExp(`^import\\s+(?:type\\s+)?[^;'"]*?\\bfrom\\s*(["'])${esc(r.oldSpec)}\\1;$`);
    expect(r.before).toMatch(line);
    const q = (r.before.match(line) as RegExpMatchArray)[1];
    expect(r.after).toBe(r.before.replace(`${q}${r.oldSpec}${q}`, `${q}${r.newSpec}${q}`));
    expect(read(AB3851_ROUTE).split("\n").filter((l) => l === r.after)).toHaveLength(1);
  });

  it("(1) the route file is develop2's file (1d4af52b, also the base) with exactly these lines and the type lines changed", () => {
    const d2 = gitShow(AB3851_ROUTE_D2, AB3851_ROUTE);
    expect(gitShow(BASE, AB3851_ROUTE)).toBe(d2);
    // the newer sync AB#4027 (develop2 #710 changed the download call) is put back first: the lines below compare the text this PR made
    const now = undoSyncAB4027(AB3851_ROUTE, read(AB3851_ROUTE));
    expect(undoAB3851(AB3851_ROUTE, now)).toBe(d2);
    // line by line: the 21 rows changed in place, the type block (and the blank line before it) became the 3 type lines
    const before = d2.split("\n");
    const after = now.split("\n");
    const typeLines = AB3851_RESUME_TYPE.split("\n").length - 1;
    expect(after.length).toBe(before.length - 1 - typeLines + AB3851_ROUTE_TYPE_LINES.split("\n").length - 1);
    const changed = before.filter((l) => !after.includes(l));
    expect(changed.filter((l) => !AB3851_RESUME_TYPE.includes(l))).toEqual(ROWS.map((r) => r.before));
    expect(now).not.toMatch(/\binterface\s+Resume\b/);
    expect(now.split(AB3851_ROUTE_TYPE_LINES)).toHaveLength(2);
  });

  it.each(ROWS.map((r) => [r.oldSpec, r.newSpec] as const))("(2) %s -> %s: a split door that re-exports the old bridge's leaf", (oldSpec, newSpec) => {
    expect(newSpec).toMatch(DOOR);
    const door = resolveFile(AB3851_ROUTE, newSpec);
    if (isGone(oldSpec)) {
      // the old bridge was deleted in Stage 5 D1a: the door still re-exports exactly one real leaf inside a module
      const goneLeaf = reExportTarget(door);
      expect(goneLeaf).toMatch(/^src\/modules\//);
      expect(goneLeaf).not.toMatch(/\/index\.[jt]sx?$/);
      return;
    }
    const bridge = resolveFile(AB3851_ROUTE, oldSpec);
    expect(read(bridge).split("\n").slice(0, 5).join("\n")).toContain("@refactor-bridge");
    const leaf = reExportTarget(bridge);
    expect(leaf).toMatch(/^src\/modules\//);
    expect(leaf).not.toMatch(/\/index\.[jt]sx?$/);
    expect(reExportTarget(door)).toBe(leaf);
  });

  it.each(ROWS.map((r) => [r.oldSpec, r.newSpec] as const))("(3) %s and %s hand out the very same values", async (oldSpec, newSpec) => {
    const names = runtimeNames(read(AB3851_ROUTE), newSpec).filter((n) => !TYPE_ONLY_NAMES.has(n));
    expect(runtimeNames(gitShow(BASE, AB3851_ROUTE), oldSpec).filter((n) => !TYPE_ONLY_NAMES.has(n))).toEqual(names);
    const gone = isGone(oldSpec); // old bridge deleted in Stage 5 D1a: no old module to compare, the names above still pin the exports
    const oldMod = gone ? {} : ((await import(/* @vite-ignore */ aliasOf(resolveFile(AB3851_ROUTE, oldSpec)))) as Mod);
    const newMod = (await import(/* @vite-ignore */ newSpec)) as Mod;
    for (const n of names) {
      expect(n in newMod, n).toBe(true);
      if (!gone) expect(Object.is(oldMod[n], newMod[n]), n).toBe(true);
      expect(newMod[n], n).toBeDefined();
    }
    // the one row with no runtime name is the type-only api.types import; ResumeResponse is a type (erased)
    if (!names.length) expect(newSpec).toBe("@/modules/candidate-features/resume-core/doors/apiTypes");
  }, 60_000);

  it("(4) the Resume type moved verbatim; the route takes it from the door, the door and the shim re-export the leaf; the shim loads no code", () => {
    const d2 = gitShow(AB3851_ROUTE_D2, AB3851_ROUTE);
    expect(d2.split(`\n\n${AB3851_RESUME_TYPE}`)).toHaveLength(2);
    expect(read(AB3851_TYPES_LEAF)).toBe(
      "// Type of the resume list page (AB#3851, resume-builder list finish): moved here verbatim from the Next route file\n" +
      "// src/app/(resume)/builder/start/list/page.tsx, which imports it back through doors/listPageTypes (a route file is not a module home).\n" +
      AB3851_RESUME_TYPE);
    expect(resolveFile(AB3851_ROUTE, AB3851_TYPES_DOOR)).toBe(`${MODULE}/doors/listPageTypes.ts`);
    expect(gitShow(BASE, AB3851_SHIM)).toBe(AB3851_SHIM_BEFORE);
    expect(read(AB3851_SHIM)).toBe(AB3851_SHIM_AFTER);
    expect(undoAB3851(AB3851_SHIM, read(AB3851_SHIM))).toBe(AB3851_SHIM_BEFORE);
    // the route's type is the door's (tsc); the door, the leaf and the shim are pinned by their exact text (the door in splitDoors.test.ts:
    // a type-only re-export of exactly Resume from ../start/list/listPageTypes), so no test names a module-internal file (W6, Codex r2 P2)
    expectTypeOf<RouteResume>().toEqualTypeOf<DoorResume>();
    expect(read(`${MODULE}/doors/listPageTypes.ts`).split("\n").filter((l) => l && !l.startsWith("//")))
      .toEqual(["export type { Resume } from '../start/list/listPageTypes';"]);
    // the shim loads nothing at run time (type-only re-export; read from the AST, not imported)
    expect(factsOf(abs(AB3851_SHIM), read(AB3851_SHIM)).loads).toEqual([]);
  });

  it("(5) the list page test mocks the ResumeCard and DownloadModal leaves, not their old paths", () => {
    const now = read(AB3851_TEST);
    for (const [before, after] of AB3851_TEST_REPOINTS) {
      expect(now.split("\n").filter((l) => l === after)).toHaveLength(1);
      expect(now.split("\n").filter((l) => l === before)).toHaveLength(0);
    }
    expect(undoAB3851(AB3851_TEST, now)).toBe(gitShow(BASE, AB3851_TEST));
    const ids = factsOf(abs(AB3851_TEST), now).mocks.map((m) => m.id);
    expect(ids).toContain(`${LEAF_START}/ResumeCard`);
    expect(ids).toContain(`${LEAF_START}/DownloadModal`);
  });

  it("(5) no product file loads the route; no test that loads it mocks an old path it bypasses now", () => {
    const product = walk("src").filter((f) => !isTestSide(abs(f)) && f !== AB3851_ROUTE);
    expect(product.filter((f) => factsOf(abs(f), read(f)).loads.some((s) => resolveSpec(abs(f), s) === ROUTE_ABS))).toEqual([]);
    // only test-side files can load the route, and only by naming it: check every one that does (type-only imports are not loads)
    const loaders = walk("src").filter((f) => isTestSide(abs(f)) && read(f).includes("builder/start/list/page")
      && factsOf(abs(f), read(f)).loads.some((s) => resolveSpec(abs(f), s) === ROUTE_ABS));
    expect(loaders).toEqual([AB3851_TEST]);
    const tests = walk("src").filter((f) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f) && read(f).includes("builder/start/list/page"));
    expect(tests.length).toBeGreaterThan(1);
    expect(tests.flatMap((t) => offendersIn(t, read(t)))).toEqual([]);
    expect(walkTest(abs(AB3851_TEST), read(AB3851_TEST)).reached.has(ROUTE_ABS)).toBe(true);
  }, 120_000);

  it("(5) the two repointed leaf mocks reach no product module but the route (which took them through the old bridges before)", () => {
    for (const n of ["ResumeCard", "DownloadModal"]) {
      expect(leafMockSeenBy(AB3851_TEST, read(AB3851_TEST), `${LEAF_START}/${n}`), n).toEqual([AB3851_ROUTE]);
    }
  }, 120_000);

  it("(6) resume-builder is finished: no import outside src/modules (type-only included), listed, index.ts front door", () => {
    const files = walk(MODULE).filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length).toBeGreaterThan(100);
    const outside = files.flatMap((f) => allImportSpecs(f, read(f))
      .filter((s) => (s.startsWith("@/") && !s.startsWith("@/modules/")) || (s.startsWith(".") && !inModules(f, s)))
      .map((s) => `${f}|${s}`));
    expect(outside).toEqual([]);
    const finished = JSON.parse(read("scripts/boundaries/finished-modules.json")).finished as string[];
    expect(finished).toContain(MODULE);
    expect(finished.filter((m) => m === MODULE)).toHaveLength(1);
    expect(existsSync(abs(`${MODULE}/index.ts`))).toBe(true);
  });

  it("(7) the apiTypes door gained the one type the route file takes (and its header comment), nothing else", () => {
    const base = gitShow(BASE, API_TYPES);
    expect(base.split(API_TYPES_HEAD_BEFORE)).toHaveLength(2);
    expect(read(API_TYPES)).toBe(base.replace(API_TYPES_HEAD_BEFORE, () => API_TYPES_HEAD_AFTER) + API_TYPES_ADDED);
  });

  it("revert proof: the line pin rejects a reverted row, and the mock walk flags an old-path mock next to the route", () => {
    const r = ROWS.find((x) => x.newSpec.endsWith("/doors/ResumeCard")) as Row;
    expect(() => undoAB3851(AB3851_ROUTE, read(AB3851_ROUTE).replace(r.after, () => r.before))).toThrow(/exactly once/);
    // the old ResumeCard bridge is deleted (Stage 5 D2c, AB#3972; a mock of a deleted path is banned by the stage5-deleted gate). Stage 5 S2
    // (AB#4009) deleted the last old bridge of the 21 rows (lib/logger), so the live list is empty and the mock walk is proven on the logger
    // row's old file as it ran before the deletion: walkResolve lands the deleted bridge on its virtual path, as the walk itself does
    expect(OLD_FILES).toEqual([]);
    const live = ROWS.find((x) => x.newSpec === "@/modules/foundation/logger/doors/logger") as Row;
    const fake = "src/tests/unit/refactor/__fake3851__.test.tsx";
    // ids are interpolated, so the regex mock scans of other guards never read these strings as mocks
    const route = `@/${AB3851_ROUTE.slice("src/".length).replace(/\.tsx$/, "")}`;
    const oldFile = rel(walkResolve(ROUTE_ABS, live.oldSpec) as string);
    const text = `import P from '${route}';\n${["vi", `mock('${aliasOf(oldFile)}', () => ({}));`].join(".")}\n`;
    expect(offendersIn(fake, text, [oldFile])).toEqual([`${fake} mocks ${oldFile} and loads ${AB3851_ROUTE}`]);
    expect(offendersIn(fake, `import P from '${route}';\n`, [oldFile])).toEqual([]);
    // a leaf mock is fine, and an old-path mock without the route is not this guard's concern
    expect(offendersIn(fake, `import P from '${route}';\n${["vi", `mock('${LEAF_START}/ResumeCard', () => ({}));`].join(".")}\n`, [oldFile]))
      .toEqual([]);
  }, 120_000);
});
