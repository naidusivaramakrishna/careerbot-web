/**
 * Stage 3 moves into src/modules/b2c/jobs/:
 * - P2a-11a (AB#3317): src/app/(jobs)/jobslogin/_components/utils/matchBand.ts
 * - P2a-11b (AB#3324): src/app/(jobs)/jobslogin/_components/utils/jobFilterUtils.ts
 * - P2a-11c (AB#3332): src/app/(jobs)/jobslogin/_components/filters/filterConstants.ts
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
import type {
  MatchBand as OldMatchBand,
  MatchBandConfig as OldMatchBandConfig,
} from "@/app/(jobs)/jobslogin/_components/utils/matchBand";

import * as jobs from "@/modules/b2c/jobs";
import type {
  FilterParams,
  JobFilterCandidate,
  JobFilterOptions,
  MatchBand,
  MatchBandConfig,
} from "@/modules/b2c/jobs";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base (matchBand: 25bf7dbc; jobFilterUtils: 6185ccfa;
// filterConstants: bcebdf54; copied from `git show <base>:<old path>.ts`), leaf file name, ADO id of the move]
const OLD: Array<[string, Mod, string[], string, string]> = [
  [
    "app/(jobs)/jobslogin/_components/utils/matchBand",
    oldMatchBand as Mod,
    ["MATCH_BAND_CONFIG", "getMatchBandConfig"],
    "matchBand",
    "AB#3317",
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
      "WORK_MODELS",
      "extractSalaryPresets",
      "extractYearsPresets",
    ],
    "filterConstants",
    "AB#3332",
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c jobs bridges (AB#3317, AB#3324, AB#3332)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((jobs as Mod)[k]);
    }
  });

  it.each(OLD)("%s: the bridge has the bridge marker and re-exports its own moved leaf, not the front door", (oldPath, _m, _e, leaf, ab) => {
    const src = readFileSync(join(process.cwd(), "src", `${oldPath}.ts`), "utf8");
    expect(src.split(/\r?\n/)[0]).toBe(
      `// @refactor-bridge ${ab}: moved to src/modules/b2c/jobs/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/jobs/${leaf}';`);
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
    expect(oldFilterConstants.WORK_MODELS).toContain(params.work_model);
    expect(oldFilterConstants.extractYearsPresets([{ experience: "1-3 years" }])).toEqual([
      { label: "1-3 years", min: params.years_min, max: params.years_max },
    ]);
  });

  it("the front door exposes exactly the moved files' exports", () => {
    expect(names(jobs as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });
});
