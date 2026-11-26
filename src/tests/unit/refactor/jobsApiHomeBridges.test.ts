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
 * doors (no b2c code); (6) the product files that import jobsApi are exactly the base ones, with the base specifiers.
 * Follow-up after PR #653 merges: JobMatchTab imports the new door (its two rows in IMPORTERS change then). Delete with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as apiJobsApi from "@/api/jobsApi";
import * as b2cJobsApi from "@/modules/b2c/jobs/jobsApi";
import * as b2cDoorJobsApi from "@/modules/b2c/jobs/doors/jobsApi";
import * as rcDoorJobsApi from "@/modules/candidate-features/resume-core/doors/jobsApi";
import * as leafJobsApi from "@/modules/candidate-features/resume-core/jobsApi";
import type * as Old from "@/api/jobsApi";
import type * as Door from "@/modules/candidate-features/resume-core/doors/jobsApi";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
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
  ["modules/b2c/jobs/jobsApi.ts",
    `// @refactor-bridge AB#3838: moved to src/${LEAF} - delete in Stage 5\n` +
      `export * from '${DOOR}';\n` +
      `export { default } from '${DOOR}';\n`],
  ["modules/candidate-features/resume-core/doors/jobsApi.ts",
    "// Split door of candidate-features/resume-core (AB#3838): only the jobsApi leaf (default and named exports). Same shape as the old bridge src/api/jobsApi.ts.\n" +
      "export * from '../jobsApi';\n" +
      "export { default } from '../jobsApi';\n"],
  // unchanged by AB#3838: they reach the leaf through the bridge above
  ["api/jobsApi.ts",
    "// @refactor-bridge AB#3463: moved to src/modules/b2c/jobs/jobsApi.ts - delete in Stage 5\n" +
      "export * from '@/modules/b2c/jobs/jobsApi';\n" +
      "export { default } from '@/modules/b2c/jobs/jobsApi';\n"],
  ["modules/b2c/jobs/doors/jobsApi.ts",
    "// Split door of b2c/jobs: only the jobsApi leaf (default and named exports). Same shape as the old bridge src/api/jobsApi.ts.\n" +
      "export * from '../jobsApi';\n" +
      "export { default } from '../jobsApi';\n"],
];

// [specifier, module] that must hand out the leaf's values
const SPECIFIERS: Array<[string, Mod]> = [
  ["@/api/jobsApi", apiJobsApi as Mod],
  ["@/modules/b2c/jobs/jobsApi", b2cJobsApi as Mod],
  ["@/modules/b2c/jobs/doors/jobsApi", b2cDoorJobsApi as Mod],
  [DOOR, rcDoorJobsApi as Mod],
];

// static `from "x"` (imports and re-exports), side-effect `import "x"`, dynamic `import("x")` and `require("x")` specifiers
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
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
const JOBS_API_FILES = new Set(["api/jobsApi", "modules/b2c/jobs/jobsApi", "modules/b2c/jobs/doors/jobsApi",
  "modules/candidate-features/resume-core/jobsApi", "modules/candidate-features/resume-core/doors/jobsApi"].map((p) => join(SRC, p)));

// every product import of a jobsApi file at base, one row per import statement: "file under src/|specifier" (no consumer changed in
// AB#3838; the b2c/jobs bridge rows are new, they replace the leaf's own code)
const IMPORTERS = [
  "api/jobsApi.ts|@/modules/b2c/jobs/jobsApi",
  "api/jobsApi.ts|@/modules/b2c/jobs/jobsApi",
  "app/(employer)/recruiter/candidates/[id]/page.tsx|@/api/jobsApi",
  "app/(employer)/recruiter/interviews/[id]/page.tsx|@/api/jobsApi",
  "modules/b2c/jobs/chat/NancyChat.tsx|../jobsApi",
  "modules/b2c/jobs/chat/NancyChat.tsx|../jobsApi",
  "modules/b2c/jobs/components/JobsContents.tsx|../jobsApi",
  "modules/b2c/jobs/components/JobsContents.tsx|../jobsApi",
  "modules/b2c/jobs/doors/jobsApi.ts|../jobsApi",
  "modules/b2c/jobs/doors/jobsApi.ts|../jobsApi",
  `modules/b2c/jobs/jobsApi.ts|${DOOR}`,
  `modules/b2c/jobs/jobsApi.ts|${DOOR}`,
  "modules/b2c/jobs/smartMatchError.ts|./jobsApi",
  "modules/b2c/jobs/tracker/_components/JobTracker.tsx|../../jobsApi",
  "modules/b2c/recruiter-legacy/candidates/_components/ScheduleInterviewModal.tsx|@/modules/b2c/jobs/doors/jobsApi",
  "modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab.tsx|@/api/jobsApi",
  "modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab.tsx|@/api/jobsApi",
  "modules/candidate-features/resume-core/doors/jobsApi.ts|../jobsApi",
  "modules/candidate-features/resume-core/doors/jobsApi.ts|../jobsApi",
];

describe("jobsApi home in candidate-features/resume-core (AB#3838)", () => {
  it("the moved leaf is the base blob of src/modules/b2c/jobs/jobsApi.ts, byte for byte", () => {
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
    expect([...read(LEAF).matchAll(SPEC)].map((m) => m[1])).toEqual([
      "@/modules/foundation/http/doors/http",
      "@/modules/foundation/tracing/doors/correlationId",
    ]);
  });

  it("the product files that import jobsApi are exactly the base ones, with the base specifiers", () => {
    const found = walk(SRC)
      .filter((f) => !relative(SRC, f).startsWith(`tests${sep}`) && !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f))
      .flatMap((f) => [...readFileSync(f, "utf8").matchAll(SPEC)]
        .filter((m) => JOBS_API_FILES.has(resolveSpec(f, m[1]) ?? ""))
        .map((m) => `${relative(SRC, f).split(sep).join("/")}|${m[1]}`));
    expect(found.sort()).toEqual([...IMPORTERS].sort());
  });
});
