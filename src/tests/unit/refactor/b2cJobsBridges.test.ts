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
 * leaf (not the front door). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldFilterConstants from "@/app/(jobs)/jobslogin/_components/filters/filterConstants";
import type { FilterParams as OldFilterParams } from "@/app/(jobs)/jobslogin/_components/filters/filterConstants";
import * as oldJobFilterUtils from "@/app/(jobs)/jobslogin/_components/utils/jobFilterUtils";
import type {
  JobFilterCandidate as OldJobFilterCandidate,
  JobFilterOptions as OldJobFilterOptions,
} from "@/app/(jobs)/jobslogin/_components/utils/jobFilterUtils";
import * as oldMatchBand from "@/app/(jobs)/jobslogin/_components/utils/matchBand";
import * as oldMockTrackerData from "@/app/(jobs)/jobs/tracking/_components/mockTrackerData";
import type { JobApplicationRecord as OldJobApplicationRecord } from "@/app/(jobs)/jobs/tracking/_components/mockTrackerData";
import * as oldUseJobTracker from "@/app/(jobs)/jobs/tracking/_hooks/useJobTracker";
import type {
  MatchBand as OldMatchBand,
  MatchBandConfig as OldMatchBandConfig,
} from "@/app/(jobs)/jobslogin/_components/utils/matchBand";

import * as jobs from "@/modules/b2c/jobs";
import type {
  FilterParams,
  JobApplicationRecord,
  JobFilterCandidate,
  JobFilterOptions,
  MatchBand,
  MatchBandConfig,
} from "@/modules/b2c/jobs";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base (matchBand: 25bf7dbc; jobFilterUtils: 6185ccfa;
// filterConstants: bcebdf54; AB#3340 files: 33a785a3; copied from `git show <base>:<old path>.ts`), leaf path under
// src/modules/b2c/jobs/, ADO id of the move, whether the moved file (and so its bridge) starts with 'use client']
const OLD: Array<[string, Mod, string[], string, string, boolean]> = [
  [
    "app/(jobs)/jobslogin/_components/utils/matchBand",
    oldMatchBand as Mod,
    ["MATCH_BAND_CONFIG", "getMatchBandConfig"],
    "matchBand",
    "AB#3317",
    false,
  ],
  [
    "app/(jobs)/jobslogin/_components/utils/jobFilterUtils",
    oldJobFilterUtils as Mod,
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
    "app/(jobs)/jobslogin/_components/filters/filterConstants",
    oldFilterConstants as Mod,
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
  [
    "app/(jobs)/jobs/tracking/_components/mockTrackerData",
    oldMockTrackerData as Mod,
    ["mockTrackerData"],
    "tracking/_components/mockTrackerData",
    "AB#3340",
    false,
  ],
  [
    "app/(jobs)/jobs/tracking/_hooks/useJobTracker",
    oldUseJobTracker as Mod,
    ["useJobTracker"],
    "tracking/_hooks/useJobTracker",
    "AB#3340",
    true,
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c jobs bridges (AB#3317, AB#3324, AB#3332, AB#3340)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((jobs as Mod)[k]);
    }
  });

  it.each(OLD)("%s: the bridge has the bridge marker and re-exports its own moved leaf, not the front door", (oldPath, _m, expected, leaf, ab, useClient) => {
    const src = readFileSync(join(process.cwd(), "src", `${oldPath}.ts`), "utf8");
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

  it("the matchBand old path still exports the 2 type-only names (checked by tsc, not at runtime)", () => {
    expectTypeOf<OldMatchBand>().toEqualTypeOf<MatchBand>();
    expectTypeOf<OldMatchBandConfig>().toEqualTypeOf<MatchBandConfig>();
    const band: OldMatchBand = "strong";
    expect(oldMatchBand.getMatchBandConfig(band)).toBe(jobs.MATCH_BAND_CONFIG.strong);
  });

  it("the jobFilterUtils old path still exports the 2 type-only names (checked by tsc, not at runtime)", () => {
    expectTypeOf<OldJobFilterCandidate>().toEqualTypeOf<JobFilterCandidate>();
    expectTypeOf<OldJobFilterOptions>().toEqualTypeOf<JobFilterOptions>();
    const job: OldJobFilterCandidate = { mode: "Remote", type: "Full-time" };
    const options: OldJobFilterOptions = { includeDate: false };
    expect(oldJobFilterUtils.matchesJobFilters(job, ["Remote"], options)).toBe(true);
    expect(oldJobFilterUtils.matchesJobFilters(job, ["Hybrid"], options)).toBe(false);
  });

  it("the filterConstants old path still exports the type-only name FilterParams (checked by tsc, not at runtime)", () => {
    expectTypeOf<OldFilterParams>().toEqualTypeOf<FilterParams>();
    const params: OldFilterParams = { work_model: "Remote", years_min: 1, years_max: 3 };
    // develop2 PR #512 deleted the WORK_MODELS list (FilterParams still has work_model); neither path may bring it back
    expect("WORK_MODELS" in oldFilterConstants).toBe(false);
    expect("WORK_MODELS" in jobs).toBe(false);
    expect(oldFilterConstants.extractYearsPresets([{ experience: "1-3 years" }])).toEqual([
      { label: "1-3 years", min: params.years_min, max: params.years_max },
    ]);
  });

  it("the mockTrackerData old path still exports the type-only name JobApplicationRecord (checked by tsc, not at runtime)", () => {
    expectTypeOf<OldJobApplicationRecord>().toEqualTypeOf<JobApplicationRecord>();
    const rows: OldJobApplicationRecord[] = oldMockTrackerData.mockTrackerData;
    expect(rows).toBe(jobs.mockTrackerData);
    expect(rows).toHaveLength(8);
    expect(oldUseJobTracker.useJobTracker).toBe(jobs.useJobTracker);
  });

  it("the front door exposes exactly the moved files' exports", () => {
    // + PromptCard: batch 3 (AB#3347) default-export component, checked in b2cLeafBatch3Bridges.test.ts
    // + JobsTabs, Pagination, TopPickCard: batch 4 (AB#3348) default-export components, checked in b2cLeafBatch4Bridges.test.ts
    // + NancyGuideModal, ResumeCustomizePrompt: batch 5 (AB#3350), checked in b2cLeafBatch5Bridges.test.ts
    expect(names(jobs as Mod)).toEqual(
      [
        ...OLD.flatMap(([, , e]) => e),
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
