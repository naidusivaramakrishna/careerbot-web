/**
 * Stage 3 small finish pass 2 (AB#3837): b2c/jobmatch and candidate-features/resume-core.
 * - b2c/jobmatch: src/components/ErrorPopupModal.tsx (only jobmatch Overview imports it) moved byte-identical into
 *   src/modules/b2c/jobmatch/ui/ErrorPopupModal.tsx; the old path is a bridge. jobmatch has no legacy import left (finished).
 * - resume-core: parserApi -> foundation/http + foundation/tracing split doors; resumeApi -> its own ./resumeRegion leaf and the
 *   resume-builder type door (type-only); useHasParsedResume / useLatestParsedResume -> the own ../resumeApi leaf. Only the
 *   institution shim (hooks/useInstitutionResource, owner-held) stays on a legacy path.
 * Proves: (1) every bypassed old path and its new target give the very same runtime objects (Object.is); (2) the moved file equals the
 * original (sha256) and the bridge is the exact text; (3) the rewired files import the new specifiers and none of the old ones; (4) no test
 * that loads a rewired file still mocks the old path it bypasses (AST walk, mockWalkAB3690.walkTest), so the mocks repointed to the leaves
 * keep replacing what the code loads. Delete with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import NewErrorPopupModal from "@/modules/b2c/jobmatch/ui/ErrorPopupModal";
import oldHttp, * as oldHttpNs from "@/lib/http";
import doorHttp, * as doorHttpNs from "@/modules/foundation/http/doors/http";
import * as oldRegion from "@/modules/candidate-features/resume-core/resumeRegion"; // the old lib/resumeRegion bridge was deleted in Stage 5 D5a (AB#3985): the leaf stands in
import * as leafRegion from "@/modules/candidate-features/resume-core/resumeRegion";
// the src/api/resumeApi bridge was deleted in Stage 5 D6b (AB#3995): its text is read from git history, the leaf stands in
import * as leafResumeApi from "@/modules/candidate-features/resume-core/resumeApi";
import type { CustomField as OldCustomField, CustomSection as OldCustomSection } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext"; // the old _context/ResumeContext bridge was deleted in Stage 5 D2b (AB#3971): the leaf stands in
import type { CustomField as DoorCustomField, CustomSection as DoorCustomSection } from "@/modules/candidate-features/resume-builder/doors/resumeContextTypes";

import { SRC, factsOf, isTestSide, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { isStage5Deleted, oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const specifiers = (p: string) =>
  [...read(p).matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
const sameValues = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const keys = Object.keys(b).filter((k) => k !== "__esModule").sort();
  expect(keys.length).toBeGreaterThan(0);
  expect(Object.keys(a).filter((k) => k !== "__esModule").sort()).toEqual(keys);
  for (const k of keys) expect(Object.is(a[k], b[k]), k).toBe(true);
};

const RC = "modules/candidate-features/resume-core/";
// [file (under src), old specifier it no longer imports, what it imports now]
const REWIRES: Array<[string, string, string]> = [
  ["modules/b2c/jobmatch/Overview.tsx", oldSpec("components", "ErrorPopupModal"), "./ui/ErrorPopupModal"],
  [`${RC}hooks/useHasParsedResume.ts`, oldSpec("api", "resumeApi"), "../resumeApi"],
  [`${RC}hooks/useLatestParsedResume.ts`, oldSpec("api", "resumeApi"), "../resumeApi"],
  [`${RC}resumeApi.ts`, oldSpec("lib", "resumeRegion"), "./resumeRegion"],
  [`${RC}resumeApi.ts`, oldSpec("app", "(resume)", "builder", "creation", "_context", "ResumeContext"), "@/modules/candidate-features/resume-builder/doors/resumeContextTypes"],
  [`${RC}parserApi.ts`, "@/lib/http", "@/modules/foundation/http/doors/http"],
  [`${RC}parserApi.ts`, oldSpec("lib", "tracing"), "@/modules/foundation/tracing/doors/tracing"],
];
// type-only rewires load nothing at runtime, so no mock can be bypassed by them
const TYPE_ONLY = new Set([oldSpec("app", "(resume)", "builder", "creation", "_context", "ResumeContext")]);

// tests whose vi.mock of a bypassed old path was repointed to the leaf in this PR (the leaf mock replaces the module for the old bridge,
// the split door and the leaf alike): [test file under src/, old id it no longer mocks, leaf id it mocks now]
const TRACING = [oldSpec("lib", "tracing"), "@/modules/foundation/tracing/tracing"] as const;
const LEAF_MOCKERS: Array<readonly [string, string, string]> = [
  ["tests/unit/api/downloadResumePdfStyledBody.test.ts", ...TRACING],
  ["tests/unit/api/parserApi.authErrors.test.ts", ...TRACING],
  ["tests/unit/api/parserApi.downloadContract.test.ts", ...TRACING],
  ["tests/unit/features/jobmatch/customizationBackendContract.test.ts", ...TRACING],
  ["tests/unit/features/jobmatch/Overview.test.tsx", oldSpec("components", "ErrorPopupModal"), "@/modules/b2c/jobmatch/ui/ErrorPopupModal"],
];

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));

/** Targets of vi.spyOn(ns, ...) where `ns` is a namespace import (`import * as ns from "<spec>"`) of the same file (TypeScript AST). */
const namespaceSpies = (file: string, text: string): Set<string> => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const ns = new Map<string, string>();
  const spied = new Set<string>();
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && n.importClause?.namedBindings
      && ts.isNamespaceImport(n.importClause.namedBindings)) {
      const target = resolveSpec(file, n.moduleSpecifier.text);
      if (target) ns.set(n.importClause.namedBindings.name.text, target);
    } else if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "spyOn"
      && n.arguments[0] && ts.isIdentifier(n.arguments[0]) && ns.has(n.arguments[0].text)) {
      spied.add(ns.get(n.arguments[0].text) as string);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return spied;
};

/**
 * "<test> mocks <old> and loads <file>" for every test that loads a rewired file at runtime and still replaces the old path it bypasses:
 * a vi.mock / doMock of it (the test's own or a running helper's, mockWalkAB3690.walkTest; a computed mock id counts as a possible one) or a
 * vi.spyOn on a namespace import of it, in the test or in any test-side helper the test runs (walkTest's reached set; a spy on the old
 * bridge's namespace never reaches the leaf the rewired file now loads).
 */
const offenders = (files: Map<string, string> = new Map(testFiles().map((f) => [f, readFileSync(f, "utf8")]))) => {
  // an old path a Stage 5 PR deleted keeps its row (AB#3964, ai-review P2): it cannot resolve, so only the computed-mock check applies to it
  // (a literal mock of it fails gate G2 and stage5DeletedMocks.test.ts), instead of dropping the row and letting a computed mock pass
  const pairs = REWIRES.filter(([, old]) => !TYPE_ONLY.has(old)).map(([file, old]) => ({
    file: join(SRC, file),
    old,
    // walkResolve also lands on a deleted bridge (virtual file, the walk's own view), so a mock of the deleted resumeApi path is still flagged
    target: walkResolve(join(SRC, file), old) ?? `deleted:${old}`,
  }));
  for (const p of pairs) expect(p.target, p.old).toBeTruthy();
  const out: string[] = [];
  for (const [f, text] of files) {
    const w = walkTest(f, text);
    const spies = new Set<string>();
    for (const h of [f, ...[...w.reached].filter((r) => r !== f && isTestSide(r))]) {
      for (const s of namespaceSpies(h, h === f ? text : readFileSync(h, "utf8"))) spies.add(s);
    }
    for (const p of pairs) {
      if ((w.mocked.has(p.target) || spies.has(p.target) || w.computed) && w.reached.has(p.file)) out.push(`${rel(f)} mocks ${p.old} and loads ${rel(p.file)}`);
    }
  }
  return out.sort();
};

describe("small finish pass 2 (AB#3837): ErrorPopupModal moved into b2c/jobmatch", () => {
  it("the old path was deleted in Stage 5 D1c (AB#3964; 0 importers) and the moved component is a client component", () => {
    expect(isStage5Deleted(pathOf("src", "components", "ErrorPopupModal.tsx"))).toBe(true);
    expect(typeof NewErrorPopupModal).toBe("function");
  });

  it("the moved file is byte-identical to the original", () => {
    expect(sha(read("modules/b2c/jobmatch/ui/ErrorPopupModal.tsx"))).toBe("0147ea381477cc03ada97070518608fa263bbeb956e1288e34f5f49eaf0b7a7c"); // gitleaks:allow (sha256 file pin, not a secret)
  });
});

describe("small finish pass 2 (AB#3837): rewired old paths and their new targets are the same objects", () => {
  it("@/lib/http and the foundation/http door", () => {
    expect(Object.is(oldHttp, doorHttp)).toBe(true);
    sameValues(oldHttpNs as Record<string, unknown>, doorHttpNs as Record<string, unknown>);
  });

  it("@/lib/resumeRegion and the resume-core resumeRegion leaf", () => {
    sameValues(oldRegion as Record<string, unknown>, leafRegion as Record<string, unknown>);
  });

  it("@/api/resumeApi (bridge deleted in D6b) re-exported exactly the resume-core resumeApi leaf", () => {
    const text = stage5DeletedText(`${pathOf("src", "api")}/resumeApi.ts`);
    expect(text).toContain("export * from '@/modules/candidate-features/resume-core/resumeApi';");
    expect(Object.keys(leafResumeApi).filter((k) => k !== "__esModule").length).toBeGreaterThan(0);
  });

  it("type identity (checked by tsc): the ResumeContext CustomSection / CustomField types through the resume-builder type door", () => {
    expectTypeOf<OldCustomSection>().toEqualTypeOf<DoorCustomSection>();
    expectTypeOf<OldCustomField>().toEqualTypeOf<DoorCustomField>();
  });
});

describe("small finish pass 2 (AB#3837): imports", () => {
  it.each(REWIRES)("%s imports %s no more, it imports %s", (file, old, now) => {
    const found = specifiers(file);
    expect(found).not.toContain(old);
    expect(found).toContain(now);
  });

  it("the resume-builder type door is imported type-only (it loads no code)", () => {
    expect(read(`${RC}resumeApi.ts`)).toContain(
      "import type { CustomSection, CustomField } from '@/modules/candidate-features/resume-builder/doors/resumeContextTypes';");
  });

  it("no test that loads a rewired file mocks the old path it bypasses", () => {
    expect(offenders()).toEqual([]);
  });

  it.each(LEAF_MOCKERS)("%s mocks %s no more, it mocks %s", (file, old, leaf) => {
    const ids = factsOf(join(SRC, file), read(file)).mocks.map((m) => m.id);
    expect(ids).not.toContain(old);
    expect(ids).toContain(leaf);
    expect(resolveSpec(join(SRC, file), leaf), leaf).toBeTruthy();
  });

  it("revert proof: the scan flags a test that mocks a bypassed old path and loads the rewired file", () => {
    const fake = join(SRC, "tests/unit/__fake_small2__.test.tsx");
    const probe = (old: string, imp: string) => new Map([[fake, `import X from "${imp}";\nvi.mock("${old}", () => ({}));\n`]]);
    expect(offenders(probe("@/lib/http", "@/modules/candidate-features/resume-core/parserApi"))).toEqual([
      `tests/unit/__fake_small2__.test.tsx mocks @/lib/http and loads ${RC}parserApi.ts`]);
    expect(offenders(probe(oldSpec("api", "resumeApi"), "@/modules/candidate-features/resume-core/hooks/useHasParsedResume"))).toEqual([
      `tests/unit/__fake_small2__.test.tsx mocks ${oldSpec("api", "resumeApi")} and loads ${RC}hooks/useHasParsedResume.ts`]);
    // a vi.spyOn on a namespace import of the old bridge is flagged too
    expect(offenders(new Map([[fake, `import * as http from "@/lib/http";\nimport X from "@/modules/candidate-features/resume-core/parserApi";\n` +
      `vi.spyOn(http, "isAiServiceUnavailable");\n`]]))).toEqual([`tests/unit/__fake_small2__.test.tsx mocks @/lib/http and loads ${RC}parserApi.ts`]);
    // ... also when the spy sits in a test-side helper the test runs (fixture finishSmallModules2Rewire.fixture.ts), not when it is fully mocked
    const HELPER = "@/tests/unit/refactor/finishSmallModules2Rewire.fixture";
    const viaHelper = `import "${HELPER}";\nimport X from "@/modules/candidate-features/resume-core/parserApi";\n`;
    expect(offenders(new Map([[fake, viaHelper]]))).toEqual([`tests/unit/__fake_small2__.test.tsx mocks @/lib/http and loads ${RC}parserApi.ts`]);
    expect(offenders(new Map([[fake, viaHelper + `vi.mock("${HELPER}", () => ({}));\n`]]))).toEqual([]);
    // a full mock of the rewired file keeps it out: nothing to flag
    expect(offenders(new Map([[fake, `import X from "@/modules/candidate-features/resume-core/parserApi";\nvi.mock("@/lib/http", () => ({}));\n` +
      `vi.mock("@/modules/candidate-features/resume-core/parserApi", () => ({}));\n`]]))).toEqual([]);
  });
});
