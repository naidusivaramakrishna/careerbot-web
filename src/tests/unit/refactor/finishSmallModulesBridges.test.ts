/**
 * Stage 3 finish pass for the small modules (AB#3802): foundation/http, candidate-features/resume-core, college/app-shell, b2c/jobmatch,
 * b2c/jobs, b2c/recruiter-legacy. Pure moves (MatchAnalysisModal into b2c/jobs, coverLetterResume + the ResumeSchemaVersion type into
 * resume-core) with a bridge at every old path, plus import rewires to small split doors. This test proves: every rewired old path and its new
 * target give the very same runtime object (Object.is); the moved files equal their originals except the rewritten import lines (sha256 of
 * the original); the bridges are the exact text; and the legacy imports that remain in the six modules are exactly the held ones.
 * Delete with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { cn as oldCn } from "@/lib/utils";
import { cn as doorCn } from "@/modules/foundation/utils/doors/cn";
import oldLogger from "@/lib/logger";
import doorLogger from "@/modules/foundation/logger/doors/logger";
import { SkeletonLoader as oldSkeletonLoader } from "@/components/common/SkeletonLoader";
import { SkeletonLoader as doorSkeletonLoader } from "@/modules/foundation/ui/doors/SkeletonLoader";
import oldJobsApi from "@/api/jobsApi";
import doorJobsApi from "@/modules/b2c/jobs/doors/jobsApi";
import oldScoreBreakdown from "@/app/(jobs)/jobmatch/_components/analysis/ScoreBreakdown";
import doorScoreBreakdown from "@/modules/b2c/jobmatch/doors/ScoreBreakdown";
import oldMatchPenalties from "@/app/(jobs)/jobmatch/_components/analysis/MatchPenalties";
import doorMatchPenalties from "@/modules/b2c/jobmatch/doors/MatchPenalties";
import oldMatchAnalysisModal from "@/app/(jobs)/jobslogin/_components/job-cards/MatchAnalysisModal";
import newMatchAnalysisModal from "@/modules/b2c/jobs/job-cards/MatchAnalysisModal";
import * as oldTracing from "@/lib/tracing";
import * as httpTracing from "@/modules/foundation/http/tracing";
import * as doorTracing from "@/modules/foundation/tracing/doors/tracing";
import * as httpCorrelationId from "@/modules/foundation/http/correlationId";
import * as doorCorrelationId from "@/modules/foundation/tracing/doors/correlationId";
import * as oldCoverLetterResume from "@/lib/coverLetterResume";
import * as b2cCoverLetterResume from "@/modules/b2c/cover-letter/coverLetterResume";
import * as newCoverLetterResume from "@/modules/candidate-features/resume-core/coverLetterResume";
import type { ResumeSchemaVersion as OldSchemaVersion } from "@/types/coverLetter";
import type { ResumeSchemaVersion as NewSchemaVersion } from "@/modules/candidate-features/resume-core/resumeSchemaVersion";
import type { ResumeData as OldResumeData } from "@/app/(resume)/builder/creation/_context/ResumeContext";
import type { ResumeData as DoorResumeData } from "@/modules/candidate-features/resume-builder/doors/resumeContextTypes";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const sameValues = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const keys = Object.keys(b).filter((k) => k !== "__esModule").sort();
  expect(keys.length).toBeGreaterThan(0);
  expect(Object.keys(a).filter((k) => k !== "__esModule").sort()).toEqual(keys);
  for (const k of keys) expect(Object.is(a[k], b[k]), k).toBe(true);
};

describe("small modules finish (AB#3802): rewired old paths and their new targets are the same objects", () => {
  it("cn, logger, SkeletonLoader, jobsApi, ScoreBreakdown, MatchPenalties", () => {
    expect(Object.is(oldCn, doorCn)).toBe(true);
    expect(Object.is(oldLogger, doorLogger)).toBe(true);
    expect(Object.is(oldSkeletonLoader, doorSkeletonLoader)).toBe(true);
    expect(Object.is(oldJobsApi, doorJobsApi)).toBe(true);
    expect(Object.is(oldScoreBreakdown, doorScoreBreakdown)).toBe(true);
    expect(Object.is(oldMatchPenalties, doorMatchPenalties)).toBe(true);
  });

  it("the foundation/http bridges reach the tracing leaves through the split doors, with the same values", () => {
    sameValues(httpTracing as Record<string, unknown>, doorTracing as Record<string, unknown>);
    sameValues(oldTracing as Record<string, unknown>, doorTracing as Record<string, unknown>);
    sameValues(httpCorrelationId as Record<string, unknown>, doorCorrelationId as Record<string, unknown>);
    for (const [file, leaf] of [["tracing", "tracing"], ["correlationId", "correlationId"]]) {
      expect(read(`src/modules/foundation/http/${file}.ts`)).toBe(
        `// @refactor-bridge AB#3291: moved to src/modules/foundation/tracing/${leaf}.ts - delete in Stage 5\n` +
          `export * from '@/modules/foundation/tracing/doors/${leaf}';\n`);
    }
  });
});

describe("small modules finish (AB#3802): pure moves keep a bridge at the old path", () => {
  it("MatchAnalysisModal: old path is a bridge, the moved file equals the original except 6 import lines (the two insightsApi lines, jobIdHelper, ScoreBreakdown, MatchPenalties, matchBand)", () => {
    expect(Object.is(oldMatchAnalysisModal, newMatchAnalysisModal)).toBe(true);
    expect(read("src/app/(jobs)/jobslogin/_components/job-cards/MatchAnalysisModal.tsx")).toBe(
      '"use client";\n' +
        "// @refactor-bridge AB#3802: moved to src/modules/b2c/jobs/job-cards/MatchAnalysisModal.tsx - delete in Stage 5\n" +
        "export { default } from '@/modules/b2c/jobs/job-cards/MatchAnalysisModal';\n");
    const restored = read("src/modules/b2c/jobs/job-cards/MatchAnalysisModal.tsx")
      .replaceAll('"@/modules/b2c/dashboard/doors/insightsApi"', '"@/api/insightsApi"')
      .replace('"../jobIdHelper"', '"@/utils/jobIdHelper"')
      .replace('"@/modules/b2c/jobmatch/doors/ScoreBreakdown"', '"@/app/(jobs)/jobmatch/_components/analysis/ScoreBreakdown"')
      .replace('"@/modules/b2c/jobmatch/doors/MatchPenalties"', '"@/app/(jobs)/jobmatch/_components/analysis/MatchPenalties"')
      .replace('"../matchBand"', '"../utils/matchBand"');
    expect(sha(restored)).toBe("04defc68926964f58f228ef821f339ebf2ae830e923dd1650898675f75c5b31e");
  });

  it("coverLetterResume: moved file is byte-identical, the old paths are bridges with the same values", () => {
    expect(sha(read("src/modules/candidate-features/resume-core/coverLetterResume.ts"))).toBe(
      "9ea60ccf322d3ee91a9bd9df22069f1cffa78950cc87b53a273c327f4e07dcae");
    expect(read("src/modules/b2c/cover-letter/coverLetterResume.ts")).toBe(
      "// @refactor-bridge AB#3802: moved to src/modules/candidate-features/resume-core/coverLetterResume.ts - delete in Stage 5\n" +
        "export * from '@/modules/candidate-features/resume-core/doors/coverLetterResume';\n");
    sameValues(oldCoverLetterResume as Record<string, unknown>, newCoverLetterResume as Record<string, unknown>);
    sameValues(b2cCoverLetterResume as Record<string, unknown>, newCoverLetterResume as Record<string, unknown>);
  });

  it("type identity (checked by tsc): ResumeSchemaVersion and the ResumeContext type door", () => {
    expectTypeOf<OldSchemaVersion>().toEqualTypeOf<NewSchemaVersion>();
    expectTypeOf<OldSchemaVersion>().toEqualTypeOf<"2.0" | "2.1" | "2.5">();
    expectTypeOf<OldResumeData>().toEqualTypeOf<DoorResumeData>();
  });
});

describe("small modules finish (AB#3802): the legacy imports that remain are exactly the held ones", () => {
  const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
  const walk = (dir: string): string[] =>
    readdirSync(join(process.cwd(), dir)).flatMap((n) => {
      const rel = `${dir}/${n}`;
      return statSync(join(process.cwd(), rel)).isDirectory() ? walk(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
    });
  const legacy = (mod: string) => {
    const out: string[] = [];
    for (const f of walk(`src/modules/${mod}`)) {
      for (const m of read(f).matchAll(SPEC)) if (m[1].startsWith("@/") && !m[1].startsWith("@/modules/")) out.push(`${f.slice(`src/modules/${mod}/`.length)}|${m[1]}`);
    }
    return out.sort();
  };

  it("foundation/http has none (finished)", () => expect(legacy("foundation/http")).toEqual([]));

  it("college/app-shell keeps only the institution tokens, api and messages/types (owner-held)", () => {
    expect(legacy("college/app-shell")).toEqual([
      "_components/DataTable.tsx|@/app/institution/_components/tokens",
      "_components/FormField.tsx|@/api/institutionApi",
      "_components/FormField.tsx|@/app/institution/_components/tokens",
      "_components/StatCard.tsx|@/app/institution/_components/tokens",
      "_components/StatusPill.tsx|@/lib/institutionMessages",
      "_components/StatusPill.tsx|@/types/institution",
    ]);
  });

  it("b2c/recruiter-legacy keeps only recruiterAuthApiMain (owner-held)", () => {
    expect(legacy("b2c/recruiter-legacy")).toEqual(["candidates/_components/ScheduleInterviewModal.tsx|@/api/recruiterAuthApiMain"]);
  });

  it("b2c/jobmatch keeps only ErrorPopupModal (feature UI, stays); parserApi went to the resume-core door in #651", () => {
    expect(legacy("b2c/jobmatch")).toEqual([
      "Overview.tsx|@/components/ErrorPopupModal",
    ]);
  });

  it("b2c/jobs keeps only premiumApi (frozen); parserApi went to the resume-core door in #651", () => {
    expect(legacy("b2c/jobs")).toEqual([
      "fixResumeForJob.ts|@/api/premiumApi",
      "job-cards/MatchAnalysisModal.tsx|@/api/premiumApi",
      "job-cards/MatchAnalysisModal.tsx|@/api/premiumApi",
    ]);
  });

  it("the b2c/cover-letter front door publishes coverLetterResume from the resume-core door, not the deletable bridge", () => {
    const src = readFileSync(join(process.cwd(), "src/modules/b2c/cover-letter/index.ts"), "utf8");
    expect(src).toContain("export * from '@/modules/candidate-features/resume-core/doors/coverLetterResume';");
    expect(src).not.toMatch(/from ['"]\.\/coverLetterResume['"]/);
  });

  it("candidate-features/resume-core keeps resumeApi (auth-redirect header, held), its own self-bridge imports and the institution shim", () => {
    expect(legacy("candidate-features/resume-core")).toEqual([
      "hooks/useHasParsedResume.ts|@/api/resumeApi",
      "hooks/useInstitutionResource.ts|@/hooks/useInstitutionResource",
      "hooks/useLatestParsedResume.ts|@/api/resumeApi",
      // parserApi moved in by #651 (AB#3807); it keeps the session client and tracing imports until the session rewire pass
      "parserApi.ts|@/lib/http",
      "parserApi.ts|@/lib/tracing",
      "resumeApi.ts|@/app/(resume)/builder/creation/_context/ResumeContext",
      "resumeApi.ts|@/lib/resumeRegion",
    ]);
  });
});
