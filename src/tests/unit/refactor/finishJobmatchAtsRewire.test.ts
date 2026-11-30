/**
 * Stage 3 finish b2c/jobmatch + candidate-features/ats import rewire (AB#3642). Neither module is finished ("moved, not finished"):
 * ErrorPopupModal and ResumeContext still sit at old paths (listed in REMAINING; AB#3807 gave parserApi its resume-core home, both modules
 * import it through resume-core/doors/parserApi; AB#3690 later moved resumeatsapi and
 * TargetRolePrompt into the ats module). Everything else that reached an old-path bridge now reaches its own module by a relative path, or another module by a small
 * split door (doors/<name>.ts, one leaf each).
 * Proves: (1) every rewired old bridge exports the very same values as its new target (Object.is); (2) the legacy imports that remain in
 * the two modules are exactly the listed ones (shrink only); (3) no test that renders the two modules still mocks an old path they now
 * bypass (transitive import walk; BYPASSED_NEVER_MOCKED); (4) the scans detect a reverted specifier (revert proof).
 * Rows leave with the bridges in Stage 5.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { isStage5Deleted, oldSpec as deletedSpec, pathOf } from "./stage5Deleted"; // D2b (AB#3971), D2c (AB#3972), D3a (AB#3975) and D3b (AB#3977): the deleted bridges below, their specifiers are built at runtime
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
// (4 rows are gone: JDHighlighter, ResumePreview, jobMatchTemplates and careerLevel, whose bridges were deleted in Stage 5 D1a, AB#3956)
const REWIRED: Array<[string, string]> = [
  // extensionApi, layoutOptions and resumeApi: their bridges were deleted in Stage 5 D6b (AB#3995), the specifiers are built at runtime
  [deletedSpec("api", "extensionApi"), "@/modules/b2c/jobs/doors/extensionApi"],
  [deletedSpec("api", "layoutOptions"), "@/modules/candidate-features/resume-core/doors/layoutOptions"],
  [deletedSpec("api", "resumeApi"), "@/modules/candidate-features/resume-core/doors/resumeApi"],
  [deletedSpec("app", "(jobs)", "jobmatch", "_components", "analysis", "analysisDraft"), "@/modules/b2c/jobmatch/analysis/analysisDraft"],
  [deletedSpec("app", "(jobs)", "jobmatch", "_components", "analysis", "resultsSummary"), "@/modules/b2c/jobmatch/analysis/resultsSummary"],
  [deletedSpec("app", "(jobs)", "jobmatch", "_components", "analysis", "sectionItems"), "@/modules/b2c/jobmatch/analysis/sectionItems"],
  [deletedSpec("app", "(jobs)", "jobmatch", "_components", "ui", "LoadingAnimation"), "@/modules/b2c/jobmatch/ui/LoadingAnimation"],
  [deletedSpec("app", "(resume)", "builder", "creation", "_utils", "scoreSectionRouting"), "@/modules/candidate-features/resume-builder/doors/scoreSectionRouting"],
  [deletedSpec("app", "(resume)", "builder", "creation", "_utils", "templateStyles"), "@/modules/candidate-features/resume-builder/doors/templateStyles"],
  [deletedSpec("app", "(resume)", "builder", "creation", "_utils", "typography"), "@/modules/candidate-features/resume-builder/doors/typography"],
  [deletedSpec("app", "(resume)", "templates", "Template2"), "@/modules/candidate-features/resume-builder/doors/Template2"],
  [deletedSpec("app", "(resume)", "templates", "Template3"), "@/modules/candidate-features/resume-builder/doors/Template3"],
  [deletedSpec("app", "(resume)", "templates", "Template4"), "@/modules/candidate-features/resume-builder/doors/Template4"],
  [deletedSpec("app", "(resume)", "templates", "_utils", "domainSectionOrder"), "@/modules/candidate-features/resume-builder/doors/domainSectionOrder"],
  [deletedSpec("app", "browse-templates", "_components", "CatalogueThumbnail"), "@/modules/candidate-features/resume-builder/doors/CatalogueThumbnail"],
  [deletedSpec("components", "SignUpModal"), "@/modules/foundation/session-ui/doors/SignUpModal"], // deleted in Stage 5 K-inst-2 (AB#3998)
  [deletedSpec("config", "company"), "@/modules/foundation/config/doors/company"],
  [deletedSpec("hooks", "useAuth"), "@/modules/foundation/session-ui/doors/useAuth"], // deleted in Stage 5 K-pay-2 (AB#4001)
  [deletedSpec("lib", "job-match", "bands"), "@/modules/b2c/jobmatch/bands"],
  [deletedSpec("lib", "job-match", "metricBlank"), "@/modules/b2c/jobmatch/metricBlank"],
  [deletedSpec("lib", "job-match", "sectionImpact"), "@/modules/b2c/jobmatch/sectionImpact"],
  [deletedSpec("lib", "sanitizeHtml"), "@/modules/foundation/utils/doors/sanitizeHtml"],
  [deletedSpec("utils", "apiErrorCode"), "@/modules/foundation/utils/doors/apiErrorCode"],
  [deletedSpec("utils", "jobmatchSession"), "@/modules/b2c/jobmatch/jobmatchSession"],
  [deletedSpec("utils", "networkError"), "@/modules/candidate-features/ats/networkError"],
  [deletedSpec("utils", "resumeMappers"), "@/modules/candidate-features/resume-core/doors/resumeMappers"],
  [deletedSpec("utils", "validators"), "@/modules/foundation/utils/doors/validators"],
  [deletedSpec("app", "(landing)", "_components", "LandingNavbar"), "@/modules/b2c/marketing/doors/LandingNavbar"],
];

// legacy specifiers that remain in the two modules, per file (shrink only)
// (AB#3846 final rewire pass B rewired the last two: ATSLoginPage's "@/lib/resumeNavMemory" -> "../../store/resumeNavMemory" (AB#3805 moved
// the nav memory into this module) and store/resumeNavMemory.ts's "@/api/authApi" -> the foundation/auth door (refreshAccessToken only;
// signIn / signOut callers import the composition root themselves). candidate-features/ats is finished.)
const REMAINING: Record<string, string[]> = {};

// old paths the two modules now bypass: a vi.mock of one of these in a test that renders them would silently stop replacing what they load
const BYPASSED_NEVER_MOCKED = REWIRED.map(([o]) => o).filter((o) => !o.includes("LandingNavbar"));
// ATS HomePage keeps the old LandingNavbar bridge (W3), only the jobmatch module bypasses it: its mocks matter only for tests reaching jobmatch
const NAVBAR_OLD = deletedSpec("app", "(landing)", "_components", "LandingNavbar");
// tests that mock a bypassed path and reach the modules only through a file that still imports the old path (none today)
const ALLOWED_MOCKERS: string[] = [];

// files AB#3690 moved into ats later (api/resumeatsapi.ts, store/atsAnalysisStore.ts, _components/TargetRolePrompt.tsx): none of them
// imported a REWIRED old path, and finishAts2Bridges.test.ts guards their own bypassed paths per consumer, so reaching one of them is not
// a reach of this rewire (the walk still goes through them)
// (AB#3805 moved store/resumeNavMemory.ts in later still; same reason, its own bypassed paths are guarded by foundationSessionClientMove.test.ts)
const LATER_MOVES = [pathOf("api", "resumeatsapi.ts"), "store/atsAnalysisStore.ts", "_components/TargetRolePrompt.tsx", "store/resumeNavMemory.ts"]
  .map((f) => join(ROOTS[1], f));
// does a test file load one of the two modules' files at runtime? (AB#3690: mockWalkAB3690.walkTest, read from the TypeScript AST - full
// mocks are not entered, partial mocks / automocks / vi.importActual are, mocks of test-side helpers that run count)
const reachesModules = (testFile: string, text: string, roots: string[] = ROOTS): boolean =>
  [...walkTest(testFile, text).reached].some((f) => f !== testFile && !LATER_MOVES.includes(f) && roots.some((r) => f.startsWith(r + sep)));
// every test file under src (also the co-located ones under src/api, src/app, src/modules)
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
const offenders = (bypassed: string[], roots: string[] = ROOTS) => {
  const targets = new Set(bypassed.map((p) => resolveSpec(SRC + "/x", p)).filter((x): x is string => !!x));
  return testFiles()
    .filter((f) => {
      const text = readFileSync(f, "utf8");
      // only vi.mock / vi.doMock declare a mock (vi.importActual / importMock load the real module, they replace nothing); a mock whose
      // id is not a literal cannot be checked, so it counts as a possible bypassed mock
      const w = walkTest(f, text);
      return (w.computed || [...w.mocked].some((x) => targets.has(x))) && reachesModules(f, text, roots);
    })
    .map(rel)
    .filter((f) => !ALLOWED_MOCKERS.includes(f));
};

describe("b2c/jobmatch + candidate-features/ats import rewire (AB#3642)", () => {
  it.each(REWIRED.filter(([o]) => ![".ts", ".tsx"].some((e) => isStage5Deleted(`src/${o.slice(2)}${e}`))))("old bridge %s exports the very same values as %s", async (oldSpec, newSpec) => {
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
    const reverted = readFileSync(join(SRC, "modules/b2c/jobmatch/Overview.tsx"), "utf8").replace("./ui/LoadingAnimation", deletedSpec("app", "(jobs)", "jobmatch", "_components", "ui", "LoadingAnimation"));
    expect(legacyOf(reverted)).toContain(deletedSpec("app", "(jobs)", "jobmatch", "_components", "ui", "LoadingAnimation"));
    const RESUME_API_OLD = deletedSpec("api", "resumeApi");
    const probe = `vi.mock(\n  "${RESUME_API_OLD}",\n  () => ({}))`;
    expect(factsOf(join(SRC, "tests/unit/x.test.ts"), probe).mocks.map((m) => m.id)).toEqual([RESUME_API_OLD]);
    // synthetic test file: it mocks a bypassed old path and renders the module, so the scan must flag it (and must not, when the module is mocked away)
    const fake = join(SRC, "tests/unit/synthetic.test.tsx");
    const vacuous = `import Overview from "@/modules/b2c/jobmatch/Overview";\nvi.mock("${RESUME_API_OLD}", () => ({}));`;
    expect(walkTest(fake, vacuous).mocked.has(walkResolve(fake, RESUME_API_OLD) as string)).toBe(true); // the bridge is deleted: walkResolve lands on its virtual file
    expect(reachesModules(fake, vacuous)).toBe(true);
    expect(reachesModules(fake, `import x from "@/utils/validators";`)).toBe(false);
    expect(reachesModules(fake, vacuous, [ROOTS[1]])).toBe(false); // roots scoping: jobmatch-only reach is not an ATS reach
    // only a FULL mock stops the walk: importOriginal (any parameter name), vi.importActual inside the factory, automock (no factory)
    // and a bare vi.importActual all load the real module
    const OLD_OVERVIEW = deletedSpec("app", "(jobs)", "jobmatch", "_components", "Overview"); // old-path bridge of modules/b2c/jobmatch/Overview.tsx
    const importOld = `import O from "${OLD_OVERVIEW}";`;
    const viaMock = (factory: string) => reachesModules(fake, `vi.mock("${OLD_OVERVIEW}"${factory});\n${importOld}`, [ROOTS[0]]);
    expect(viaMock(", () => ({})")).toBe(false);
    expect(viaMock(", async (importOriginal) => ({ ...(await importOriginal()) })")).toBe(true);
    expect(viaMock(", async (orig) => ({ ...(await orig()) })")).toBe(true);
    expect(viaMock(`, async () => ({ ...(await vi.importActual("${OLD_OVERVIEW}")) })`)).toBe(true);
    expect(viaMock("")).toBe(true);
    expect(reachesModules(fake, `vi.mock("${OLD_OVERVIEW}", () => ({}));\nconst real = await vi.importActual("${OLD_OVERVIEW}");`, [ROOTS[0]])).toBe(true);
    expect(reachesModules(fake, `import type O from "${OLD_OVERVIEW}";`, [ROOTS[0]])).toBe(false);
    // vi.importActual is a load, not a mock: it never makes a test an offender
    const H = { harness: "@/tests/unit/features/mock-interview/mockInterviewPageHarness", useAuth: deletedSpec("hooks", "useAuth"), resumeApi: RESUME_API_OLD,
      helper: "@/tests/unit/refactor/mockWalkAB3690.fixture" };
    expect(walkTest(fake, `const real = await vi.importActual("${H.resumeApi}");`).mocked.size).toBe(0);
    // mocks inside a test-side helper count when the helper runs (the mock-interview page harness: full useAuth mock, partial resumeApi
    // mock), and not when the test fully mocks the helper itself (fixture mockWalkAB3690.fixture.ts fully mocks the ATS scan API)
    const harness = walkTest(fake, `import "${H.harness}";`);
    // (the hooks/useAuth bridge was deleted in Stage 5 K-pay-2 (AB#4001): walkResolve lands on its virtual file, as the walk does)
    expect(harness.mocked.has(walkResolve(fake, H.useAuth) as string)).toBe(true);
    expect(harness.full.has(walkResolve(fake, H.useAuth) as string)).toBe(true);
    expect(harness.mocked.has(walkResolve(fake, H.resumeApi) as string)).toBe(true);
    expect(harness.full.has(walkResolve(fake, H.resumeApi) as string)).toBe(false);
    const leaf = resolveSpec(fake, "@/modules/candidate-features/ats/api/resumeatsapi") as string;
    expect(walkTest(fake, `import "${H.helper}";`).full.has(leaf)).toBe(true);
    expect(walkTest(fake, `vi.mock("${H.helper}", () => ({}));\nimport "${H.helper}";`).full.has(leaf)).toBe(false);
    // computed ids are flagged; named imports whose every binding is a type load nothing
    expect(walkTest(fake, `const id = "${H.resumeApi}";\nvi.mock(id);`).computed).toBe(true);
    expect(reachesModules(fake, `import { type default as O } from "${OLD_OVERVIEW}";`, [ROOTS[0]])).toBe(false);
    // helpers that fully mock each other never settle: conservative answer = every mock counts, nothing stops the walk
    const cyc = (x: string) => `@/tests/unit/refactor/mockWalkAB3690.cycle${x}.fixture`;
    const cycle = walkTest(fake, `import "${cyc("A")}";\nimport "${cyc("B")}";`);
    expect(cycle.mocked.has(resolveSpec(fake, "@/modules/foundation/tracing/correlationId") as string)).toBe(true); // the fixture's mock (the leaf since Stage 5 B-final)
    expect(cycle.full.size).toBe(0);
    // the AST scan ignores this file's own probe strings
    expect(factsOf(join(SRC, "tests/unit/refactor/finishJobmatchAtsRewire.test.ts"), readFileSync(join(SRC, "tests/unit/refactor/finishJobmatchAtsRewire.test.ts"), "utf8")).mocks).toEqual([]);
    expect(reachesModules(join(SRC, "tests/unit/features/jobmatch/Overview.test.tsx"), readFileSync(join(SRC, "tests/unit/features/jobmatch/Overview.test.tsx"), "utf8"))).toBe(true);
  });
});
