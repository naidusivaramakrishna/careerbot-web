/**
 * Stage 3 finish b2c/jobmatch + candidate-features/ats import rewire (AB#3642). Neither module is finished ("moved, not finished"):
 * parserApi, ErrorPopupModal and ResumeContext still sit at old paths (listed in REMAINING; AB#3690 later moved resumeatsapi and
 * TargetRolePrompt into the ats module). Everything else that reached an old-path bridge now reaches its own module by a relative path, or another module by a small
 * split door (doors/<name>.ts, one leaf each).
 * Proves: (1) every rewired old bridge exports the very same values as its new target (Object.is); (2) the legacy imports that remain in
 * the two modules are exactly the listed ones (shrink only); (3) no test that renders the two modules still mocks an old path they now
 * bypass (transitive import walk; BYPASSED_NEVER_MOCKED); (4) the scans detect a reverted specifier (revert proof).
 * Delete together with the bridges in Stage 5.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const ROOTS = ["modules/b2c/jobmatch", "modules/candidate-features/ats"].map((r) => join(SRC, r));

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const specifiers = (src: string) =>
  [...src.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map((m) => m[1]);
const LEGACY = /^@\/(api|lib|utils|hooks|contexts|components|app|types|config)\//;
const legacyOf = (src: string) => specifiers(src).filter((s) => LEGACY.test(s));
const moduleFiles = ROOTS.flatMap(walk).filter((f) => /\.(ts|tsx)$/.test(f));

// [old bridge path, what the two modules import now]
const REWIRED: Array<[string, string]> = [
  ["@/api/extensionApi", "@/modules/b2c/jobs/doors/extensionApi"],
  ["@/api/layoutOptions", "@/modules/candidate-features/resume-core/doors/layoutOptions"],
  ["@/api/resumeApi", "@/modules/candidate-features/resume-core/doors/resumeApi"],
  ["@/app/(jobs)/jobmatch/_components/analysis/analysisDraft", "@/modules/b2c/jobmatch/analysis/analysisDraft"],
  ["@/app/(jobs)/jobmatch/_components/analysis/resultsSummary", "@/modules/b2c/jobmatch/analysis/resultsSummary"],
  ["@/app/(jobs)/jobmatch/_components/analysis/sectionItems", "@/modules/b2c/jobmatch/analysis/sectionItems"],
  ["@/app/(jobs)/jobmatch/_components/highlighter/JDHighlighter", "@/modules/b2c/jobmatch/highlighter/JDHighlighter"],
  ["@/app/(jobs)/jobmatch/_components/resume/ResumePreview", "@/modules/b2c/jobmatch/resume/ResumePreview"],
  ["@/app/(jobs)/jobmatch/_components/resume/jobMatchTemplates", "@/modules/b2c/jobmatch/resume/jobMatchTemplates"],
  ["@/app/(jobs)/jobmatch/_components/ui/LoadingAnimation", "@/modules/b2c/jobmatch/ui/LoadingAnimation"],
  ["@/app/(resume)/builder/creation/_utils/scoreSectionRouting", "@/modules/candidate-features/resume-builder/doors/scoreSectionRouting"],
  ["@/app/(resume)/builder/creation/_utils/templateStyles", "@/modules/candidate-features/resume-builder/doors/templateStyles"],
  ["@/app/(resume)/builder/creation/_utils/typography", "@/modules/candidate-features/resume-builder/doors/typography"],
  ["@/app/(resume)/templates/Template2", "@/modules/candidate-features/resume-builder/doors/Template2"],
  ["@/app/(resume)/templates/Template3", "@/modules/candidate-features/resume-builder/doors/Template3"],
  ["@/app/(resume)/templates/Template4", "@/modules/candidate-features/resume-builder/doors/Template4"],
  ["@/app/(resume)/templates/_utils/careerLevel", "@/modules/candidate-features/resume-builder/doors/careerLevel"],
  ["@/app/(resume)/templates/_utils/domainSectionOrder", "@/modules/candidate-features/resume-builder/doors/domainSectionOrder"],
  ["@/app/browse-templates/_components/CatalogueThumbnail", "@/modules/candidate-features/resume-builder/doors/CatalogueThumbnail"],
  ["@/components/SignUpModal", "@/modules/foundation/session-ui/doors/SignUpModal"],
  ["@/components/common/AutoPaginator", "@/modules/foundation/ui/doors/AutoPaginator"],
  ["@/components/common/SafeHTML", "@/modules/foundation/ui/doors/SafeHTML"],
  ["@/config/company", "@/modules/foundation/config/doors/company"],
  ["@/hooks/useAuth", "@/modules/foundation/session-ui/doors/useAuth"],
  ["@/hooks/useElapsedSeconds", "@/modules/assessment-runner/kit/doors/useElapsedSeconds"],
  ["@/lib/job-match/bands", "@/modules/b2c/jobmatch/bands"],
  ["@/lib/job-match/metricBlank", "@/modules/b2c/jobmatch/metricBlank"],
  ["@/lib/job-match/sectionImpact", "@/modules/b2c/jobmatch/sectionImpact"],
  ["@/lib/sanitizeHtml", "@/modules/foundation/utils/doors/sanitizeHtml"],
  ["@/utils/apiErrorCode", "@/modules/foundation/utils/doors/apiErrorCode"],
  ["@/utils/jobmatchSession", "@/modules/b2c/jobmatch/jobmatchSession"],
  ["@/utils/networkError", "@/modules/candidate-features/ats/networkError"],
  ["@/utils/resumeMappers", "@/modules/candidate-features/resume-core/doors/resumeMappers"],
  ["@/utils/validators", "@/modules/foundation/utils/doors/validators"],
  ["@/app/(landing)/_components/LandingNavbar", "@/modules/b2c/marketing/doors/LandingNavbar"],
];

// legacy specifiers that remain in the two modules, per file (shrink only)
const REMAINING: Record<string, string[]> = {
  "modules/b2c/jobmatch/Overview.tsx": ["@/components/ErrorPopupModal", "@/api/parserApi"],
  "modules/b2c/jobmatch/analysis/AnalysisContent.tsx": ["@/api/parserApi"],
  "modules/b2c/jobmatch/resume/JobMatchStructuralPreview.tsx": ["@/app/(resume)/builder/creation/_context/ResumeContext"],
  // "@/lib/resumeNavMemory": develop2 sync 2026-11-25 (AB#3660, develop2 cbb5bef3 = PRs #602 + #604) added it; session/account code
  // (Stage 5). AB#3690 moved resumeatsapi, atsAnalysisStore and TargetRolePrompt into the ats module (their old imports here are gone).
  "modules/candidate-features/ats/login/_components/ATSLoginPage.tsx": ["@/lib/resumeNavMemory"],
  // AB#3690 moved this file in: the legacy parser API (getResume) has no module home yet
  "modules/candidate-features/ats/api/resumeatsapi.ts": ["@/api/parserApi"],
};

// old paths the two modules now bypass: a vi.mock of one of these in a test that renders them would silently stop replacing what they load
const BYPASSED_NEVER_MOCKED = REWIRED.map(([o]) => o).filter((o) => !o.includes("LandingNavbar"));
// ATS HomePage keeps the old LandingNavbar bridge (W3), only the jobmatch module bypasses it: its mocks matter only for tests reaching jobmatch
const NAVBAR_OLD = "@/app/(landing)/_components/LandingNavbar";
// tests that mock a bypassed path and reach the modules only through a file that still imports the old path (none today)
const ALLOWED_MOCKERS: string[] = [];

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
const MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<[^>]*>)?\s*\(\s*["'`]([^"'`]+)["'`]/g;
// every vi.mock / doMock / importActual / importMock target of a test AND of the test-side helpers it imports (AB#3690, Codex review);
// `stops` = the targets the walk must not enter: only vi.mock / doMock whose factory does not load the real module back
// (importOriginal / vi.importActual = a partial mock: the real module and its imports still load; vi.importActual alone mocks nothing)
const isTestSide = (f: string) => f.startsWith(join(SRC, "tests") + sep) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(f);
const mockFacts = (testFile: string, text: string) => {
  const all = new Set<string>();
  const stops = new Set<string>();
  const seen = new Set<string>();
  const stack = [testFile];
  while (stack.length) {
    const f = stack.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    const t = f === testFile ? text : readFileSync(f, "utf8");
    const calls = [...t.matchAll(MOCK)];
    calls.forEach((m, i) => {
      const target = resolveSpec(f, m[1]);
      if (!target) return;
      all.add(target);
      const end = Math.min(i + 1 < calls.length ? (calls[i + 1].index as number) : t.length, (m.index as number) + 600);
      const isMock = /^vi\s*\.\s*(?:mock|doMock)\b/.test(m[0]);
      if (isMock && !/importOriginal|importActual/.test(t.slice(m.index, end))) stops.add(target);
    });
    for (const sp of specifiers(t)) {
      const r = resolveSpec(f, sp);
      if (r && isTestSide(r)) stack.push(r);
    }
  }
  return { all, stops };
};
const mockedBy = (file: string, text: string) => mockFacts(file, text).all;
// files AB#3690 moved into ats later (api/resumeatsapi.ts, store/atsAnalysisStore.ts, _components/TargetRolePrompt.tsx): none of them
// imported a REWIRED old path, and finishAts2Bridges.test.ts guards their own bypassed paths per consumer, so reaching one of them is not
// a reach of this rewire (the walk still goes through them)
const LATER_MOVES = ["api/resumeatsapi.ts", "store/atsAnalysisStore.ts", "_components/TargetRolePrompt.tsx"].map((f) => join(ROOTS[1], f));
// does a test file reach one of the two modules' files through real imports (mocked modules are not entered)?
const reachesModules = (testFile: string, text: string, roots: string[] = ROOTS): boolean => {
  const mocked = mockFacts(testFile, text).stops;
  const seen = new Set<string>();
  const stack = [testFile];
  while (stack.length) {
    const f = stack.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    if (f !== testFile && !LATER_MOVES.includes(f) && roots.some((r) => f.startsWith(r + sep))) return true;
    const t = f === testFile ? text : readFileSync(f, "utf8");
    for (const s of specifiers(t.replace(/\bimport\s+type\b[^;]*;/g, ""))) {
      const r = resolveSpec(f, s);
      if (r && !mocked.has(r)) stack.push(r);
    }
  }
  return false;
};
const testFiles = () => walk(join(SRC, "tests")).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
const offenders = (bypassed: string[], roots: string[] = ROOTS) => {
  const targets = new Set(bypassed.map((p) => resolveSpec(SRC + "/x", p)).filter((x): x is string => !!x));
  return testFiles()
    .filter((f) => {
      const text = readFileSync(f, "utf8");
      const m = mockedBy(f, text);
      return [...m].some((x) => targets.has(x)) && reachesModules(f, text, roots);
    })
    .map(rel)
    .filter((f) => !ALLOWED_MOCKERS.includes(f));
};

describe("b2c/jobmatch + candidate-features/ats import rewire (AB#3642)", () => {
  it.each(REWIRED)("old bridge %s exports the very same values as %s", async (oldSpec, newSpec) => {
    const oldMod = (await import(/* @vite-ignore */ oldSpec)) as Record<string, unknown>;
    const newMod = (await import(/* @vite-ignore */ newSpec)) as Record<string, unknown>;
    const keys = Object.keys(oldMod).filter((k) => k !== "__esModule");
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) expect(Object.is(oldMod[k], newMod[k]), `${oldSpec}:${k}`).toBe(true);
  });

  it("no file in the two modules imports a rewired old path any more", () => {
    const olds = new Set(REWIRED.map(([o]) => o));
    for (const f of moduleFiles) {
      const hit = specifiers(readFileSync(f, "utf8")).filter((s) => olds.has(s) && !(s.includes("LandingNavbar") && rel(f).includes("ats/")));
      expect(hit, rel(f)).toEqual([]);
    }
  });

  it("the remaining legacy imports are exactly the listed ones (shrink only)", () => {
    const actual: Record<string, string[]> = {};
    for (const f of moduleFiles) {
      const l = legacyOf(readFileSync(f, "utf8"));
      if (l.length) actual[rel(f)] = l.sort();
    }
    const expected = Object.fromEntries(Object.entries(REMAINING).map(([k, v]) => [k, [...v].sort()]));
    expect(actual).toEqual(expected);
  });

  it("no test that renders the two modules mocks an old path they now bypass", () => {
    expect(offenders(BYPASSED_NEVER_MOCKED)).toEqual([]);
    expect(offenders([NAVBAR_OLD], [ROOTS[0]])).toEqual([]);
  });

  it("the files AB#3690 moved in later exist and import none of the rewired old paths (why the walk does not count them)", () => {
    const olds = new Set(REWIRED.map(([o]) => o));
    for (const f of LATER_MOVES) {
      expect(existsSync(f), rel(f)).toBe(true);
      expect(specifiers(readFileSync(f, "utf8")).filter((s) => olds.has(s)), rel(f)).toEqual([]);
    }
  });

  it("revert proof: the scans flag a reverted specifier and a vacuous old-path mock", () => {
    const reverted = readFileSync(join(SRC, "modules/b2c/jobmatch/Overview.tsx"), "utf8").replace("./ui/LoadingAnimation", "@/app/(jobs)/jobmatch/_components/ui/LoadingAnimation");
    expect(legacyOf(reverted)).toContain("@/app/(jobs)/jobmatch/_components/ui/LoadingAnimation");
    const probe = `vi.mock(\n  "@/api/resumeApi",\n  () => ({}))`;
    const hit = [...probe.matchAll(MOCK)].map((m) => m[1]);
    expect(hit).toEqual(["@/api/resumeApi"]);
    // synthetic test file: it mocks a bypassed old path and renders the module, so the scan must flag it (and must not, when the module is mocked away)
    const fake = join(SRC, "tests/unit/synthetic.test.tsx");
    const vacuous = `import Overview from "@/modules/b2c/jobmatch/Overview";\nvi.mock("@/api/resumeApi", () => ({}));`;
    expect(mockedBy(fake, vacuous).has(resolveSpec(fake, "@/api/resumeApi") as string)).toBe(true);
    expect(reachesModules(fake, vacuous)).toBe(true);
    expect(reachesModules(fake, `import x from "@/utils/validators";`)).toBe(false);
    expect(reachesModules(fake, vacuous, [ROOTS[1]])).toBe(false); // roots scoping: jobmatch-only reach is not an ATS reach
    // a partial mock (importOriginal) or a bare vi.importActual still loads the real module, so the walk goes on through it
    // (probe specifiers are interpolated, so this file's own text never looks like a real mock or import to the scanners)
    const OLD_OVERVIEW = "@/app/(jobs)/jobmatch/_components/Overview"; // old-path bridge of modules/b2c/jobmatch/Overview.tsx
    const importOld = `import O from "${OLD_OVERVIEW}";`;
    expect(reachesModules(fake, `vi.mock("${OLD_OVERVIEW}", async (importOriginal) => ({ ...(await importOriginal()) }));\n${importOld}`, [ROOTS[0]])).toBe(true);
    expect(reachesModules(fake, `vi.mock("${OLD_OVERVIEW}", () => ({}));\n${importOld}`, [ROOTS[0]])).toBe(false);
    const H = { harness: "@/tests/unit/features/mock-interview/mockInterviewPageHarness", useAuth: "@/hooks/useAuth", resumeApi: "@/api/resumeApi" };
    const actualOnly = mockFacts(fake, `const real = await vi.importActual("${H.resumeApi}");`);
    expect(actualOnly.all.has(resolveSpec(fake, H.resumeApi) as string)).toBe(true); // still counted as a mock fact (over-reports, never misses)
    expect(actualOnly.stops.size).toBe(0); // but it never stops the walk
    // mocks inside an imported test helper count too (the mock-interview page harness: full useAuth mock, partial resumeApi mock)
    const harness = mockFacts(fake, `import "${H.harness}";`);
    expect(harness.all.has(resolveSpec(fake, H.useAuth) as string)).toBe(true);
    expect(harness.stops.has(resolveSpec(fake, H.useAuth) as string)).toBe(true);
    expect(harness.all.has(resolveSpec(fake, H.resumeApi) as string)).toBe(true);
    expect(harness.stops.has(resolveSpec(fake, H.resumeApi) as string)).toBe(false);
    expect(reachesModules(join(SRC, "tests/unit/features/jobmatch/Overview.test.tsx"), readFileSync(join(SRC, "tests/unit/features/jobmatch/Overview.test.tsx"), "utf8"))).toBe(true);
  });
});
