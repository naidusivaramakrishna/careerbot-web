/**
 * Stage 3 (AB#3838): jobsApi gets a home that candidate-features may import. W3 forbids candidate-features -> b2c, so the resume-builder
 * Job Match tab could not take jobsApi from b2c/jobs. git mv src/modules/b2c/jobs/jobsApi.ts -> src/modules/candidate-features/resume-core/
 * jobsApi.ts, byte-identical (its two imports are absolute foundation split doors, allowed from candidate-features). The whole file moves:
 * getSmartMatchedJobs shares the file-local getRequestConfig() helper with the other 17 functions, so a split would not be a pure move.
 * The old module path is a bridge through the new resume-core split door (b2c may import candidate-features doors only; precedent AB#3802
 * coverLetterResume). The older bridge src/api/jobsApi.ts (AB#3463) and the b2c/jobs door stay byte-identical and now reach the same leaf
 * through that bridge, so no consumer import changed and every existing vi.mock of '@/api/jobsApi' or '@/modules/b2c/jobs/jobsApi' still
 * replaces exactly what it replaced before. Proves: (1) the moved file is the base blob (sha256); (2) the bridge, the new door and the two
 * unchanged re-exporters are the exact text; (3) every specifier exposes exactly the leaf's 19 runtime names and every value is the very
 * same object (one `jobsApi` default object); (4) the exported types are the same types (tsc); (5) the leaf imports only the two foundation
 * doors (no b2c code); (6) the product files that import jobsApi are exactly the base ones, with the base specifiers (TypeScript AST:
 * comments never count, every import / export-from / import-equals / import() / require() / import("x").T form does, and no product file
 * has a non-literal import() or require() that could load jobsApi unseen).
 * Follow-up after PR #653 merges: JobMatchTab imports the new door (its two rows in IMPORTERS change then; done in AB#3846, final rewire
 * pass B). Delete with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, relative, resolve, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import * as b2cDoorJobsApi from "@/modules/b2c/jobs/doors/jobsApi";
import * as rcDoorJobsApi from "@/modules/candidate-features/resume-core/doors/jobsApi";
import * as leafJobsApi from "@/modules/candidate-features/resume-core/jobsApi";
import type * as Old from "@/modules/candidate-features/resume-core/jobsApi"; // the api/jobsApi bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in
import type * as Door from "@/modules/candidate-features/resume-core/doors/jobsApi";
import { oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

// the api/jobsApi and b2c/jobs/jobsApi bridges were deleted in Stage 5 D6b (AB#3995): the leaf (through its door) stands in for both
const apiJobsApi = rcDoorJobsApi;
const b2cJobsApi = rcDoorJobsApi;

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const BRIDGE_API = `${pathOf("api")}/jobsApi.ts`;
const BRIDGE_B2C = `${pathOf("modules", "b2c", "jobs")}/jobsApi.ts`;
// the 2 bridges above were deleted in Stage 5 D6b (AB#3995): their text is read from git history
const read = (p: string) => (p === BRIDGE_API || p === BRIDGE_B2C ? stage5DeletedText(`src/${p}`) : readFileSync(join(SRC, p), "utf8"));
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();

const LEAF = "modules/candidate-features/resume-core/jobsApi.ts";
const DOOR = "@/modules/candidate-features/resume-core/doors/jobsApi";
const NAMES = [
  "applyToJobApi", "chatAboutJob", "clearJobCaches", "createJob", "default", "deleteJob", "getAllJobs", "getJobAnalytics",
  "getJobApplications", "getJobById", "getJobTitleSuggestions", "getMyJobs", "getRecruiterJobs", "getSmartMatchedJobs", "jobsHealthCheck",
  "listJobsMinimal", "runJobAggregator", "updateApplicationStatus", "updateJob",
];

// [file under src/, exact text]
const TEXTS: Array<[string, string]> = [
  [BRIDGE_B2C,
    `// @refactor-bridge AB#3838: moved to src/${LEAF} - delete in Stage 5\n` +
      `export * from '${DOOR}';\n` +
      `export { default } from '${DOOR}';\n`],
  ["modules/candidate-features/resume-core/doors/jobsApi.ts",
    `// Split door of candidate-features/resume-core (AB#3838): only the jobsApi leaf (default and named exports). Same shape as the old bridge src/${BRIDGE_API}.\n` +
      "export * from '../jobsApi';\n" +
      "export { default } from '../jobsApi';\n"],
  // unchanged by AB#3838: they reach the leaf through the bridge above
  [BRIDGE_API,
    `// @refactor-bridge AB#3463: moved to src/${BRIDGE_B2C} - delete in Stage 5\n` +
      `export * from '${oldSpec("modules", "b2c", "jobs", "jobsApi")}';\n` +
      `export { default } from '${oldSpec("modules", "b2c", "jobs", "jobsApi")}';\n`],
  ["modules/b2c/jobs/doors/jobsApi.ts",
    `// Split door of b2c/jobs: only the jobsApi leaf (default and named exports). Same shape as the old bridge src/${BRIDGE_API}.\n` +
      "export * from '../jobsApi';\n" +
      "export { default } from '../jobsApi';\n"],
];

// [specifier, module] that must hand out the leaf's values
const SPECIFIERS: Array<[string, Mod]> = [
  [oldSpec("api", "jobsApi"), apiJobsApi as Mod],
  [oldSpec("modules", "b2c", "jobs", "jobsApi"), b2cJobsApi as Mod],
  ["@/modules/b2c/jobs/doors/jobsApi", b2cDoorJobsApi as Mod],
  [DOOR, rcDoorJobsApi as Mod],
];

// every module specifier a file names, read from the TypeScript AST (so comments never count, also inside `import(/* x */ "p")`):
// import / export ... from (type-only too), import x = require("p"), import("p"), require("p") and import("p").Type. A call whose argument
// is not a plain string is listed as NON_LITERAL.
const NON_LITERAL = "<non-literal>";
const specifiersIn = (file: string, text: string): string[] => {
  const kind = /\.[cm]?jsx?$/.test(file) ? (file.endsWith("x") ? ts.ScriptKind.JSX : ts.ScriptKind.JS)
    : file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, kind);
  const lit = (n: ts.Node | undefined) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : NON_LITERAL);
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) out.push(lit(n.moduleSpecifier));
    else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference)) out.push(lit(n.moduleReference.expression));
    else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument)) out.push(lit(n.argument.literal));
    else if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword
      || (ts.isIdentifier(n.expression) && n.expression.text === "require"))) out.push(lit(n.arguments[0]));
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
const specifiersOf = (file: string) => specifiersIn(file, readFileSync(file, "utf8"));
const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const resolveSpec = (file: string, spec: string) => {
  const s = spec.replace(CODE_EXT, "");
  if (s.startsWith("@/")) return join(SRC, s.slice(2));
  if (s.startsWith(".")) return resolve(dirname(file), s);
  return null;
};
// every file that holds jobsApi code or re-exports it (paths under src/, no extension)
const JOBS_API_FILES = new Set([pathOf("api", "jobsApi"), pathOf("modules", "b2c", "jobs", "jobsApi"), "modules/b2c/jobs/doors/jobsApi",
  "modules/candidate-features/resume-core/jobsApi", "modules/candidate-features/resume-core/doors/jobsApi"].map((p) => join(SRC, p)));

// every product import of a jobsApi file at base, one row per import statement: "file under src/|specifier" (no consumer changed in
// AB#3838; the b2c/jobs bridge rows are new, they replace the leaf's own code)
const IMPORTERS = [
  // the 2 rows of the api/jobsApi bridge (it re-exported the b2c/jobs bridge) are gone: the file was deleted in Stage 5 D6b (AB#3995)
  `app/(employer)/recruiter/candidates/[id]/page.tsx|${oldSpec("api", "jobsApi")}`,
  `app/(employer)/recruiter/interviews/[id]/page.tsx|${oldSpec("api", "jobsApi")}`,
  "modules/b2c/jobs/chat/NancyChat.tsx|../jobsApi",
  "modules/b2c/jobs/chat/NancyChat.tsx|../jobsApi",
  "modules/b2c/jobs/components/JobsContents.tsx|../jobsApi",
  "modules/b2c/jobs/components/JobsContents.tsx|../jobsApi",
  "modules/b2c/jobs/doors/jobsApi.ts|../jobsApi",
  "modules/b2c/jobs/doors/jobsApi.ts|../jobsApi",
  // the 2 rows of the b2c/jobs/jobsApi bridge are gone as well (deleted in Stage 5 D6b)
  "modules/b2c/jobs/smartMatchError.ts|./jobsApi",
  "modules/b2c/jobs/tracker/_components/JobTracker.tsx|../../jobsApi",
  "modules/b2c/recruiter-legacy/candidates/_components/ScheduleInterviewModal.tsx|@/modules/b2c/jobs/doors/jobsApi",
  // AB#3846 (final rewire pass B): JobMatchTab takes jobsApi from the resume-core door (was "@/api/jobsApi" at the AB#3838 base)
  `modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab.tsx|${DOOR}`,
  `modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab.tsx|${DOOR}`,
  "modules/candidate-features/resume-core/doors/jobsApi.ts|../jobsApi",
  "modules/candidate-features/resume-core/doors/jobsApi.ts|../jobsApi",
];

describe("jobsApi home in candidate-features/resume-core (AB#3838)", () => {
  it(`the moved leaf is the base blob of src/${BRIDGE_B2C}, byte for byte`, () => {
    expect(sha(read(LEAF))).toBe("75ca81d6881416219d138b195e4482a491ae85fe4177e5b19f4d61380e6c2cbf"); // gitleaks:allow (sha256 file pin, not a secret)
  });

  it.each(TEXTS)("%s is exactly the re-export text", (file, text) => {
    expect(read(file)).toBe(text);
  });

  it("the leaf exposes exactly its 19 runtime names at base", () => {
    expect(names(leafJobsApi as Mod)).toEqual([...NAMES].sort());
  });

  it.each(SPECIFIERS)("%s hands out the very same values as the leaf (one jobsApi default object)", (_s, mod) => {
    expect(names(mod)).toEqual([...NAMES].sort());
    for (const k of NAMES) {
      expect(mod[k]).toBeDefined();
      expect(Object.is(mod[k], (leafJobsApi as Mod)[k]), k).toBe(true);
    }
  });

  it("the exported types are the same types at the old path and the new door (compile-time check, tsc)", () => {
    expectTypeOf<Old.Job>().toEqualTypeOf<Door.Job>();
    expectTypeOf<Old.JobListMinimal>().toEqualTypeOf<Door.JobListMinimal>();
    expectTypeOf<Old.JobAnalytics>().toEqualTypeOf<Door.JobAnalytics>();
    expectTypeOf<Old.Pagination>().toEqualTypeOf<Door.Pagination>();
    expectTypeOf<Old.ApiResponse<Old.Job>>().toEqualTypeOf<Door.ApiResponse<Door.Job>>();
    expectTypeOf<Old.MatchBreakdown>().toEqualTypeOf<Door.MatchBreakdown>();
    expectTypeOf<Old.JobMatchScore>().toEqualTypeOf<Door.JobMatchScore>();
    expectTypeOf<Old.MatchedJobItem>().toEqualTypeOf<Door.MatchedJobItem>();
    expectTypeOf<Old.SmartMatchResponse>().toEqualTypeOf<Door.SmartMatchResponse>();
    expectTypeOf<Old.SmartMatchParams>().toEqualTypeOf<Door.SmartMatchParams>();
    expectTypeOf<Old.ApplicationPayload>().toEqualTypeOf<Door.ApplicationPayload>();
    expectTypeOf<Old.Application>().toEqualTypeOf<Door.Application>();
    expectTypeOf<Old.ApplicationsResponse>().toEqualTypeOf<Door.ApplicationsResponse>();
    expectTypeOf<Old.JobChatSuggestedAction>().toEqualTypeOf<Door.JobChatSuggestedAction>();
    expectTypeOf<Old.JobChatRequest>().toEqualTypeOf<Door.JobChatRequest>();
    expectTypeOf<Old.JobChatResponse>().toEqualTypeOf<Door.JobChatResponse>();
  });

  it("the leaf imports only the two foundation split doors (no b2c code, so candidate-features may import it)", () => {
    expect(specifiersOf(join(SRC, LEAF))).toEqual([
      "@/modules/foundation/http/doors/http",
      "@/modules/foundation/tracing/doors/correlationId",
    ]);
  });

  it("the product files that import jobsApi are exactly the base ones, with the base specifiers; none loads a non-literal module id", () => {
    const product = walk(SRC).filter((f) => !relative(SRC, f).startsWith(`tests${sep}`) && !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f));
    const rows = product.flatMap((f) => specifiersOf(f).map((s) => [f, s] as const));
    const row = (f: string, s: string) => `${relative(SRC, f).split(sep).join("/")}|${s}`;
    expect(rows.filter(([, s]) => s === NON_LITERAL).map(([f, s]) => row(f, s))).toEqual([]);
    const found = rows.filter(([f, s]) => JOBS_API_FILES.has(resolveSpec(f, s) ?? "")).map(([f, s]) => row(f, s));
    expect(found.sort()).toEqual([...IMPORTERS].sort());
  });

  it("the specifier reader skips comments and sees every load form (self-check)", () => {
    const fake = join(SRC, "tests/unit/refactor/__fakeAB3838__.ts");
    const text = [
      `// import a from '${oldSpec("api", "jobsApi")}';`,
      `/* export * from '${oldSpec("api", "jobsApi")}'; */`,
      `import type { Job } from '${oldSpec("api", "jobsApi")}';`,
      "export { default } from '../x';",
      "import y = require('@/y');",
      "const z = () => import(/* hint */ '@/z');",
      "const w = require(`@/w`);",
      "type T = import('@/t').T;",
      "const id = '@/v'; const v = () => import(id);",
    ].join("\n");
    expect(specifiersIn(fake, text)).toEqual([oldSpec("api", "jobsApi"), "../x", "@/y", "@/z", "@/w", "@/t", NON_LITERAL]);
    // and resolves both alias and relative forms onto the jobsApi files
    expect(JOBS_API_FILES.has(resolveSpec(join(SRC, "modules/b2c/jobs/chat/NancyChat.tsx"), "../jobsApi") ?? "")).toBe(true);
    expect(JOBS_API_FILES.has(resolveSpec(fake, `${oldSpec("api", "jobsApi")}.ts`) ?? "")).toBe(true);
    expect(JOBS_API_FILES.has(resolveSpec(fake, `${oldSpec("api", "jobsApi")}X`) ?? "")).toBe(false);
  });
});
