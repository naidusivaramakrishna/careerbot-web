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

import { isStage5Deleted, oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted"; // D3a (AB#3975): the ScoreBreakdown and MatchPenalties old paths are deleted, their specifiers are built at runtime

import { cn as oldCn } from "@/modules/foundation/utils/cn"; // the lib/utils bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import { cn as doorCn } from "@/modules/foundation/utils/doors/cn";
import oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import doorLogger from "@/modules/foundation/logger/doors/logger";
import { SkeletonLoader as oldSkeletonLoader } from "@/modules/foundation/ui/SkeletonLoader"; // the components/common/SkeletonLoader bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import { SkeletonLoader as doorSkeletonLoader } from "@/modules/foundation/ui/doors/SkeletonLoader";
import oldJobsApi from "@/modules/candidate-features/resume-core/jobsApi"; // the src/api/jobsApi and b2c/jobs/jobsApi bridges were deleted in Stage 5 D6b (AB#3995): the leaf stands in
import doorJobsApi from "@/modules/b2c/jobs/doors/jobsApi";
import doorScoreBreakdown from "@/modules/b2c/jobmatch/doors/ScoreBreakdown";
import doorMatchPenalties from "@/modules/b2c/jobmatch/doors/MatchPenalties";
import * as doorTracing from "@/modules/foundation/tracing/doors/tracing";
import * as doorCorrelationId from "@/modules/foundation/tracing/doors/correlationId";
import * as oldCoverLetterResume from "@/modules/candidate-features/resume-core/doors/coverLetterResume"; // the lib/coverLetterResume bridge and its cover-letter chain shim were deleted in Stage 5 D5a (AB#3985): the door stands in
import * as newCoverLetterResume from "@/modules/candidate-features/resume-core/coverLetterResume";
import type { ResumeSchemaVersion as OldSchemaVersion } from "@/modules/b2c/cover-letter/types/coverLetter"; // the old types/coverLetter bridge was deleted in Stage 5 D5b (AB#3986): the leaf stands in
import type { ResumeSchemaVersion as NewSchemaVersion } from "@/modules/candidate-features/resume-core/resumeSchemaVersion";
import type { ResumeData as OldResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext"; // the old _context/ResumeContext bridge was deleted in Stage 5 D2b (AB#3971): the leaf stands in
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
    expect(doorScoreBreakdown).toBeDefined(); // the old ScoreBreakdown and MatchPenalties bridges were deleted in Stage 5 D3a (AB#3975)
    expect(doorMatchPenalties).toBeDefined();
  });

  it("the foundation/http bridges (deleted in Stage 5 D6a, AB#3994: text from git history) reached the tracing leaves through the split doors", () => {
    // the doors expose the tracing and correlationId names (the deleted bridges re-exported exactly these)
    expect(Object.keys(doorTracing).length).toBeGreaterThan(0);
    expect(Object.keys(doorCorrelationId).length).toBeGreaterThan(0);
    for (const [file, leaf] of [["tracing", "tracing"], ["correlationId", "correlationId"]]) {
      const old = `${pathOf("src", "modules", "foundation", "http")}/${file}.ts`;
      expect(isStage5Deleted(old)).toBe(true);
      expect(stage5DeletedText(old)).toBe(
        `// @refactor-bridge AB#3291: moved to src/modules/foundation/tracing/${leaf}.ts - delete in Stage 5\n` +
          `export * from '@/modules/foundation/tracing/doors/${leaf}';\n`);
    }
  });
});

describe("small modules finish (AB#3802): pure moves keep a bridge at the old path", () => {
  it("MatchAnalysisModal: (its old-path bridge was deleted in Stage 5 D1a, AB#3956) the moved file equals the original except 6 import lines (the two insightsApi lines, jobIdHelper, ScoreBreakdown, MatchPenalties, matchBand) and the two AB#3869 premiumApi lines", () => {
    const restored = read("src/modules/b2c/jobs/job-cards/MatchAnalysisModal.tsx")
      .replaceAll('"@/modules/b2c/dashboard/doors/insightsApi"', `"${oldSpec("api", "insightsApi")}"`)
      .replace('"../jobIdHelper"', '"@/utils/jobIdHelper"')
      .replace('"@/modules/b2c/jobmatch/doors/ScoreBreakdown"', `"${oldSpec("app", "(jobs)", "jobmatch", "_components", "analysis", "ScoreBreakdown")}"`)
      .replace('"@/modules/b2c/jobmatch/doors/MatchPenalties"', `"${oldSpec("app", "(jobs)", "jobmatch", "_components", "analysis", "MatchPenalties")}"`)
      .replace('"../matchBand"', '"../utils/matchBand"')
      // AB#3869: the value and the type import of premiumApi take the b2c/billing door
      .replaceAll('"@/modules/b2c/billing/doors/premiumApi"', '"@/api/premiumApi"');
    expect(sha(restored)).toBe("04defc68926964f58f228ef821f339ebf2ae830e923dd1650898675f75c5b31e");
  });

  it("coverLetterResume: moved file is byte-identical, the old paths are deleted (Stage 5 D5a, AB#3985) and were bridges with the same text", () => {
    expect(sha(read("src/modules/candidate-features/resume-core/coverLetterResume.ts"))).toBe(
      "9ea60ccf322d3ee91a9bd9df22069f1cffa78950cc87b53a273c327f4e07dcae");
    const chainShim = `src/${pathOf("modules", "b2c", "cover-letter")}/coverLetterResume.ts`;
    expect(isStage5Deleted(chainShim)).toBe(true);
    expect(stage5DeletedText(chainShim)).toBe(
      "// @refactor-bridge AB#3802: moved to src/modules/candidate-features/resume-core/coverLetterResume.ts - delete in Stage 5\n" +
        "export * from '@/modules/candidate-features/resume-core/doors/coverLetterResume';\n");
    sameValues(oldCoverLetterResume as Record<string, unknown>, newCoverLetterResume as Record<string, unknown>);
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

  // AB#3871 (owner lifted the institution hold 2026-11-27) rewired the six held imports to the foundation/ui tokens door and the
  // college/institution doors: college/app-shell is finished (institutionRewireAB3871.test.ts)
  it("college/app-shell has none (finished, AB#3871)", () => expect(legacy("college/app-shell")).toEqual([]));

  it("b2c/recruiter-legacy has none (finished): recruiterAuthApiMain moved into the module (AB#3870)", () => {
    expect(legacy("b2c/recruiter-legacy")).toEqual([]);
  });

  it("b2c/jobmatch has none (finished): parserApi went to the resume-core door in #651, ErrorPopupModal moved into the module (AB#3837)", () => {
    expect(legacy("b2c/jobmatch")).toEqual([]);
  });

  it("b2c/jobs has none (finished): parserApi went to the resume-core door in #651, premiumApi to the b2c/billing door (AB#3869)", () => {
    expect(legacy("b2c/jobs")).toEqual([]);
  });

  it("the b2c/cover-letter front door publishes coverLetterResume from the resume-core door, not the deletable bridge", () => {
    const src = readFileSync(join(process.cwd(), "src/modules/b2c/cover-letter/index.ts"), "utf8");
    expect(src).toContain("export * from '@/modules/candidate-features/resume-core/doors/coverLetterResume';");
    expect(src).not.toMatch(/from ['"]\.\/coverLetterResume['"]/);
  });

  it("candidate-features/resume-core keeps only the institution shim (owner-held); AB#3837 rewired the rest to own leaves and split doors", () => {
    // Stage 5 (AB#4008): the institution shim is deleted, so resume-core has no legacy import left.
    expect(legacy("candidate-features/resume-core")).toEqual([]);
  });
});
