/**
 * Stage 3 moves into src/modules/b2c/jobs/:
 * - P2a-11a (AB#3317): src/app/(jobs)/jobslogin/_components/utils/matchBand.ts
 * - P2a-11b (AB#3324): src/app/(jobs)/jobslogin/_components/utils/jobFilterUtils.ts
 * - P2a-11c (AB#3332): src/app/(jobs)/jobslogin/_components/filters/filterConstants.ts
 * - batch 2 (AB#3340): src/app/(jobs)/jobs/tracking/_components/mockTrackerData.ts and
 *   src/app/(jobs)/jobs/tracking/_hooks/useJobTracker.ts ('use client'; its bridge repeats the
 *   directive on line 1 and uses a named re-export, since Next.js rejects `export *` in a client module). Both keep their relative layout under src/modules/b2c/jobs/tracking/.
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (types are erased; the type-only names are checked with
 * expectTypeOf, which only tsc enforces), with the very same values (same
 * identity) as the module front door, and that each bridge points at its own
 * leaf (not the front door). The rows of the bridges deleted in Stage 5 D1a (AB#3956) are gone. The jobFilterUtils and filterConstants bridges were
 * deleted in Stage 5 D3a (AB#3975): they are no longer loaded; names and types are checked on the front door, the bridge text is read from git history.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as jobs from "@/modules/b2c/jobs";
import type {
  FilterParams,
  JobFilterCandidate,
  JobFilterOptions,
} from "@/modules/b2c/jobs";

type Mod = Record<string, unknown>;

// [old path under src/ (built at runtime), runtime names at base (matchBand: 25bf7dbc; jobFilterUtils: 6185ccfa;
// filterConstants: bcebdf54; AB#3340 files: 33a785a3; copied from `git show <base>:<old path>.ts`), leaf path under
// src/modules/b2c/jobs/, ADO id of the move, whether the moved file (and so its bridge) starts with 'use client']
const J = pathOf("app", "(jobs)", "jobslogin", "_components");
const OLD: Array<[string, string[], string, string, boolean]> = [
  [
    `${J}/utils/jobFilterUtils`,
    [
      "EDUCATION_LEVELS",
      "educationLevelRank",
      "matchesEducation",
      "matchesExperience",
      "matchesJobFilters",
      "matchesLocation",
      "matchesSalary",
    ],
    "jobFilterUtils",
    "AB#3324",
    false,
  ],
  [
    `${J}/filters/filterConstants`,
    [
      "DATE_PRESETS",
      "DEFAULT_SALARY_PRESETS",
      "DEFAULT_YEARS_PRESETS",
      "EXPERIENCE_LEVELS",
      "JOB_TYPES",
      "extractSalaryPresets",
      "extractYearsPresets",
    ],
    "filterConstants",
    "AB#3332",
    false,
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c jobs bridges (AB#3317, AB#3324, AB#3332, AB#3340)", () => {
  it.each(OLD)("%s: the bridge is deleted and the front door exposes exactly the runtime names it had", (oldPath, expected) => {
    expect(isStage5Deleted(`src/${oldPath}.ts`)).toBe(true);
    expect(expected.every((k) => (jobs as Mod)[k] !== undefined)).toBe(true);
  });

  it.each(OLD)("%s: was a bridge with the marker that re-exported its own moved leaf, not the front door (text from git history)", (oldPath, expected, leaf, ab, useClient) => {
    const src = stage5DeletedText(`src/${oldPath}.ts`);
    const lines = src.split(/\r?\n/);
    const moved = readFileSync(join(process.cwd(), "src", "modules", "b2c", "jobs", `${leaf}.ts`), "utf8");
    if (useClient) {
      // a 'use client' module keeps the directive and its bridge repeats it on line 1
      expect(moved.split(/\r?\n/)[0]).toBe("'use client';");
      expect(lines[0]).toBe("'use client';");
    } else {
      expect(moved).not.toMatch(/^\s*['"]use client['"]/);
    }
    expect(lines[useClient ? 1 : 0]).toBe(
      `// @refactor-bridge ${ab}: moved to src/modules/b2c/jobs/${leaf}.ts - delete in Stage 5`,
    );
    if (useClient) {
      // Next.js does not allow `export *` in a 'use client' module: the bridge names every runtime export
      // (the hook file has no type exports), as the earlier 'use client' bridges do (AB#3174)
      expect(src).not.toContain("export *");
      expect(src).toContain(`export { ${[...expected].sort().join(", ")} } from '@/modules/b2c/jobs/${leaf}';`);
    } else {
      expect(src).toContain(`export * from '@/modules/b2c/jobs/${leaf}';`);
    }
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/jobs['"]/);
  });

  it("the jobFilterUtils front door exports the 2 type-only names (checked by tsc, not at runtime)", () => {
    expectTypeOf<JobFilterCandidate>().toEqualTypeOf<Parameters<typeof jobs.matchesJobFilters>[0]>();
    const job: JobFilterCandidate = { mode: "Remote", type: "Full-time" };
    const options: JobFilterOptions = { includeDate: false };
    expect(jobs.matchesJobFilters(job, ["Remote"], options)).toBe(true);
    expect(jobs.matchesJobFilters(job, ["Hybrid"], options)).toBe(false);
  });

  it("the filterConstants front door exports the type-only name FilterParams (checked by tsc, not at runtime)", () => {
    const params: FilterParams = { work_model: "Remote", years_min: 1, years_max: 3 };
    // develop2 PR #512 deleted the WORK_MODELS list (FilterParams still has work_model); it must not come back
    expect("WORK_MODELS" in jobs).toBe(false);
    expect(jobs.extractYearsPresets([{ experience: "1-3 years" }])).toEqual([
      { label: "1-3 years", min: params.years_min, max: params.years_max },
    ]);
  });

  it("the front door exposes exactly the moved files' exports", () => {
    // + PromptCard: batch 3 (AB#3347) default-export component, checked in b2cLeafBatch3Bridges.test.ts
    // + JobsTabs, Pagination, TopPickCard: batch 4 (AB#3348) default-export components, checked in b2cLeafBatch4Bridges.test.ts
    // + NancyGuideModal, ResumeCustomizePrompt: batch 5 (AB#3350), checked in b2cLeafBatch5Bridges.test.ts
    expect(names(jobs as Mod)).toEqual(
      [
        ...OLD.flatMap(([, e]) => e),
        // runtime names of the Stage 3 bridges deleted in Stage 5 D1a (jobslogin utils/matchBand, tracking mockTrackerData + useJobTracker)
        "MATCH_BAND_CONFIG",
        "getMatchBandConfig",
        "mockTrackerData",
        "useJobTracker",
        "PromptCard",
        "JobsTabs",
        "Pagination",
        "TopPickCard",
        "NancyGuideModal",
        "ResumeCustomizePrompt",
      ].sort(),
    );
  });
});
