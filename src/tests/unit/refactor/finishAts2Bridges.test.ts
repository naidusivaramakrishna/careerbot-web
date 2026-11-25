/**
 * Stage 3 finish pass of candidate-features/ats (AB#3690; moved, not finished). git mv, file bytes identical except import lines:
 * src/api/resumeatsapi.ts -> ats/api/resumeatsapi.ts, src/lib/atsAnalysisStore.ts -> ats/store/atsAnalysisStore.ts (the scan-owner
 * records of the AB#3661 fix), src/components/common/TargetRolePrompt.tsx -> ats/_components/TargetRolePrompt.tsx, and targetRole.ts
 * from b2c/jobs to candidate-features/resume-core (no b2c file imports it; W3 forbids candidate-features -> b2c). Every old path is a
 * bridge in the repo style (the b2c/jobs one goes through the resume-core split door). The moved resumeatsapi.ts reaches isAuthenticated
 * through the one-name foundation/auth door; the session-cleanup composition root (@/api/authApi) is still loaded on every page that loads
 * it (resumeNavMemory, Header and Sidebar import that bridge) and signIn/signOut callers import it themselves. Proves: (1) each old path exposes exactly its runtime names at base and every value is the very same object
 * as the leaf's (one ATS scan store: the old store path, resumeatsapi's readAtsAnalysis re-export and the leaf are one function); (2) the
 * bridge text is exactly the repo style; (3) no test reaches a moved or rewired file while it mocks an old path that file no longer
 * imports (BYPASSED_BY, transitive import walk that does not enter mocked modules); (4) the repointed tests mock the LEAF (LEAF_MOCKERS);
 * (5) the scanners flag a reverted specifier and a vacuous old-path mock (self-check). Delete together with the bridges in Stage 5.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as oResumeAts from "@/api/resumeatsapi";
import * as oStore from "@/lib/atsAnalysisStore";
import * as oPrompt from "@/components/common/TargetRolePrompt";
import * as oTargetRole from "@/utils/targetRole";
import * as oJobsTargetRole from "@/modules/b2c/jobs/targetRole";

import * as nResumeAts from "@/modules/candidate-features/ats/api/resumeatsapi";
import * as nStore from "@/modules/candidate-features/ats/store/atsAnalysisStore";
import * as nPrompt from "@/modules/candidate-features/ats/_components/TargetRolePrompt";
import * as nTargetRole from "@/modules/candidate-features/resume-core/targetRole";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const ATS = "modules/candidate-features/ats/";
const RC = "modules/candidate-features/resume-core/";
const marker = (leaf: string, ab = "AB#3690") => `// @refactor-bridge ${ab}: moved to src/${leaf} - delete in Stage 5`;

// [old path under src/, leaf under src/, "use client" line 1 (null = none), export line, old module, leaf module, runtime names at base, marker]
const ITEMS: Array<[string, string, string | null, string, Mod, Mod, string[], string]> = [
  ["api/resumeatsapi.ts", `${ATS}api/resumeatsapi.ts`, null, `export * from '@/${ATS}api/resumeatsapi';`, oResumeAts as Mod, nResumeAts as Mod, [
    "clearCacheForResume", "downloadResume", "getAllResumes", "parseResume", "processResumeComplete", "readAtsAnalysis", "runAtsScan",
    "storeAtsAnalysis", "withoutEmbeddedImages"], marker(`${ATS}api/resumeatsapi.ts`)],
  ["lib/atsAnalysisStore.ts", `${ATS}store/atsAnalysisStore.ts`, null, `export * from '@/${ATS}store/atsAnalysisStore';`, oStore as Mod, nStore as Mod, [
    "ATS_SCAN_OWNER_PREFIX", "ATS_SCAN_OWNER_REQUIRED", "ATS_SCAN_PENDING_PREFIX", "ATS_SCAN_PENDING_TTL_MS", "atsScanOwner", "atsScanRequiresOwner",
    "atsScanStamp", "clearAtsScanPending", "findStoredAtsReport", "isAtsScanContested", "isAtsScanPendingInStorage", "keepAtsScanRecordWithScan",
    "markAtsScanPending", "readAtsAnalysis", "recordAtsScanContested", "recordAtsScanOwner", "withAtsScanOwnerRequired"], marker(`${ATS}store/atsAnalysisStore.ts`)],
  ["components/common/TargetRolePrompt.tsx", `${ATS}_components/TargetRolePrompt.tsx`, '"use client";',
    `export { default } from '@/${ATS}_components/TargetRolePrompt';`, oPrompt as Mod, nPrompt as Mod, ["default"], marker(`${ATS}_components/TargetRolePrompt.tsx`)],
  // second move of this file (AB#3463 put it in b2c/jobs): two-AB marker, precedent src/lib/correlationId.ts (AB#2985 AB#3291)
  ["utils/targetRole.ts", `${RC}targetRole.ts`, null, `export * from '@/${RC}targetRole';`, oTargetRole as Mod, nTargetRole as Mod,
    ["cleanTargetRole", "headlineRole", "resolveTargetRole"], marker(`${RC}targetRole.ts`, "AB#3463 AB#3690")],
  // the old module path stays a bridge too, through the resume-core split door (b2c may import candidate-features doors only)
  ["modules/b2c/jobs/targetRole.ts", `${RC}targetRole.ts`, null, `export * from '@/${RC}doors/targetRole';`, oJobsTargetRole as Mod, nTargetRole as Mod,
    ["cleanTargetRole", "headlineRole", "resolveTargetRole"], marker(`${RC}targetRole.ts`)],
];

// moved or rewired file -> the old specifiers it imported at base and no longer imports (a vi.mock of one of these in a test that
// reaches the file would silently stop replacing what the file loads)
const BYPASSED_BY: Record<string, string[]> = {
  // ("./authApi" and "./enhancerApi" at the old location = these @/api bridges; "./parserApi" = @/api/parserApi, still imported)
  [`${ATS}api/resumeatsapi.ts`]: ["@/api/authApi", "@/lib/correlationId", "@/lib/tracing", "@/api/enhancerApi", "@/utils/apiErrorCode",
    "@/utils/targetRole", "@/utils/aiScanResponse", "@/utils/networkError", "@/lib/atsAnalysisStore"],
  [`${ATS}_components/TargetRolePrompt.tsx`]: ["@/utils/targetRole"],
  [`${ATS}login/_components/ATSLoginPage.tsx`]: ["@/api/resumeatsapi", "@/components/common/TargetRolePrompt"],
  [`${ATS}login/report/atsReportCache.ts`]: ["@/api/resumeatsapi", "@/lib/atsAnalysisStore"],
  [`${RC}resumeMappers.ts`]: ["@/utils/targetRole"],
};

// a test that mocks a bypassed old path on purpose: [test file under src/] -> the old paths, with the reason
const ALLOWED: Record<string, string[]> = {
  // partial mock (importOriginal spread) that overrides only refreshAccessToken for resumeNavMemory; the isAuthenticated that the moved
  // resumeatsapi.ts takes from the auth leaf is the real function either way
  "tests/unit/features/ats/atsReportPage.test.tsx": ["@/api/authApi"],
};

// tests whose old-path mocks were repointed to the leaf: [test file under src/, old specifiers it must no longer mock, leaves it mocks]
const T = "tests/unit/";
const CORR = ["@/lib/correlationId", "@/modules/foundation/tracing/correlationId"] as const;
const TRACE = ["@/lib/tracing", "@/modules/foundation/tracing/tracing"] as const;
const ENH = ["@/api/enhancerApi", "@/modules/candidate-features/enhancer/enhancerApi"] as const;
const AUTH = ["@/api/authApi", "@/modules/foundation/auth/authApi"] as const;
const SCAN = ["@/api/resumeatsapi", `@/${ATS}api/resumeatsapi`] as const;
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

const CODE_EXT = [".ts", ".tsx"];
const resolveSpec = (from: string, spec: string): string | null => {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base, ...CODE_EXT.map((e) => base + e), ...CODE_EXT.map((e) => join(base, "index" + e))]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
};
const specifiers = (src: string) =>
  [...src.replace(/\b(?:import|export)\s+type\b[^;]*;/g, "").matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map((m) => m[1]);
const MOCK = /\bvi\s*\.\s*(?:mock|doMock)\s*(?:<[^>]*>)?\s*\(\s*["'`]([^"'`]+)["'`]/g;
// every vi.mock / vi.doMock target; `partial` = its factory pulls the real module back in (importOriginal / vi.importActual), so the
// real module and its imports still load and the walk goes on into it
const mockCalls = (file: string, text: string) => {
  const all = [...text.matchAll(MOCK)];
  return all.flatMap((m, i) => {
    const target = resolveSpec(file, m[1]);
    const end = Math.min(i + 1 < all.length ? (all[i + 1].index as number) : text.length, (m.index as number) + 600);
    return target ? [{ target, partial: /importOriginal|importActual/.test(text.slice(m.index, end)) }] : [];
  });
};
const isTestSide = (f: string) => f.startsWith(join(SRC, "tests") + sep) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(f);
/** A test's mock facts: its own vi.mock calls plus those of every test-side helper it imports (transitively, e.g. a page harness). */
const testMocks = (testFile: string, text: string) => {
  const calls: Array<{ target: string; partial: boolean }> = [];
  const seen = new Set<string>();
  const stack = [testFile];
  while (stack.length) {
    const f = stack.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    const t = f === testFile ? text : readFileSync(f, "utf8");
    calls.push(...mockCalls(f, t));
    for (const sp of specifiers(t)) {
      const r = resolveSpec(f, sp);
      if (r && isTestSide(r)) stack.push(r);
    }
  }
  return { all: new Set(calls.map((c) => c.target)), stops: new Set(calls.filter((c) => !c.partial).map((c) => c.target)) };
};
const mocksOf = (file: string, text: string) => testMocks(file, text).all;
const walkStops = (file: string, text: string) => testMocks(file, text).stops;
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const abs = (p: string) => join(SRC, p);

/** The moved/rewired files a test reaches through real imports (fully mocked modules are not entered; partial mocks are). */
const reached = (testFile: string, text: string): string[] => {
  const mocked = walkStops(testFile, text);
  const watch = new Set(Object.keys(BYPASSED_BY).map(abs));
  const seen = new Set<string>();
  const hits: string[] = [];
  const stack = [testFile];
  while (stack.length) {
    const f = stack.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    if (watch.has(f)) hits.push(f);
    for (const s of specifiers(f === testFile ? text : readFileSync(f, "utf8"))) {
      const r = resolveSpec(f, s);
      if (r && !mocked.has(r)) stack.push(r);
    }
  }
  return hits;
};
/** "<test> mocks <old> but reaches <file>" for every bypassed old-path mock. */
const offendersIn = (testFile: string, text: string): string[] => {
  const mocked = mocksOf(testFile, text);
  const allowed = ALLOWED[rel(testFile)] ?? [];
  return reached(testFile, text).flatMap((f) =>
    (BYPASSED_BY[rel(f)] ?? []).filter((old) => !allowed.includes(old) && mocked.has(resolveSpec(f, old) as string))
      .map((old) => `${rel(testFile)} mocks ${old} but reaches ${rel(f)}`));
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
      const mocked = mocksOf(abs(file), read(file));
      const hits = reached(abs(file), read(file)).map(rel);
      for (const old of olds) {
        expect(mocked.has(resolveSpec(abs(file), old) as string), `${file} mocks ${old}`).toBe(true);
        expect(hits.some((h) => (BYPASSED_BY[h] ?? []).includes(old)), `${file} reaches a consumer that dropped ${old}`).toBe(true);
      }
    }
  });

  it("no moved or rewired file imports an old path it bypasses any more", () => {
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      const specs = specifiers(read(f));
      expect(specs.filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it("no test that reaches a moved or rewired file mocks an old path that file bypasses", () => {
    const offenders = testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    const text = read(file);
    const mocked = [...text.matchAll(MOCK)].map((m) => m[1]);
    for (const [old, leaf] of pairs) {
      expect(mocked, `${file} still mocks ${old}`).not.toContain(old);
      expect(mocked, `${file} must mock ${leaf}`).toContain(leaf);
    }
    expect(reached(abs(file), text).length, `${file} reaches a moved file`).toBeGreaterThan(0);
  });

  it("revert proof: the scanners flag a reverted specifier and a vacuous old-path mock", () => {
    const reverted = read(`${ATS}api/resumeatsapi.ts`).replace("@/modules/foundation/tracing/doors/correlationId", "@/lib/correlationId");
    expect(specifiers(reverted)).toContain("@/lib/correlationId");
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    // probe specifiers are interpolated, so this file's own text never looks like a real mock or import to the scanners
    const P = { tracing: "@/lib/tracing", tracingLeaf: "@/modules/foundation/tracing/tracing", scan: "@/api/resumeatsapi",
      harness: "@/tests/unit/features/mock-interview/mockInterviewPageHarness", useAuth: "@/hooks/useAuth", resumeApi: "@/api/resumeApi" };
    const hit = `tests/unit/synthetic.test.ts mocks ${P.tracing} but reaches ${ATS}api/resumeatsapi.ts`;
    const vacuous = `vi.mock(\n  "${P.tracing}",\n  () => ({}));\nimport { runAtsScan } from "${P.scan}";`;
    expect(offendersIn(fake, vacuous)).toEqual([hit]);
    expect(offendersIn(fake, vacuous.replace(P.tracing, P.tracingLeaf))).toEqual([]);
    // a partial mock (importOriginal) still loads the real module, so the walk goes on through it
    const partial = "async (importOriginal) => ({ ...(await importOriginal()) })";
    const viaPartial = `vi.mock("${P.scan}", ${partial});\nvi.mock("${P.tracing}", () => ({}));\nimport { runAtsScan } from "${P.scan}";`;
    expect(offendersIn(fake, viaPartial)).toEqual([hit]);
    expect(offendersIn(fake, viaPartial.replace(partial, "() => ({})"))).toEqual([]);
    // mocks inside an imported test helper count too (the mock-interview page harness: full useAuth mock, partial resumeApi mock)
    const harness = testMocks(fake, `import "${P.harness}";`);
    expect(harness.all.has(resolveSpec(fake, P.useAuth) as string)).toBe(true);
    expect(harness.stops.has(resolveSpec(fake, P.useAuth) as string)).toBe(true);
    expect(harness.all.has(resolveSpec(fake, P.resumeApi) as string)).toBe(true);
    expect(harness.stops.has(resolveSpec(fake, P.resumeApi) as string)).toBe(false);
    // the scanners ignore this file's own probe text
    expect(testMocks(abs("tests/unit/refactor/finishAts2Bridges.test.ts"), read("tests/unit/refactor/finishAts2Bridges.test.ts")).all.size).toBe(0);
    // a mock of the scan API itself stops the walk: a page test that stubs it does not reach the moved API file
    const page = reached(fake, `vi.mock("@/${ATS}api/resumeatsapi", () => ({}));\nimport x from "@/${ATS}login/_components/ATSLoginPage";`).map(rel);
    expect(page).toContain(`${ATS}login/_components/ATSLoginPage.tsx`);
    expect(page).not.toContain(`${ATS}api/resumeatsapi.ts`);
  });
});
