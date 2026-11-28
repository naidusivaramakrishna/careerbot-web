/**
 * Stage 3 finish pass of candidate-features/ats (AB#3690; moved, not finished). git mv, file bytes identical except import lines:
 * src/api/resumeatsapi.ts -> ats/api/resumeatsapi.ts, src/lib/atsAnalysisStore.ts -> ats/store/atsAnalysisStore.ts (the scan-owner
 * records of the AB#3661 fix), src/components/common/TargetRolePrompt.tsx -> ats/_components/TargetRolePrompt.tsx, and targetRole.ts
 * from b2c/jobs to candidate-features/resume-core (no b2c file imports it; W3 forbids candidate-features -> b2c). Every old path is a
 * bridge in the repo style (the b2c/jobs one goes through the resume-core split door). The moved resumeatsapi.ts reaches isAuthenticated
 * through the one-name foundation/auth door; signIn/signOut callers import the session-cleanup composition root (@/api/authApi) themselves
 * (AB#3846 later moved resumeNavMemory's refreshAccessToken to the foundation/auth door too; the Header still imports the bridge). Proves: (1) each old path exposes exactly its runtime names at base and every value is the very same object
 * as the leaf's (one ATS scan store: the old store path, resumeatsapi's readAtsAnalysis re-export and the leaf are one function); (2) the
 * bridge text is exactly the repo style; (3) no test reaches a moved or rewired file while it mocks an old path that file no longer
 * imports (BYPASSED_BY, transitive import walk that does not enter mocked modules); (4) the repointed tests mock the LEAF (LEAF_MOCKERS);
 * (5) the scanners flag a reverted specifier and a vacuous old-path mock (self-check). Delete together with the bridges in Stage 5.
 */
import { readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";

import * as oStore from "@/modules/candidate-features/ats/store/atsAnalysisStore";
import * as oTargetRole from "@/modules/candidate-features/resume-core/targetRole";

import * as nResumeAts from "@/modules/candidate-features/ats/api/resumeatsapi";
import * as nStore from "@/modules/candidate-features/ats/store/atsAnalysisStore";
import * as nPrompt from "@/modules/candidate-features/ats/_components/TargetRolePrompt";
import * as nTargetRole from "@/modules/candidate-features/resume-core/targetRole";
import { isStage5Deleted, oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

type Mod = Record<string, unknown>;
// the api/resumeatsapi bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in for the old module, the bridge text comes from git history
const oResumeAts = nResumeAts;
const read = (p: string) => (isStage5Deleted(`src/${p}`) ? stage5DeletedText(`src/${p}`) : readFileSync(join(SRC, p), "utf8"));
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const ATS = "modules/candidate-features/ats/";
const RC = "modules/candidate-features/resume-core/";
const marker = (leaf: string, ab = "AB#3690") => `// @refactor-bridge ${ab}: moved to src/${leaf} - delete in Stage 5`;

// [old path under src/, leaf under src/, "use client" line 1 (null = none), export line, old module, leaf module, runtime names at base, marker]
const ITEMS: Array<[string, string, string | null, string, Mod, Mod, string[], string]> = [
  [`${pathOf("api")}/resumeatsapi.ts`, `${ATS}api/resumeatsapi.ts`, null, `export * from '@/${ATS}api/resumeatsapi';`, oResumeAts as Mod, nResumeAts as Mod, [
    "clearCacheForResume", "downloadResume", "getAllResumes", "parseResume", "processResumeComplete", "readAtsAnalysis", "runAtsScan",
    "storeAtsAnalysis", "withoutEmbeddedImages"], marker(`${ATS}api/resumeatsapi.ts`)],
  [`${pathOf("lib")}/atsAnalysisStore.ts`, `${ATS}store/atsAnalysisStore.ts`, null, `export * from '@/${ATS}store/atsAnalysisStore';`, oStore as Mod, nStore as Mod, [
    "ATS_SCAN_OWNER_PREFIX", "ATS_SCAN_OWNER_REQUIRED", "ATS_SCAN_PENDING_PREFIX", "ATS_SCAN_PENDING_TTL_MS", "atsScanOwner", "atsScanRequiresOwner",
    "atsScanStamp", "clearAtsScanPending", "findStoredAtsReport", "isAtsScanContested", "isAtsScanPendingInStorage", "keepAtsScanRecordWithScan",
    "markAtsScanPending", "readAtsAnalysis", "recordAtsScanContested", "recordAtsScanOwner", "withAtsScanOwnerRequired"], marker(`${ATS}store/atsAnalysisStore.ts`)],
  // the components/common/TargetRolePrompt bridge was deleted in Stage 5 D6a (AB#3994): the leaf stands in for the old module, its text comes from git history
  [`${pathOf("components")}/common/TargetRolePrompt.tsx`, `${ATS}_components/TargetRolePrompt.tsx`, '"use client";',
    `export { default } from '@/${ATS}_components/TargetRolePrompt';`, nPrompt as Mod, nPrompt as Mod, ["default"], marker(`${ATS}_components/TargetRolePrompt.tsx`)],
  // second move of this file (AB#3463 put it in b2c/jobs): two-AB marker, precedent src/lib/correlationId.ts (AB#2985 AB#3291)
  [`${pathOf("utils")}/targetRole.ts`, `${RC}targetRole.ts`, null, `export * from '@/${RC}targetRole';`, oTargetRole as Mod, nTargetRole as Mod,
    ["cleanTargetRole", "headlineRole", "resolveTargetRole"], marker(`${RC}targetRole.ts`, "AB#3463 AB#3690")],
  // the in-module b2c/jobs shim (targetRole.ts, through the resume-core split door) was deleted in Stage 5 D1c (AB#3964; 0 importers)
];

// moved or rewired file -> the old specifiers it imported at base and no longer imports (a vi.mock of one of these in a test that
// reaches the file would silently stop replacing what the file loads)
const BYPASSED_BY: Record<string, string[]> = {
  // ("./authApi" and "./enhancerApi" at the old location = these @/api bridges; "./parserApi" = @/api/parserApi: AB#3807 moved parserApi to resume-core and rewired this import
  // to its door; finishApiClientsBridges.test.ts guards that bypass)
  [`${ATS}api/resumeatsapi.ts`]: [oldSpec("api", "authApi"), oldSpec("lib", "correlationId"), oldSpec("lib", "tracing"), oldSpec("api", "enhancerApi"), oldSpec("utils", "apiErrorCode"),
    oldSpec("utils", "targetRole"), oldSpec("utils", "aiScanResponse"), oldSpec("utils", "networkError"), oldSpec("lib", "atsAnalysisStore")],
  [`${ATS}_components/TargetRolePrompt.tsx`]: [oldSpec("utils", "targetRole")],
  [`${ATS}login/_components/ATSLoginPage.tsx`]: [oldSpec("api", "resumeatsapi"), oldSpec("components", "common", "TargetRolePrompt")],
  [`${ATS}login/report/atsReportCache.ts`]: [oldSpec("api", "resumeatsapi"), oldSpec("lib", "atsAnalysisStore")],
  [`${RC}resumeMappers.ts`]: [oldSpec("utils", "targetRole")],
};

// a test that mocks a bypassed old path on purpose: [test file under src/] -> the old paths, with the reason
// (AB#3846: atsReportPage.test.tsx, the one entry, now mocks the auth leaf: resumeNavMemory takes refreshAccessToken from the auth door)
const ALLOWED: Record<string, string[]> = {};

// tests whose old-path mocks were repointed to the leaf: [test file under src/, old specifiers it must no longer mock, leaves it mocks]
const T = "tests/unit/";
const CORR = [oldSpec("lib", "correlationId"), "@/modules/foundation/tracing/correlationId"] as const; // the bridge was deleted in Stage 5 B-final
const TRACE = [oldSpec("lib", "tracing"), "@/modules/foundation/tracing/tracing"] as const;
const ENH = [oldSpec("api", "enhancerApi"), "@/modules/candidate-features/enhancer/enhancerApi"] as const;
const AUTH = [oldSpec("api", "authApi"), "@/modules/foundation/auth/authApi"] as const; // the bridge was deleted in Stage 5 K-auth-2 (AB#4003)
const SCAN = [oldSpec("api", "resumeatsapi"), `@/${ATS}api/resumeatsapi`] as const;
type Pairs = ReadonlyArray<readonly [string, string]>;
// (ATSHomePage.test.tsx and ATSLoginPage.test.tsx keep their @/api/resumeatsapi mock: they render test-local wrappers, no product file)
const LEAF_MOCKERS: Array<[string, Pairs]> = [
  ...["leaveDuringScan", "scanOwner", "scanProgress"].map((n) => [`${T}features/ats/ATSLoginPage.${n}.test.tsx`, [SCAN]] as [string, Pairs]),
  ...["resumeatsapi.apiBase", "resumeatsapi.errors", "resumeatsapi.networkFailure", "resumeatsapi.scanStages", "storeAtsAnalysis"]
    .map((n) => [`${T}api/${n}.test.ts`, [AUTH, CORR, TRACE, ENH]] as [string, Pairs]),
  [`${T}api/resumeatsapi.runAtsScan.test.ts`, [CORR, TRACE, ENH]],
  [`${T}api/resumeatsapi.enhanceGateway.test.ts`, [AUTH, CORR, TRACE]],
  [`${T}api/withoutEmbeddedImages.test.ts`, [AUTH, ENH]],
  [`${T}features/dashboard/FirstTimeDashboard.scanClaim.test.tsx`, [CORR, TRACE, ENH]],
  [`${T}features/dashboard/FirstTimeDashboard.targetRole.test.tsx`, [CORR, TRACE, ENH]],
];

// runtime loads (type-only erased), from the TypeScript AST
const specifiers = (text: string, file = abs("x.ts")) => factsOf(file, text).loads;
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
function abs(p: string) {
  return join(SRC, p);
}

/** The moved/rewired consumers (BYPASSED_BY keys) a test loads at runtime (mockWalkAB3690.walkTest). */
const reached = (testFile: string, text: string): string[] => {
  const watch = new Set(Object.keys(BYPASSED_BY).map(abs));
  return [...walkTest(testFile, text).reached].filter((f) => watch.has(f));
};
/** "<test> mocks <old> but reaches <file>" for every bypassed old-path vi.mock / doMock (the test's own or a running helper's). */
const offendersIn = (testFile: string, text: string): string[] => {
  const { reached: all, mocked, computed } = walkTest(testFile, text);
  const allowed = ALLOWED[rel(testFile)] ?? [];
  const hit = Object.keys(BYPASSED_BY).filter((f) => all.has(abs(f)));
  return hit.flatMap((f) => [
    // walkResolve, as the walk itself: an old path deleted in Stage 5 still lands on its (virtual) file, so a mock of it is still caught
    ...BYPASSED_BY[f].filter((old) => !allowed.includes(old) && mocked.has(walkResolve(abs(f), old) as string))
      .map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    // a vi.mock whose id is not a literal cannot be checked: report it instead of trusting it
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));

describe("candidate-features/ats finish pass bridges (AB#3690)", () => {
  it.each(ITEMS)("%s exposes its base runtime names, each the very same object as the leaf's", (_o, _l, _c, _e, oldMod, newMod, base) => {
    expect(names(oldMod)).toEqual(base);
    expect(names(newMod)).toEqual(base);
    for (const n of base) expect(Object.is(oldMod[n], newMod[n]), n).toBe(true);
  });

  it.each(ITEMS)("%s is a bridge in the repo style and the leaf is the real code", (oldPath, leaf, client, line, _o, _n, _b, mark) => {
    const lines = read(oldPath).trimEnd().split("\n");
    const body = client ? lines.slice(1) : lines;
    if (client) expect(lines[0]).toBe(client);
    expect(body).toEqual([mark, line]);
    expect(read(leaf).length).toBeGreaterThan(1000);
    if (client) expect(read(leaf).split(/\r?\n/)[0]).toBe(client);
  });

  it("one ATS scan store: the old store path, resumeatsapi's re-export and the leaf hand out the very same functions", () => {
    expect(oStore.readAtsAnalysis).toBe(nStore.readAtsAnalysis);
    expect(oResumeAts.readAtsAnalysis).toBe(nStore.readAtsAnalysis);
    expect(nResumeAts.readAtsAnalysis).toBe(nStore.readAtsAnalysis);
    expect(oStore.keepAtsScanRecordWithScan).toBe(nStore.keepAtsScanRecordWithScan);
    expect(oStore.recordAtsScanOwner).toBe(nStore.recordAtsScanOwner);
    expect(oStore.atsScanOwner).toBe(nStore.atsScanOwner);
  });

  // the ATS error normalisation (a thrown "credit / quota / 402" message -> one user text) moved byte-identical; also run by
  // resumeatsapi.enhanceGateway.test.ts
  it("the moved resumeatsapi.ts keeps the scan-error normalisation block verbatim", () => {
    // (the file has CRLF line ends, kept by the move)
    expect(read(`${ATS}api/resumeatsapi.ts`).replace(/\r\n/g, "\n")).toContain([
      "    // Detect and normalize credit/quota errors",
      "    const lowerMsg = message.toLowerCase();",
      '    if (lowerMsg.includes("credit") ||',
      '        lowerMsg.includes("quota") ||',
      '        lowerMsg.includes("insufficient") ||',
      '        lowerMsg.includes("limit exceeded") ||',
      '        lowerMsg.includes("payment required") ||',
      '        lowerMsg.includes("402")) {',
      "      message = \"You don't have enough credits to analyze this resume. Please upgrade your plan or purchase credits.\";",
      "    } else if (isNetworkFetchFailure(err)) {",
      "      message = NETWORK_FAILURE_MESSAGE;",
      "    }",
    ].join("\n"));
  });

  it("the ALLOWED old-path mocks are still real (no stale entry)", () => {
    for (const [file, olds] of Object.entries(ALLOWED)) {
      const { mocked } = walkTest(abs(file), read(file));
      const hits = reached(abs(file), read(file)).map(rel);
      for (const old of olds) {
        expect(mocked.has(resolveSpec(abs(file), old) as string), `${file} mocks ${old}`).toBe(true);
        expect(hits.some((h) => (BYPASSED_BY[h] ?? []).includes(old)), `${file} reaches a consumer that dropped ${old}`).toBe(true);
      }
    }
  });

  it("no moved or rewired file imports an old path it bypasses any more", () => {
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      const specs = specifiers(read(f), abs(f));
      expect(specs.filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it("no test that reaches a moved or rewired file mocks an old path that file bypasses", () => {
    const offenders = testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    const text = read(file);
    const mocked = factsOf(abs(file), text).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked, `${file} still mocks ${old}`).not.toContain(old);
      expect(mocked, `${file} must mock ${leaf}`).toContain(leaf);
    }
    expect(reached(abs(file), text).length, `${file} reaches a moved file`).toBeGreaterThan(0);
  });

  it("revert proof: the scanners flag a reverted specifier and a vacuous old-path mock", () => {
    const leafFile = `${ATS}api/resumeatsapi.ts`;
    const reverted = read(leafFile).replace("@/modules/foundation/tracing/doors/correlationId", oldSpec("lib", "correlationId"));
    expect(specifiers(reverted, abs(leafFile))).toContain(oldSpec("lib", "correlationId"));
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    // the lib/correlationId bridge was deleted in Stage 5 B-final: its old specifier is built at runtime (walkResolve still lands on its path)
    const P = { tracing: oldSpec("lib", "correlationId"), tracingLeaf: "@/modules/foundation/tracing/correlationId", scan: oldSpec("api", "resumeatsapi"), leaf: `@/${ATS}api/resumeatsapi`,
      harness: "@/tests/unit/features/mock-interview/mockInterviewPageHarness", useAuth: oldSpec("hooks", "useAuth"), resumeApi: oldSpec("api", "resumeApi"),
      helper: "@/tests/unit/refactor/mockWalkAB3690.fixture" };
    const hit = `tests/unit/synthetic.test.ts mocks ${P.tracing} but reaches ${leafFile}`;
    const useScan = `import { runAtsScan } from "${P.scan}";`;
    const vacuous = `vi.mock(\n  "${P.tracing}",\n  () => ({}));\n${useScan}`;
    expect(offendersIn(fake, vacuous)).toEqual([hit]);
    expect(offendersIn(fake, vacuous.replace(P.tracing, P.tracingLeaf))).toEqual([]);
    // only a FULL mock of the bridge stops the walk; a factory that loads the real module (a parameter of any name, vi.importActual
    // inside, no factory = automock) does not
    const scanMock = (factory: string) => `vi.mock("${P.scan}"${factory});\nvi.mock("${P.tracing}", () => ({}));\n${useScan}`;
    expect(offendersIn(fake, scanMock(", () => ({})"))).toEqual([]);
    expect(offendersIn(fake, scanMock(", async (importOriginal) => ({ ...(await importOriginal()) })"))).toEqual([hit]);
    expect(offendersIn(fake, scanMock(", async (orig) => ({ ...(await orig()) })"))).toEqual([hit]);
    expect(offendersIn(fake, scanMock(`, async () => ({ ...(await vi.importActual("${P.scan}")) })`))).toEqual([hit]);
    expect(offendersIn(fake, scanMock(""))).toEqual([hit]);
    // vi.importActual loads the real module even when it is fully mocked
    expect(offendersIn(fake, `vi.mock("${P.scan}", () => ({}));\nvi.mock("${P.tracing}", () => ({}));\nconst real = await vi.importActual("${P.scan}");`)).toEqual([hit]);
    // a type-only import loads nothing (also a named import whose every binding is `type X`); a value binding beside it does
    expect(reached(fake, `import type { ScanStage } from "${P.scan}";`)).toEqual([]);
    expect(reached(fake, `import { type ScanStage } from "${P.scan}";`)).toEqual([]);
    expect(reached(fake, `export { type ScanStage } from "${P.scan}";`)).toEqual([]);
    expect(reached(fake, `import { type ScanStage, runAtsScan } from "${P.scan}";`).map(rel)).toEqual([leafFile]);
    // a computed vi.mock id is reported, not trusted
    expect(offendersIn(fake, `const id = "${P.tracing}";\nvi.mock(id, () => ({}));\n${useScan}`))
      .toEqual([`tests/unit/synthetic.test.ts has a computed vi.mock id and reaches ${leafFile}`]);
    // two helpers that fully mock each other never settle: the walk takes the conservative answer (cycle fixtures; A also mocks the
    // correlationId leaf: until Stage 5 B-final deleted it, the old lib/correlationId bridge, which this row then reported as an offender)
    const cyc = (x: string) => `@/tests/unit/refactor/mockWalkAB3690.cycle${x}.fixture`;
    const cycle = walkTest(fake, `import "${cyc("A")}";\nimport "${cyc("B")}";\n${useScan}`);
    expect(cycle.mocked.has(resolveSpec(fake, P.tracingLeaf) as string)).toBe(true); // every mock counts
    expect(cycle.full.size).toBe(0); // nothing stops the walk
    expect(cycle.reached.has(abs(leafFile))).toBe(true);
    // mocks of a helper count when the helper runs, and not when the test fully mocks the helper itself
    expect(reached(fake, `import "${P.helper}";\n${useScan}`)).toEqual([]);
    expect(reached(fake, `vi.mock("${P.helper}", () => ({}));\nimport "${P.helper}";\n${useScan}`).map(rel)).toEqual([leafFile]);
    const harness = walkTest(fake, `import "${P.harness}";`);
    // (the hooks/useAuth bridge was deleted in Stage 5 K-pay-2 (AB#4001): walkResolve lands on its virtual file, as the walk does)
    expect(harness.mocked.has(walkResolve(fake, P.useAuth) as string)).toBe(true);
    expect(harness.full.has(walkResolve(fake, P.useAuth) as string)).toBe(true);
    // (the api/resumeApi bridge was deleted in Stage 5 D6b (AB#3995): walkResolve lands on its virtual file, as the walk does)
    expect(harness.mocked.has(walkResolve(fake, P.resumeApi) as string)).toBe(true);
    expect(harness.full.has(walkResolve(fake, P.resumeApi) as string)).toBe(false);
    // the AST scan ignores this file's own probe strings
    expect(factsOf(abs("tests/unit/refactor/finishAts2Bridges.test.ts"), read("tests/unit/refactor/finishAts2Bridges.test.ts")).mocks).toEqual([]);
    // a page test that fully mocks the scan API reaches the page but not the moved API file
    const page = reached(fake, `vi.mock("${P.leaf}", () => ({}));\nimport x from "@/${ATS}login/_components/ATSLoginPage";`).map(rel);
    expect(page).toContain(`${ATS}login/_components/ATSLoginPage.tsx`);
    expect(page).not.toContain(leafFile);
  });
});
